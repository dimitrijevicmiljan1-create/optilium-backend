import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";

export interface EarningsSummary {
  previousDayUsd: number;
  previousWeekUsd: number;
  previousMonthUsd: number;
}

function sumRateUsd(trips: { load: { rateUsd: unknown } | null }[]): number {
  return trips.reduce(
    (acc, t) => acc + (t.load?.rateUsd ? Number(t.load.rateUsd) : 0),
    0,
  );
}

@Injectable()
export class EarningsSummaryService {
  constructor(private readonly prisma: PrismaService) {}

  async getEarnings(
    driverId: string,
    companyId: string,
  ): Promise<EarningsSummary> {
    const now = Date.now();
    const dayStart = new Date(now - 24 * 60 * 60 * 1000);
    const weekStart = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(now - 30 * 24 * 60 * 60 * 1000);

    const baseWhere = { driverId, companyId, status: "COMPLETED" };
    const select = { load: { select: { rateUsd: true } } };

    const [dayTrips, weekTrips, monthTrips] = await Promise.all([
      this.prisma.trip.findMany({
        where: { ...baseWhere, updatedAt: { gte: dayStart } },
        select,
      }),
      this.prisma.trip.findMany({
        where: { ...baseWhere, updatedAt: { gte: weekStart } },
        select,
      }),
      this.prisma.trip.findMany({
        where: { ...baseWhere, updatedAt: { gte: monthStart } },
        select,
      }),
    ]);

    return {
      previousDayUsd: sumRateUsd(dayTrips),
      previousWeekUsd: sumRateUsd(weekTrips),
      previousMonthUsd: sumRateUsd(monthTrips),
    };
  }
}
