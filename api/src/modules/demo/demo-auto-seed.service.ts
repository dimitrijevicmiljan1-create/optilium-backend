import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../prisma/prisma.service";
import { FakeEldBootstrapService } from "../fake-eld/services/fake-eld-bootstrap.service";
import { FakeEldLifecycleService } from "../fake-eld/services/fake-eld-lifecycle.service";
import { FakeLoadboardRuntimeService } from "../fake-loadboard/services/fake-loadboard-runtime.service";
import { MatchingRuntimeService } from "../matching/runtime/matching-runtime.service";

/**
 * Automatically bootstraps and starts demo data simulators on server startup.
 * Only runs when DEMO_AUTO_SEED=true in the environment.
 *
 * Idempotent: if bootstrap already exists in the DB, only ensures RUNNING state.
 * Safe to run on every restart — does not duplicate data.
 */
@Injectable()
export class DemoAutoSeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DemoAutoSeedService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly eldBootstrap: FakeEldBootstrapService,
    private readonly eldLifecycle: FakeEldLifecycleService,
    private readonly loadboard: FakeLoadboardRuntimeService,
    private readonly matching: MatchingRuntimeService,
  ) {}

  private get companySlug(): string {
    return this.config.get<string>("DEMO_COMPANY_SLUG")?.trim() || "demo";
  }

  private isTruthy(key: string): boolean {
    const raw = (this.config.get<string>(key) ?? "").trim();
    return raw === "true" || raw === "1";
  }

  async onApplicationBootstrap(): Promise<void> {
    const enabled = this.config.get<string>("DEMO_AUTO_SEED");
    if (enabled !== "true" && enabled !== "1") {
      this.logger.log("DEMO_AUTO_SEED not set — skipping demo seed");
      return;
    }

    try {
      await this.seed();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Demo auto-seed failed: ${msg}`);
    }
  }

  private async seed(): Promise<void> {
    const slug = this.companySlug;
    const company = await this.prisma.company.findUnique({
      where: { slug },
    });

    if (!company) {
      this.logger.warn(
        `Demo auto-seed: company with slug="${slug}" not found — run prisma seed first`,
      );
      return;
    }

    const existingCount = await this.prisma.fakeEldRuntimeState.count({
      where: { companyId: company.id },
    });

    if (existingCount === 0) {
      this.logger.log(
        "Demo auto-seed: no ELD runtime state found — bootstrapping...",
      );
      await this.bootstrapAll(slug);
    } else {
      this.logger.log(
        `Demo auto-seed: ${existingCount} ELD runtime state(s) found — ensuring RUNNING...`,
      );
      await this.ensureRunning(slug);
    }
  }

  private async bootstrapAll(slug: string): Promise<void> {
    if (!this.isTruthy("FAKE_LOADBOARD_ENABLED")) {
      this.logger.warn(
        "DEMO_AUTO_SEED is enabled but FAKE_LOADBOARD_ENABLED is false — loadboard cycles will not run automatically",
      );
    }
    if (!this.isTruthy("MATCHING_ENABLED")) {
      this.logger.warn(
        "DEMO_AUTO_SEED is enabled but MATCHING_ENABLED is false — recommendations will not recompute automatically",
      );
    }

    // 1. ELD bootstrap + start
    const eldResult = await this.eldBootstrap.bootstrap(slug, false);
    this.logger.log(
      `ELD bootstrap done: created=${eldResult.created} skipped=${eldResult.skipped}`,
    );

    if (eldResult.created > 0) {
      const eldStart = await this.eldLifecycle.start(slug);
      this.logger.log(`ELD start done: updated=${eldStart.updated}`);
    }

    // 2. Fake loadboard bootstrap + start
    const lbResult = await this.loadboard.bootstrap(slug);
    this.logger.log(
      `Loadboard bootstrap done: runtimeKey=${lbResult.runtimeKey} generated=${lbResult.cycleStats.generated}`,
    );
    await this.loadboard.start(slug);
    this.logger.log("Loadboard started");

    // 3. Matching recompute
    const matchResults = await this.matching.recomputeAll();
    this.logger.log(
      `Matching recompute done: ${matchResults.length} tenant(s) processed`,
    );

    // 4. Optional warmup: force one listing cycle so UI is populated immediately.
    try {
      await this.loadboard.cycleNow(slug);
      this.logger.log("Loadboard warmup cycleNow done");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Loadboard warmup failed: ${msg}`);
    }

    // Warmup matching one more time after new listings arrive.
    try {
      const afterWarmup = await this.matching.recomputeAll();
      this.logger.log(
        `Matching warmup recompute done: ${afterWarmup.length} tenant(s) processed`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Matching warmup failed: ${msg}`);
    }

    this.logger.log(
      `Demo auto-seed complete — simulators active (slug=${slug})`,
    );
  }

  private async ensureRunning(slug: string): Promise<void> {
    if (!this.isTruthy("FAKE_LOADBOARD_ENABLED")) {
      this.logger.warn(
        "DEMO_AUTO_SEED is enabled but FAKE_LOADBOARD_ENABLED is false — loadboard cycles will not run automatically",
      );
    }
    if (!this.isTruthy("MATCHING_ENABLED")) {
      this.logger.warn(
        "DEMO_AUTO_SEED is enabled but MATCHING_ENABLED is false — recommendations will not recompute automatically",
      );
    }

    // ELD: bring PAUSED/BOOTSTRAPPED states back to RUNNING after a restart
    try {
      const result = await this.eldLifecycle.start(slug);
      this.logger.log(`ELD ensureRunning: updated=${result.updated}`);
    } catch {
      // start() throws ConflictException("bootstrap_required") if no states exist
      // — safe to ignore here since we checked count above
    }

    // Loadboard: unpause if paused
    await this.loadboard.start(slug);
    this.logger.log("Loadboard ensureRunning done");

    // Warmup one cycle after restart too (best-effort).
    try {
      await this.loadboard.cycleNow(slug);
      this.logger.log("Loadboard warmup cycleNow done");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Loadboard warmup failed: ${msg}`);
    }

    try {
      const afterWarmup = await this.matching.recomputeAll();
      this.logger.log(
        `Matching warmup recompute done: ${afterWarmup.length} tenant(s) processed`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Matching warmup failed: ${msg}`);
    }

    this.logger.log(`Demo auto-seed: simulators resumed (slug=${slug})`);
  }
}
