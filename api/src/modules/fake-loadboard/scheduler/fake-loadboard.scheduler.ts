import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Interval } from "@nestjs/schedule";
import { PrismaService } from "../../../prisma/prisma.service";
import { FakeLoadboardLockService } from "../runtime/fake-loadboard-lock.service";
import { FakeLoadboardStateService } from "../runtime/fake-loadboard-state.service";
import { LoadMarketGeneratorService } from "../services/load-market-generator.service";

const DEFAULT_INTERVAL_MS = 120_000;
const DEMO_COMPANY_SLUG = "demo";

@Injectable()
export class FakeLoadboardScheduler implements OnModuleInit {
  private readonly logger = new Logger(FakeLoadboardScheduler.name);
  private enabled = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly lock: FakeLoadboardLockService,
    private readonly state: FakeLoadboardStateService,
    private readonly generator: LoadMarketGeneratorService,
  ) {}

  onModuleInit(): void {
    const raw = this.config.get<string>("FAKE_LOADBOARD_ENABLED") ?? "false";
    this.enabled = raw === "true" || raw === "1";
    this.logger.log(
      `FakeLoadboard runtime: ${this.enabled ? "ENABLED" : "DISABLED"}`,
    );
  }

  @Interval(DEFAULT_INTERVAL_MS)
  async onTick(): Promise<void> {
    if (!this.enabled) return;

    const companySlug = DEMO_COMPANY_SLUG;
    const runtimeState = await this.state.get(companySlug);
    if (!runtimeState || runtimeState.isPaused || !runtimeState.isEnabled)
      return;

    const got = await this.lock.tryAcquireLock();
    if (!got) {
      this.logger.log("cycle skipped — lock busy");
      return;
    }

    const start = Date.now();
    this.logger.log(`Cycle start [${companySlug}]`);
    await this.state.recordCycleStart(companySlug);

    try {
      const stats = await this.generator.runCycle(companySlug);
      await this.state.recordCycleResult(companySlug, stats);
      this.logger.log(
        `Cycle done [${companySlug}] in ${Date.now() - start}ms — ` +
          `generated=${stats.generated} inserted=${stats.inserted} updated=${stats.updated} dedup=${stats.dedup}`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`Cycle error [${companySlug}]: ${msg}`);
      await this.state.setError(companySlug, msg);
    }
  }

  @Interval(30_000)
  async onExpirationSweep(): Promise<void> {
    if (!this.enabled) return;
    const expired = await this.prisma.load.updateMany({
      where: {
        sourceSystem: "fake-loadboard",
        marketStatus: "OPEN",
        expiresAt: { lt: new Date() },
      },
      data: { marketStatus: "EXPIRED", status: "EXPIRED" },
    });
    if (expired.count > 0) {
      this.logger.debug(
        `Expiration sweep: ${expired.count} loads marked EXPIRED`,
      );
    }
  }
}
