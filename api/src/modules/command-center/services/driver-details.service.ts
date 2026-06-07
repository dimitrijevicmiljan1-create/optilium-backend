import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { EarningsSummaryService } from "./earnings-summary.service";
import {
  RecommendationItem,
  RecommendationService,
} from "./recommendation.service";

function formatEta(etaMinutes: number | null | undefined): string | null {
  if (etaMinutes == null || etaMinutes <= 0) return null;
  if (etaMinutes < 60) return `~${etaMinutes} min`;
  const h = Math.floor(etaMinutes / 60);
  const m = etaMinutes % 60;
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

function formatLocation(
  city: string | null | undefined,
  stateCode: string | null | undefined,
): string | null {
  if (city && stateCode) return `${city}, ${stateCode}`;
  if (city) return city;
  if (stateCode) return stateCode;
  return null;
}

export interface DriverDetailsResponse {
  driver: {
    id: string;
    fullName: string | null;
    phone: string | null;
    email: string | null;
    status: string | null;
  };
  truck: {
    id: string;
    unitNumber: string | null;
    equipmentType: string | null;
  } | null;
  qualifications: {
    cdlClass: null;
    endorsements: null;
  };
  activeTrip: {
    routeOrigin: string | null;
    routeDestination: string | null;
    activeLoadRef: string | null;
    currentLocationLabel: string | null;
    etaMinutes: number | null;
    etaLabel: string | null;
  } | null;
  earnings: {
    previousDayUsd: number;
    previousWeekUsd: number;
    previousMonthUsd: number;
  };
  recommendations: {
    smart: RecommendationItem[];
    hot: RecommendationItem[];
  };
}

@Injectable()
export class DriverDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly recommendationService: RecommendationService,
    private readonly earningsService: EarningsSummaryService,
  ) {}

  async getDetails(
    driverId: string,
    companyId: string,
  ): Promise<DriverDetailsResponse> {
    const [driver, smart, hot, earnings] = await Promise.all([
      this.prisma.driver.findFirst({
        where: { id: driverId, companyId },
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
          status: true,
          trips: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              truck: {
                select: { id: true, unitNumber: true, equipmentType: true },
              },
              load: {
                select: {
                  origin: true,
                  destination: true,
                  sourceListingId: true,
                  externalRef: true,
                },
              },
            },
          },
          driverLocations: {
            where: { isCurrent: true },
            take: 1,
            select: { city: true, stateCode: true, etaMinutes: true },
          },
        },
      }),
      this.recommendationService.getForDriver(driverId, companyId, "SMART"),
      this.recommendationService.getForDriver(driverId, companyId, "HOT"),
      this.earningsService.getEarnings(driverId, companyId),
    ]);

    if (!driver) throw new NotFoundException(`Driver not found: ${driverId}`);

    const trip = driver.trips[0] ?? null;
    const loc = driver.driverLocations[0] ?? null;
    const load = trip?.load ?? null;
    const truck = trip?.truck ?? null;

    const currentLocationLabel = formatLocation(loc?.city, loc?.stateCode);

    return {
      driver: {
        id: driver.id,
        fullName: driver.fullName ?? null,
        phone: driver.phone ?? null,
        email: driver.email ?? null,
        status: driver.status ?? null,
      },
      truck: truck
        ? {
            id: truck.id,
            unitNumber: truck.unitNumber ?? null,
            equipmentType: truck.equipmentType ?? null,
          }
        : null,
      qualifications: { cdlClass: null, endorsements: null },
      activeTrip: trip
        ? {
            routeOrigin: load?.origin ?? null,
            routeDestination: load?.destination ?? null,
            activeLoadRef: load?.sourceListingId ?? load?.externalRef ?? null,
            currentLocationLabel,
            etaMinutes: loc?.etaMinutes ?? null,
            etaLabel: formatEta(loc?.etaMinutes),
          }
        : null,
      earnings,
      recommendations: { smart, hot },
    };
  }
}
