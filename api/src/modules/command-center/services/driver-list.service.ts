import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { DriverListQueryDto } from "../dto/driver-list-query.dto";

export interface DriverListItem {
  driverId: string;
  driverName: string | null;
  status: string | null;
  routeLabel: string | null;
  activeLoadRef: string | null;
  currentLocationLabel: string | null;
  etaMinutes: number | null;
  etaLabel: string | null;
  truckUnitNumber: string | null;
  equipmentType: string | null;
}

export interface DriverListResult {
  items: DriverListItem[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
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

function formatEta(etaMinutes: number | null | undefined): string | null {
  if (etaMinutes == null || etaMinutes <= 0) return null;
  if (etaMinutes < 60) return `~${etaMinutes} min`;
  const h = Math.floor(etaMinutes / 60);
  const m = etaMinutes % 60;
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`;
}

@Injectable()
export class DriverListService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    companyId: string,
    query: DriverListQueryDto,
  ): Promise<DriverListResult> {
    const { search, page, pageSize } = query;

    const where = {
      companyId,
      ...(search
        ? { fullName: { contains: search, mode: "insensitive" as const } }
        : {}),
    };

    const [totalItems, drivers] = await Promise.all([
      this.prisma.driver.count({ where }),
      this.prisma.driver.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          currentDutyStatus: true,
          lastTelemetryAt: true,
          trips: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              truck: {
                select: { unitNumber: true, equipmentType: true },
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
        orderBy: [{ lastTelemetryAt: { sort: "desc", nulls: "last" } }],
        take: pageSize,
        skip: (page - 1) * pageSize,
      }),
    ]);

    const items: DriverListItem[] = drivers.map((d) => {
      const trip = d.trips[0] ?? null;
      const loc = d.driverLocations[0] ?? null;
      const load = trip?.load ?? null;
      const truck = trip?.truck ?? null;

      const routeLabel =
        load?.origin && load?.destination
          ? `${load.origin} - ${load.destination}`
          : null;

      const activeLoadRef = load?.sourceListingId ?? load?.externalRef ?? null;

      const currentLocationLabel = formatLocation(loc?.city, loc?.stateCode);

      return {
        driverId: d.id,
        driverName: d.fullName ?? null,
        status: d.currentDutyStatus ?? null,
        routeLabel,
        activeLoadRef,
        currentLocationLabel,
        etaMinutes: loc?.etaMinutes ?? null,
        etaLabel: formatEta(loc?.etaMinutes),
        truckUnitNumber: truck?.unitNumber ?? null,
        equipmentType: truck?.equipmentType ?? null,
      };
    });

    return {
      items,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages: Math.ceil(totalItems / pageSize),
      },
    };
  }
}
