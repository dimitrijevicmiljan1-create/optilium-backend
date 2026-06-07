import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../../prisma/prisma.service";
import { DriverAvailabilityProjectionService } from "../projection/driver-availability-projection.service";
import { CandidateSelectionService } from "../services/candidate-selection.service";
import { LoadFeasibilityService } from "../feasibility/load-feasibility.service";
import { RecommendationScoringService } from "../scoring/recommendation-scoring.service";
import { RecommendationPersistenceService } from "../services/recommendation-persistence.service";
import {
  RankedRecommendation,
  RecomputeStats,
} from "../types/recommendation-breakdown.type";

const DEFAULT_SMART_TOP_K = 3;

export interface AllRecomputeStats {
  companySlug: string;
  driversProcessed: number;
  totalCandidates: number;
  totalPassed: number;
  totalRejected: number;
  smartInserted: number;
  hotInserted: number;
  durationMs: number;
  lastRecomputeAt: Date;
}

// In-memory status for GET /status — one entry per company, last run only
let lastStats: AllRecomputeStats[] | null = null;

@Injectable()
export class MatchingRuntimeService {
  private readonly logger = new Logger(MatchingRuntimeService.name);
  private readonly smartTopK: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly projectionService: DriverAvailabilityProjectionService,
    private readonly candidateSelection: CandidateSelectionService,
    private readonly feasibilityService: LoadFeasibilityService,
    private readonly scoringService: RecommendationScoringService,
    private readonly persistence: RecommendationPersistenceService,
    private readonly config: ConfigService,
  ) {
    this.smartTopK =
      Number(this.config.get<string>("MATCHING_SMART_TOP_K")) ||
      DEFAULT_SMART_TOP_K;
  }

  async recomputeDriver(
    driverId: string,
    companyId: string,
  ): Promise<RecomputeStats> {
    const projection = await this.projectionService.project(
      driverId,
      companyId,
    );
    if (!projection) {
      return {
        driverId,
        candidatesTotal: 0,
        passed: 0,
        rejected: 0,
        smartInserted: 0,
        hotInserted: 0,
      };
    }

    const candidates = await this.candidateSelection.getCandidates(
      projection,
      companyId,
    );

    const passedSmart: RankedRecommendation[] = [];
    const passedHot: RankedRecommendation[] = [];
    let rejected = 0;

    for (const load of candidates) {
      const feasibility = this.feasibilityService.evaluate(load, projection);
      if (feasibility.status !== "PASS") {
        rejected++;
        continue;
      }

      const smartBreakdown = this.scoringService.score(
        load,
        feasibility,
        projection,
        "SMART",
      );
      passedSmart.push({
        load,
        feasibility,
        breakdown: smartBreakdown,
        totalScore: smartBreakdown.total,
      });

      const hotBreakdown = this.scoringService.score(
        load,
        feasibility,
        projection,
        "HOT",
      );
      passedHot.push({
        load,
        feasibility,
        breakdown: hotBreakdown,
        totalScore: hotBreakdown.total,
      });
    }

    // SMART: top N by score (curated, short list)
    const smartInserted = await this.persistence.persistTopK(
      companyId,
      driverId,
      "SMART",
      passedSmart,
      projection,
      this.smartTopK,
    );
    // HOT: all feasibility-passing loads (full opportunity list)
    const hotInserted = await this.persistence.persistTopK(
      companyId,
      driverId,
      "HOT",
      passedHot,
      projection,
      passedHot.length,
    );

    return {
      driverId,
      candidatesTotal: candidates.length,
      passed: passedSmart.length,
      rejected,
      smartInserted,
      hotInserted,
    };
  }

  /**
   * Recompute recommendations for a single company.
   * Fetches all ACTIVE drivers for the given company ID.
   */
  async recomputeCompany(
    companyId: string,
    companySlug: string,
  ): Promise<AllRecomputeStats> {
    const start = Date.now();

    const drivers = await this.prisma.driver.findMany({
      where: { companyId, status: "ACTIVE" },
      select: { id: true },
    });

    let totalCandidates = 0;
    let totalPassed = 0;
    let totalRejected = 0;
    let smartInserted = 0;
    let hotInserted = 0;

    for (const { id: driverId } of drivers) {
      try {
        const stats = await this.recomputeDriver(driverId, companyId);
        totalCandidates += stats.candidatesTotal;
        totalPassed += stats.passed;
        totalRejected += stats.rejected;
        smartInserted += stats.smartInserted;
        hotInserted += stats.hotInserted;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.error(`Recompute failed for driver ${driverId}: ${msg}`);
      }
    }

    return {
      companySlug,
      driversProcessed: drivers.length,
      totalCandidates,
      totalPassed,
      totalRejected,
      smartInserted,
      hotInserted,
      durationMs: Date.now() - start,
      lastRecomputeAt: new Date(),
    };
  }

  /**
   * Recompute all companies that have at least one ACTIVE driver.
   * If companySlug is provided, processes only that company.
   * No default slug — caller must be explicit or pass nothing for all-tenants mode.
   */
  async recomputeAll(companySlug?: string): Promise<AllRecomputeStats[]> {
    let companies: { id: string; slug: string }[];

    if (companySlug) {
      const company = await this.prisma.company.findUnique({
        where: { slug: companySlug },
        select: { id: true, slug: true },
      });
      if (!company) throw new Error(`Company not found: ${companySlug}`);
      companies = [company];
    } else {
      // All companies that currently have at least one ACTIVE driver
      companies = await this.prisma.company.findMany({
        where: { drivers: { some: { status: "ACTIVE" } } },
        select: { id: true, slug: true },
      });
    }

    const results: AllRecomputeStats[] = [];

    for (const company of companies) {
      try {
        const stats = await this.recomputeCompany(company.id, company.slug);
        results.push(stats);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.error(
          `Recompute failed for company ${company.slug}: ${msg}`,
        );
      }
    }

    lastStats = results;
    return results;
  }

  getStatus(): AllRecomputeStats[] | { status: string } {
    return lastStats ?? { status: "No recompute run yet" };
  }
}
