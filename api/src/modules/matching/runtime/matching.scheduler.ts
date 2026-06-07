import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Interval } from "@nestjs/schedule";
import { MatchingRuntimeService } from "./matching-runtime.service";

const DEFAULT_INTERVAL_MS = 120_000;

@Injectable()
export class MatchingScheduler implements OnModuleInit {
  private readonly logger = new Logger(MatchingScheduler.name);
  private enabled = false;

  constructor(
    private readonly config: ConfigService,
    private readonly runtime: MatchingRuntimeService,
  ) {}

  onModuleInit(): void {
    const raw = this.config.get<string>("MATCHING_ENABLED") ?? "false";
    this.enabled = raw === "true" || raw === "1";
    this.logger.log(
      `Matching runtime: ${this.enabled ? "ENABLED" : "DISABLED"}`,
    );
  }

  @Interval(DEFAULT_INTERVAL_MS)
  async onTick(): Promise<void> {
    if (!this.enabled) return;

    const start = Date.now();
    this.logger.log("Matching recompute tick started — scanning all tenants");

    try {
      // No company slug — iterates all companies with ACTIVE drivers
      const results = await this.runtime.recomputeAll();

      if (results.length === 0) {
        this.logger.log("Matching recompute: no companies with active drivers");
        return;
      }

      for (const stats of results) {
        this.logger.log(
          `[${stats.companySlug}] drivers=${stats.driversProcessed} ` +
            `candidates=${stats.totalCandidates} passed=${stats.totalPassed} ` +
            `rejected=${stats.totalRejected} smart=${stats.smartInserted} ` +
            `hot=${stats.hotInserted} (${stats.durationMs}ms)`,
        );
      }

      this.logger.log(
        `Matching recompute done in ${Date.now() - start}ms — ` +
          `${results.length} tenant(s) processed`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.error(`Matching recompute error: ${msg}`);
    }
  }
}
