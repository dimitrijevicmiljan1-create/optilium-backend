import { RecommendationMode } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { RecommendationService } from "./recommendation.service";

function makeRec(
  rank: number,
  overrides: {
    sourceListingId?: string | null;
    externalRef?: string | null;
    broker?: { name: string; email: string; phone: string } | null;
  } = {},
) {
  return {
    id: `rec-${rank}`,
    mode: RecommendationMode.SMART,
    rank,
    loadId: `load-${rank}`,
    totalScore: 85 - rank * 2, // Prisma Decimal → use plain number here for simplicity
    effectiveLocationType: "CURRENT",
    deadheadMinutes: 28,
    load: {
      origin: "Memphis, TN",
      destination: "Nashville, TN",
      sourceListingId:
        overrides.sourceListingId !== undefined
          ? overrides.sourceListingId
          : `SL-${rank}`,
      externalRef:
        overrides.externalRef !== undefined
          ? overrides.externalRef
          : `EXT-${rank}`,
      equipmentType: "Dry Van",
      distanceMiles: 210,
      weightLb: 42000,
      rateUsd: 820,
      ratePerMileUsd: 3.9,
      pickupWindowStart: new Date("2026-05-01T10:00:00Z"),
      pickupWindowEnd: new Date("2026-05-01T14:00:00Z"),
      broker:
        overrides.broker !== undefined
          ? overrides.broker
          : { name: "FastBroker", email: "fast@broker.com", phone: "555-9999" },
    },
  };
}

function makePrisma(recs: ReturnType<typeof makeRec>[]) {
  return {
    driverLoadRecommendation: {
      findMany: jest.fn().mockResolvedValue(recs),
    },
  } as unknown as PrismaService;
}

describe("RecommendationService", () => {
  it("returns empty array when no recommendations exist", async () => {
    const svc = new RecommendationService(makePrisma([]));

    const result = await svc.getForDriver(
      "drv-1",
      "c1",
      RecommendationMode.SMART,
    );

    expect(result).toEqual([]);
  });

  it("maps all required fields correctly", async () => {
    const svc = new RecommendationService(makePrisma([makeRec(1)]));

    const [item] = await svc.getForDriver(
      "drv-1",
      "c1",
      RecommendationMode.SMART,
    );

    expect(item.recommendationId).toBe("rec-1");
    expect(item.mode).toBe("SMART");
    expect(item.rank).toBe(1);
    expect(item.loadId).toBe("load-1");
    expect(item.origin).toBe("Memphis, TN");
    expect(item.destination).toBe("Nashville, TN");
    expect(item.equipmentType).toBe("Dry Van");
    expect(item.distanceMiles).toBe(210);
    expect(item.weightLb).toBe(42000);
    expect(item.rateUsd).toBe(820);
    expect(item.ratePerMileUsd).toBe(3.9);
    expect(item.effectiveLocationType).toBe("CURRENT");
    expect(item.deadheadMinutes).toBe(28);
    expect(item.broker?.name).toBe("FastBroker");
    expect(item.broker?.email).toBe("fast@broker.com");
    expect(item.broker?.phone).toBe("555-9999");
  });

  it("prefers sourceListingId over externalRef for loadRef", async () => {
    const svc = new RecommendationService(
      makePrisma([
        makeRec(1, {
          sourceListingId: "SL-PREFERRED",
          externalRef: "EXT-FALLBACK",
        }),
      ]),
    );

    const [item] = await svc.getForDriver(
      "drv-1",
      "c1",
      RecommendationMode.SMART,
    );

    expect(item.loadRef).toBe("SL-PREFERRED");
  });

  it("falls back to externalRef when sourceListingId is null", async () => {
    const svc = new RecommendationService(
      makePrisma([
        makeRec(1, { sourceListingId: null, externalRef: "EXT-FALLBACK" }),
      ]),
    );

    const [item] = await svc.getForDriver(
      "drv-1",
      "c1",
      RecommendationMode.SMART,
    );

    expect(item.loadRef).toBe("EXT-FALLBACK");
  });

  it("returns null broker when load has no broker", async () => {
    const svc = new RecommendationService(
      makePrisma([makeRec(1, { broker: null })]),
    );

    const [item] = await svc.getForDriver(
      "drv-1",
      "c1",
      RecommendationMode.SMART,
    );

    expect(item.broker).toBeNull();
  });

  it("preserves ascending rank order from Prisma query", async () => {
    const svc = new RecommendationService(
      makePrisma([makeRec(1), makeRec(2), makeRec(3)]),
    );

    const result = await svc.getForDriver(
      "drv-1",
      "c1",
      RecommendationMode.SMART,
    );

    expect(result.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it("queries with correct driverId, companyId, and mode for tenant isolation", async () => {
    const prisma = makePrisma([]);
    const svc = new RecommendationService(prisma);

    await svc.getForDriver("drv-X", "company-Y", RecommendationMode.HOT);

    const call = (prisma.driverLoadRecommendation.findMany as jest.Mock).mock
      .calls[0][0];
    expect(call.where.driverId).toBe("drv-X");
    expect(call.where.companyId).toBe("company-Y");
    expect(call.where.mode).toBe(RecommendationMode.HOT);
    expect(call.orderBy).toEqual({ rank: "asc" });
  });
});
