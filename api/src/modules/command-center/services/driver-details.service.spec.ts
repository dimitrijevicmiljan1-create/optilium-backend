import { NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { DriverDetailsService } from "./driver-details.service";
import {
  EarningsSummaryService,
  EarningsSummary,
} from "./earnings-summary.service";
import {
  RecommendationItem,
  RecommendationService,
} from "./recommendation.service";

const EARNINGS: EarningsSummary = {
  previousDayUsd: 0,
  previousWeekUsd: 0,
  previousMonthUsd: 0,
};

function makeDriverRow(
  overrides: {
    id?: string;
    companyId?: string;
    withTrip?: boolean;
    withLoc?: boolean;
  } = {},
) {
  const withTrip = overrides.withTrip ?? true;
  const withLoc = overrides.withLoc ?? true;

  return {
    id: overrides.id ?? "drv-1",
    fullName: "Alice Driver",
    phone: "555-1234",
    email: "alice@demo.local",
    status: "ACTIVE",
    trips: withTrip
      ? [
          {
            truck: {
              id: "trk-1",
              unitNumber: "T-001",
              equipmentType: "Dry Van",
            },
            load: {
              origin: "Memphis, TN",
              destination: "Nashville, TN",
              sourceListingId: "SL-1",
              externalRef: "EXT-1",
            },
          },
        ]
      : [],
    driverLocations: withLoc
      ? [{ city: "Memphis", stateCode: "TN", etaMinutes: 90 }]
      : [],
  };
}

function makePrisma(row: ReturnType<typeof makeDriverRow> | null) {
  return {
    driver: {
      findFirst: jest.fn().mockResolvedValue(row),
    },
  } as unknown as PrismaService;
}

function makeRecommendationService(
  smart: RecommendationItem[] = [],
  hot: RecommendationItem[] = [],
): RecommendationService {
  return {
    getForDriver: jest
      .fn()
      .mockResolvedValueOnce(smart)
      .mockResolvedValueOnce(hot),
  } as unknown as RecommendationService;
}

function makeEarningsService(
  earnings: EarningsSummary = EARNINGS,
): EarningsSummaryService {
  return {
    getEarnings: jest.fn().mockResolvedValue(earnings),
  } as unknown as EarningsSummaryService;
}

describe("DriverDetailsService", () => {
  it("throws NotFoundException when driverId belongs to different company", async () => {
    const svc = new DriverDetailsService(
      makePrisma(null),
      makeRecommendationService(),
      makeEarningsService(),
    );

    await expect(svc.getDetails("drv-other", "c1")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("returns correct driver profile fields", async () => {
    const svc = new DriverDetailsService(
      makePrisma(makeDriverRow()),
      makeRecommendationService(),
      makeEarningsService(),
    );

    const result = await svc.getDetails("drv-1", "c1");

    expect(result.driver.id).toBe("drv-1");
    expect(result.driver.fullName).toBe("Alice Driver");
    expect(result.driver.email).toBe("alice@demo.local");
  });

  it("maps activeTrip from the active trip and load", async () => {
    const svc = new DriverDetailsService(
      makePrisma(makeDriverRow()),
      makeRecommendationService(),
      makeEarningsService(),
    );

    const result = await svc.getDetails("drv-1", "c1");

    expect(result.activeTrip?.routeOrigin).toBe("Memphis, TN");
    expect(result.activeTrip?.routeDestination).toBe("Nashville, TN");
    expect(result.activeTrip?.activeLoadRef).toBe("SL-1");
    expect(result.activeTrip?.currentLocationLabel).toBe("Memphis, TN");
    expect(result.activeTrip?.etaMinutes).toBe(90);
    expect(result.activeTrip?.etaLabel).toBe("~1h 30m");
  });

  it("returns null activeTrip when driver has no active trip", async () => {
    const svc = new DriverDetailsService(
      makePrisma(makeDriverRow({ withTrip: false })),
      makeRecommendationService(),
      makeEarningsService(),
    );

    const result = await svc.getDetails("drv-1", "c1");

    expect(result.activeTrip).toBeNull();
    expect(result.truck).toBeNull();
  });

  it("returns qualifications as null placeholders", async () => {
    const svc = new DriverDetailsService(
      makePrisma(makeDriverRow()),
      makeRecommendationService(),
      makeEarningsService(),
    );

    const result = await svc.getDetails("drv-1", "c1");

    expect(result.qualifications.cdlClass).toBeNull();
    expect(result.qualifications.endorsements).toBeNull();
  });

  it("returns empty smart and hot arrays when no recommendations exist", async () => {
    const svc = new DriverDetailsService(
      makePrisma(makeDriverRow()),
      makeRecommendationService([], []),
      makeEarningsService(),
    );

    const result = await svc.getDetails("drv-1", "c1");

    expect(result.recommendations.smart).toEqual([]);
    expect(result.recommendations.hot).toEqual([]);
  });

  it("includes earnings in the response", async () => {
    const earnings: EarningsSummary = {
      previousDayUsd: 450,
      previousWeekUsd: 3200,
      previousMonthUsd: 11500,
    };
    const svc = new DriverDetailsService(
      makePrisma(makeDriverRow()),
      makeRecommendationService(),
      makeEarningsService(earnings),
    );

    const result = await svc.getDetails("drv-1", "c1");

    expect(result.earnings.previousDayUsd).toBe(450);
    expect(result.earnings.previousWeekUsd).toBe(3200);
    expect(result.earnings.previousMonthUsd).toBe(11500);
  });

  it("queries prisma with both driverId and companyId for tenant isolation", async () => {
    const prisma = makePrisma(makeDriverRow());
    const svc = new DriverDetailsService(
      prisma,
      makeRecommendationService(),
      makeEarningsService(),
    );

    await svc.getDetails("drv-1", "c1");

    const call = (prisma.driver.findFirst as jest.Mock).mock.calls[0][0];
    expect(call.where.id).toBe("drv-1");
    expect(call.where.companyId).toBe("c1");
  });
});
