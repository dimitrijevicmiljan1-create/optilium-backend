import { Injectable } from "@nestjs/common";
import { RecommendationMode } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";

export interface RecommendationItem {
  recommendationId: string;
  mode: "SMART" | "HOT";
  rank: number;
  loadId: string;
  loadRef: string | null;
  origin: string | null;
  destination: string | null;
  equipmentType: string | null;
  distanceMiles: number | null;
  weightLb: number | null;
  rateUsd: number | null;
  ratePerMileUsd: number | null;
  pickupWindowStart: Date | null;
  pickupWindowEnd: Date | null;
  broker: {
    name: string;
    email: string;
    phone: string;
  } | null;
  score: number;
  effectiveLocationType: "CURRENT" | "PROJECTED";
  deadheadMinutes: number;
}

@Injectable()
export class RecommendationService {
  constructor(private readonly prisma: PrismaService) {}

  async getForDriver(
    driverId: string,
    companyId: string,
    mode: RecommendationMode,
  ): Promise<RecommendationItem[]> {
    const recs = await this.prisma.driverLoadRecommendation.findMany({
      where: { driverId, companyId, mode },
      orderBy: { rank: "asc" },
      select: {
        id: true,
        mode: true,
        rank: true,
        loadId: true,
        totalScore: true,
        effectiveLocationType: true,
        deadheadMinutes: true,
        load: {
          select: {
            origin: true,
            destination: true,
            sourceListingId: true,
            externalRef: true,
            equipmentType: true,
            distanceMiles: true,
            weightLb: true,
            rateUsd: true,
            ratePerMileUsd: true,
            pickupWindowStart: true,
            pickupWindowEnd: true,
            broker: {
              select: { name: true, email: true, phone: true },
            },
          },
        },
      },
    });

    return recs.map((rec) => ({
      recommendationId: rec.id,
      mode: rec.mode as "SMART" | "HOT",
      rank: rec.rank,
      loadId: rec.loadId,
      loadRef: rec.load.sourceListingId ?? rec.load.externalRef ?? null,
      origin: rec.load.origin ?? null,
      destination: rec.load.destination ?? null,
      equipmentType: rec.load.equipmentType ?? null,
      distanceMiles: rec.load.distanceMiles ?? null,
      weightLb: rec.load.weightLb ?? null,
      rateUsd: rec.load.rateUsd ? Number(rec.load.rateUsd) : null,
      ratePerMileUsd: rec.load.ratePerMileUsd
        ? Number(rec.load.ratePerMileUsd)
        : null,
      pickupWindowStart: rec.load.pickupWindowStart ?? null,
      pickupWindowEnd: rec.load.pickupWindowEnd ?? null,
      broker: rec.load.broker
        ? {
            name: rec.load.broker.name,
            email: rec.load.broker.email,
            phone: rec.load.broker.phone,
          }
        : null,
      score: Number(rec.totalScore),
      effectiveLocationType: rec.effectiveLocationType as
        | "CURRENT"
        | "PROJECTED",
      deadheadMinutes: rec.deadheadMinutes,
    }));
  }
}
