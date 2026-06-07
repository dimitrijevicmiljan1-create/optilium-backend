import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../../prisma/prisma.service";
import { haversineMiles } from "../../fake-eld/services/telemetry-math";
import {
  DriverProjection,
  LoadCandidate,
} from "../types/recommendation-breakdown.type";

const DEFAULT_MAX_CANDIDATES = 150;

@Injectable()
export class CandidateSelectionService {
  private readonly maxCandidates: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.maxCandidates =
      Number(this.config.get<string>("MATCHING_MAX_CANDIDATES_PER_DRIVER")) ||
      DEFAULT_MAX_CANDIDATES;
  }

  async getCandidates(
    projection: DriverProjection,
    companyId: string,
  ): Promise<LoadCandidate[]> {
    const now = new Date();

    // Fetch open loads with all required fields, equipment match, with broker
    const loads = await this.prisma.load.findMany({
      where: {
        companyId,
        marketStatus: "OPEN",
        expiresAt: { gt: now },
        brokerId: { not: null },
        originLat: { not: null },
        originLng: { not: null },
        pickupWindowStart: { not: null },
        pickupWindowEnd: { not: null },
        // Equipment exact match — hard gate at query level
        equipmentType: projection.equipmentType ?? undefined,
      },
      include: {
        broker: {
          select: {
            rating: true,
            avgResponseMinutes: true,
          },
        },
      },
      // Rough pre-filter: take more than limit, then sort in memory by distance
      take: this.maxCandidates * 3,
      orderBy: { createdAt: "desc" },
    });

    // Sort by haversine distance from driver effective location
    const sorted = loads
      .filter((l) => l.originLat !== null && l.originLng !== null)
      .map((l) => ({
        load: l,
        dist: haversineMiles(
          projection.effectiveLat,
          projection.effectiveLng,
          l.originLat!.toNumber(),
          l.originLng!.toNumber(),
        ),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, this.maxCandidates)
      .map(({ load: l }) => ({
        id: l.id,
        companyId: l.companyId,
        equipmentType: l.equipmentType,
        originLat: l.originLat!.toNumber(),
        originLng: l.originLng!.toNumber(),
        destinationLat: l.destinationLat?.toNumber() ?? null,
        destinationLng: l.destinationLng?.toNumber() ?? null,
        origin: l.origin,
        destination: l.destination,
        distanceMiles: l.distanceMiles,
        rateUsd: l.rateUsd ? Number(l.rateUsd) : null,
        ratePerMileUsd: l.ratePerMileUsd ? Number(l.ratePerMileUsd) : null,
        pickupWindowStart: l.pickupWindowStart,
        pickupWindowEnd: l.pickupWindowEnd,
        expiresAt: l.expiresAt,
        marketStatus: l.marketStatus,
        brokerId: l.brokerId,
        broker: l.broker
          ? {
              rating: l.broker.rating ? Number(l.broker.rating) : null,
              avgResponseMinutes: l.broker.avgResponseMinutes,
            }
          : null,
      }));

    return sorted;
  }
}
