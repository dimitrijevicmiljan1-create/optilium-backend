import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../../prisma/prisma.service";
import {
  DriverProjection,
  RankedRecommendation,
} from "../types/recommendation-breakdown.type";

const DEFAULT_TOP_K = 10;
const RECOMMENDATION_TTL_MINUTES = 5;

@Injectable()
export class RecommendationPersistenceService {
  private readonly topK: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.topK =
      Number(this.config.get<string>("MATCHING_TOP_K")) || DEFAULT_TOP_K;
  }

  async persistTopK(
    companyId: string,
    driverId: string,
    mode: "SMART" | "HOT",
    ranked: RankedRecommendation[],
    projection: DriverProjection,
    limit?: number,
  ): Promise<number> {
    const effectiveLimit = limit ?? this.topK;
    const top = ranked
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, effectiveLimit);

    if (top.length === 0) return 0;

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + RECOMMENDATION_TTL_MINUTES * 60 * 1000,
    );

    await this.prisma.$transaction(async (tx) => {
      // Atomic replace: delete old, insert new
      await tx.driverLoadRecommendation.deleteMany({
        where: { companyId, driverId, mode },
      });

      await tx.driverLoadRecommendation.createMany({
        data: top.map((r, i) => ({
          companyId,
          driverId,
          loadId: r.load.id,
          mode,
          rank: i + 1,
          totalScore: r.totalScore,
          feasibilityStatus: r.feasibility.status,
          feasibilityReason: r.feasibility.reason,
          effectiveLocationType: projection.effectiveLocationType,
          effectiveLat: projection.effectiveLat,
          effectiveLng: projection.effectiveLng,
          availableAt: projection.availableAt,
          deadheadMiles: r.feasibility.deadheadMiles,
          deadheadMinutes: r.feasibility.deadheadMinutes,
          linehaulMinutes: r.feasibility.linehaulMinutes,
          pickupSlackMinutes: r.feasibility.pickupSlackMinutes,
          hosDriveRemainingMinutes: projection.projectedDriveRemainingMinutes,
          hosShiftRemainingMinutes: projection.projectedShiftRemainingMinutes,
          scoreBreakdown: r.breakdown as object,
          expiresAt,
        })),
      });
    });

    return top.length;
  }
}
