import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../../prisma/prisma.service";
import { RecommendationPersistenceService } from "./recommendation-persistence.service";
import {
  DriverProjection,
  RankedRecommendation,
} from "../types/recommendation-breakdown.type";

interface RecommendationRow {
  rank: number;
  totalScore: number;
}

type MockPrisma = PrismaService & {
  _deleteManyMock: jest.Mock;
  _createManyMock: jest.Mock;
};

function makeConfig(topK = 10) {
  return {
    get: (key: string) => (key === "MATCHING_TOP_K" ? String(topK) : undefined),
  } as unknown as ConfigService;
}

function makePrisma(): MockPrisma {
  const deleteManyMock = jest.fn().mockResolvedValue({ count: 5 });
  const createManyMock = jest.fn().mockResolvedValue({ count: 10 });
  const txFn = jest.fn().mockImplementation(async (fn) => {
    return fn({
      driverLoadRecommendation: {
        deleteMany: deleteManyMock,
        createMany: createManyMock,
      },
    });
  });

  return {
    $transaction: txFn,
    _deleteManyMock: deleteManyMock,
    _createManyMock: createManyMock,
  } as unknown as MockPrisma;
}

const now = new Date();

function baseProjection(): DriverProjection {
  return {
    driverId: "drv-1",
    truckId: "truck-1",
    equipmentType: "Dry Van",
    effectiveLat: 35.15,
    effectiveLng: -90.05,
    effectiveCity: "Memphis",
    effectiveLocationType: "CURRENT",
    availableAt: now,
    projectedDriveRemainingMinutes: 660,
    projectedShiftRemainingMinutes: 840,
    currentDutyStatus: "DRIVING",
    breakRequired: false,
  };
}

function makeRanked(count: number): RankedRecommendation[] {
  return Array.from({ length: count }, (_, i) => ({
    load: {
      id: `load-${i}`,
      companyId: "comp-1",
      equipmentType: "Dry Van",
      originLat: 35.15,
      originLng: -90.05,
      destinationLat: 36.16,
      destinationLng: -86.78,
      origin: "Memphis, TN",
      destination: "Nashville, TN",
      distanceMiles: 210,
      rateUsd: 800,
      ratePerMileUsd: 3.8,
      pickupWindowStart: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      pickupWindowEnd: new Date(now.getTime() + 6 * 60 * 60 * 1000),
      expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
      marketStatus: "OPEN",
      brokerId: "broker-1",
      broker: { rating: 4.5, avgResponseMinutes: 3 },
    },
    feasibility: {
      status: "PASS" as const,
      reason: "PASS" as const,
      deadheadMiles: 20,
      deadheadMinutes: 28,
      linehaulMinutes: 252,
      pickupSlackMinutes: 120,
      arrivalAtPickup: new Date(now.getTime() + 2 * 60 * 60 * 1000),
    },
    breakdown: {
      feasibilitySlack: 50,
      deadheadProximity: 100,
      rateQuality: 60,
      pickupTimingFit: 80,
      urgency: 70,
      brokerQuality: 85,
      total: 100 - i * 3, // descending scores
    },
    totalScore: 100 - i * 3,
  }));
}

describe("RecommendationPersistenceService", () => {
  it("saves top 10 recommendations with rank 1..10 without gaps", async () => {
    const prisma = makePrisma();
    const svc = new RecommendationPersistenceService(prisma, makeConfig(10));
    const ranked = makeRanked(15); // 15 candidates, only top 10 saved

    const inserted = await svc.persistTopK(
      "comp-1",
      "drv-1",
      "SMART",
      ranked,
      baseProjection(),
    );

    expect(inserted).toBe(10);
    expect(prisma._createManyMock).toHaveBeenCalledTimes(1);
    const createData = prisma._createManyMock.mock.calls[0][0]
      .data as RecommendationRow[];
    expect(createData).toHaveLength(10);
    // Ranks must be 1..10 without gaps
    const ranks = createData.map((d) => d.rank);
    expect(ranks).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("deletes old recommendations before inserting new (atomic replace)", async () => {
    const prisma = makePrisma();
    const svc = new RecommendationPersistenceService(prisma, makeConfig(10));

    await svc.persistTopK(
      "comp-1",
      "drv-1",
      "SMART",
      makeRanked(5),
      baseProjection(),
    );

    expect(prisma._deleteManyMock).toHaveBeenCalledWith({
      where: { companyId: "comp-1", driverId: "drv-1", mode: "SMART" },
    });
    expect(prisma._createManyMock).toHaveBeenCalledTimes(1);
  });

  it("returns 0 and skips DB calls when ranked list is empty", async () => {
    const prisma = makePrisma();
    const svc = new RecommendationPersistenceService(prisma, makeConfig(10));

    const inserted = await svc.persistTopK(
      "comp-1",
      "drv-1",
      "HOT",
      [],
      baseProjection(),
    );

    expect(inserted).toBe(0);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("topK config limits to fewer than default when configured smaller", async () => {
    const prisma = makePrisma();
    const svc = new RecommendationPersistenceService(prisma, makeConfig(3));
    const ranked = makeRanked(10);

    const inserted = await svc.persistTopK(
      "comp-1",
      "drv-1",
      "HOT",
      ranked,
      baseProjection(),
    );

    expect(inserted).toBe(3);
    const createData = prisma._createManyMock.mock.calls[0][0]
      .data as RecommendationRow[];
    expect(createData).toHaveLength(3);
    // Sorted by score descending → top 3 scores: 100, 97, 94
    expect(createData[0].totalScore).toBeGreaterThan(createData[1].totalScore);
  });
});
