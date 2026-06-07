import { Injectable } from "@nestjs/common";
import { FakeEldRuntimeStatus } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { haversineMiles } from "../../fake-eld/services/telemetry-math";

export interface DriverZone {
  lat: number;
  lng: number;
  projectedLat?: number;
  projectedLng?: number;
}

@Injectable()
export class MarketRelevanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveDriverZones(companySlug: string): Promise<DriverZone[]> {
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) return [];

    const now = new Date();
    const soonWindow = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    const minEta = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    const currentLocations = await this.prisma.driverLocation.findMany({
      where: { companyId: company.id, isCurrent: true },
    });

    const zones: DriverZone[] = currentLocations.map((loc) => ({
      lat: loc.lat.toNumber(),
      lng: loc.lng.toNumber(),
    }));

    // Add projected delivery zones for drivers arriving soon (2-6h)
    const nearingDelivery = await this.prisma.fakeEldRuntimeState.findMany({
      where: {
        companyId: company.id,
        status: FakeEldRuntimeStatus.RUNNING,
        etaAt: { gte: minEta, lte: soonWindow },
      },
    });

    for (const state of nearingDelivery) {
      if (state.targetLat && state.targetLng) {
        const existingZone = zones.find(
          (z) =>
            z.lat === state.currentLat.toNumber() &&
            z.lng === state.currentLng.toNumber(),
        );
        if (existingZone) {
          existingZone.projectedLat = state.targetLat.toNumber();
          existingZone.projectedLng = state.targetLng.toNumber();
        } else {
          zones.push({
            lat: state.currentLat.toNumber(),
            lng: state.currentLng.toNumber(),
            projectedLat: state.targetLat.toNumber(),
            projectedLng: state.targetLng.toNumber(),
          });
        }
      }
    }

    return zones;
  }

  isRelevant(
    originLat: number,
    originLng: number,
    zones: DriverZone[],
    radiusMiles = 150,
  ): boolean {
    for (const zone of zones) {
      if (
        haversineMiles(originLat, originLng, zone.lat, zone.lng) <= radiusMiles
      )
        return true;
      if (
        zone.projectedLat !== undefined &&
        zone.projectedLng !== undefined &&
        haversineMiles(
          originLat,
          originLng,
          zone.projectedLat,
          zone.projectedLng,
        ) <= radiusMiles
      ) {
        return true;
      }
    }
    return false;
  }
}
