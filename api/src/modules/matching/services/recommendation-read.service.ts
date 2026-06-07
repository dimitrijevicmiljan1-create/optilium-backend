import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { DriverAvailabilityProjectionService } from "../projection/driver-availability-projection.service";
import { CandidateSelectionService } from "./candidate-selection.service";
import { LoadFeasibilityService } from "../feasibility/load-feasibility.service";

@Injectable()
export class RecommendationReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projection: DriverAvailabilityProjectionService,
    private readonly candidateSelection: CandidateSelectionService,
    private readonly feasibility: LoadFeasibilityService,
  ) {}

  async getRecommendations(driverId: string, companyId: string) {
    const [smart, hot] = await Promise.all([
      this.prisma.driverLoadRecommendation.findMany({
        where: { driverId, companyId, mode: "SMART" },
        orderBy: { rank: "asc" },
        include: {
          load: {
            select: {
              id: true,
              origin: true,
              destination: true,
              equipmentType: true,
              distanceMiles: true,
              rateUsd: true,
              ratePerMileUsd: true,
              pickupWindowStart: true,
              pickupWindowEnd: true,
              expiresAt: true,
              marketStatus: true,
              broker: {
                select: { name: true, email: true, phone: true, rating: true },
              },
            },
          },
        },
      }),
      this.prisma.driverLoadRecommendation.findMany({
        where: { driverId, companyId, mode: "HOT" },
        orderBy: { rank: "asc" },
        include: {
          load: {
            select: {
              id: true,
              origin: true,
              destination: true,
              equipmentType: true,
              distanceMiles: true,
              rateUsd: true,
              ratePerMileUsd: true,
              pickupWindowStart: true,
              pickupWindowEnd: true,
              expiresAt: true,
              marketStatus: true,
              broker: {
                select: { name: true, email: true, phone: true, rating: true },
              },
            },
          },
        },
      }),
    ]);

    return { smart, hot };
  }

  async getFeasibilityDebug(driverId: string, companyId: string) {
    const proj = await this.projection.project(driverId, companyId);
    if (!proj) return { error: "Driver not found", driverId };

    const candidates = await this.candidateSelection.getCandidates(
      proj,
      companyId,
    );

    return {
      projection: proj,
      candidates: candidates.map((load) => ({
        loadId: load.id,
        origin: load.origin,
        destination: load.destination,
        equipmentType: load.equipmentType,
        distanceMiles: load.distanceMiles,
        ratePerMileUsd: load.ratePerMileUsd,
        pickupWindowStart: load.pickupWindowStart,
        pickupWindowEnd: load.pickupWindowEnd,
        expiresAt: load.expiresAt,
        feasibility: this.feasibility.evaluate(load, proj),
      })),
    };
  }
}
