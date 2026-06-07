import { PrismaService } from "../../../prisma/prisma.service";
import { DriverAvailabilityProjectionService } from "../projection/driver-availability-projection.service";
import { CandidateSelectionService } from "../services/candidate-selection.service";
import { LoadFeasibilityService } from "../feasibility/load-feasibility.service";
import { RecommendationScoringService } from "../scoring/recommendation-scoring.service";
import { RecommendationPersistenceService } from "../services/recommendation-persistence.service";
import { ConfigService } from "@nestjs/config";
import {
  AllRecomputeStats,
  MatchingRuntimeService,
} from "./matching-runtime.service";

// Two companies: alpha has 2 active drivers, beta has 1.
// driver.findMany is conditional on where.companyId — this is what proves per-company isolation.
function makePrisma() {
  return {
    company: {
      findMany: jest.fn().mockResolvedValue([
        { id: "c1", slug: "alpha" },
        { id: "c2", slug: "beta" },
      ]),
      findUnique: jest
        .fn()
        .mockImplementation(({ where }: { where: { slug: string } }) => {
          if (where.slug === "alpha")
            return Promise.resolve({ id: "c1", slug: "alpha" });
          if (where.slug === "beta")
            return Promise.resolve({ id: "c2", slug: "beta" });
          return Promise.resolve(null);
        }),
    },
    driver: {
      findMany: jest
        .fn()
        .mockImplementation(({ where }: { where: { companyId: string } }) => {
          if (where.companyId === "c1")
            return Promise.resolve([{ id: "d1" }, { id: "d2" }]);
          if (where.companyId === "c2") return Promise.resolve([{ id: "d3" }]);
          return Promise.resolve([]);
        }),
    },
  } as unknown as PrismaService;
}

// projection returns null → recomputeDriver short-circuits with zero stats.
// Downstream services (candidates, feasibility, scoring, persistence) are never called.
function makeProjection() {
  return {
    project: jest.fn().mockResolvedValue(null),
  } as unknown as DriverAvailabilityProjectionService;
}

function makeConfig() {
  return {
    get: jest.fn().mockReturnValue(undefined),
  } as unknown as ConfigService;
}

function makeSvc(prismaOverride?: PrismaService) {
  return new MatchingRuntimeService(
    prismaOverride ?? makePrisma(),
    makeProjection(),
    {} as unknown as CandidateSelectionService,
    {} as unknown as LoadFeasibilityService,
    {} as unknown as RecommendationScoringService,
    {} as unknown as RecommendationPersistenceService,
    makeConfig(),
  );
}

describe("MatchingRuntimeService.recomputeAll()", () => {
  it("returns one entry per company with correct companySlug", async () => {
    const svc = makeSvc();

    const results = await svc.recomputeAll();

    expect(results).toHaveLength(2);
    expect(results[0].companySlug).toBe("alpha");
    expect(results[1].companySlug).toBe("beta");
  });

  it("driversProcessed reflects actual driver count per company — proves per-company isolation", async () => {
    const svc = makeSvc();

    const results = await svc.recomputeAll();

    // alpha has 2 drivers (d1, d2), beta has 1 driver (d3)
    expect(results[0].driversProcessed).toBe(2);
    expect(results[1].driversProcessed).toBe(1);
  });

  it("each company is queried separately via companyId — no cross-contamination", async () => {
    const prisma = makePrisma();
    const svc = makeSvc(prisma);

    await svc.recomputeAll();

    const driverCalls = (prisma.driver.findMany as jest.Mock).mock.calls as {
      where: { companyId: string };
    }[][];

    const queriedIds = driverCalls.map((args) => args[0].where.companyId);
    expect(queriedIds).toContain("c1");
    expect(queriedIds).toContain("c2");
    expect(queriedIds).toHaveLength(2);
  });

  it("with companySlug filter — processes only that company", async () => {
    const svc = makeSvc();

    const results = await svc.recomputeAll("alpha");

    expect(results).toHaveLength(1);
    expect(results[0].companySlug).toBe("alpha");
    expect(results[0].driversProcessed).toBe(2);
  });

  it("with unknown companySlug — throws company-not-found error", async () => {
    const svc = makeSvc();

    await expect(svc.recomputeAll("unknown")).rejects.toThrow(
      "Company not found: unknown",
    );
  });

  it("getStatus() returns the results of the last recomputeAll() call", async () => {
    const svc = makeSvc();
    await svc.recomputeAll();

    const status = svc.getStatus() as AllRecomputeStats[];

    expect(Array.isArray(status)).toBe(true);
    expect(status).toHaveLength(2);
    expect(status[0].companySlug).toBe("alpha");
    expect(status[1].companySlug).toBe("beta");
  });

  it("returns empty array when no companies have active drivers", async () => {
    const emptyPrisma = {
      company: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
      },
      driver: { findMany: jest.fn() },
    } as unknown as PrismaService;
    const svc = makeSvc(emptyPrisma);

    const results = await svc.recomputeAll();

    expect(results).toHaveLength(0);
  });

  it("continues processing remaining companies when one throws", async () => {
    const faultyPrisma = {
      company: {
        findMany: jest.fn().mockResolvedValue([
          { id: "c1", slug: "alpha" },
          { id: "c2", slug: "beta" },
        ]),
        findUnique: jest.fn(),
      },
      driver: {
        findMany: jest
          .fn()
          .mockImplementationOnce(() => Promise.reject(new Error("DB timeout")))
          .mockResolvedValueOnce([{ id: "d3" }]),
      },
    } as unknown as PrismaService;
    const svc = makeSvc(faultyPrisma);

    // alpha throws, beta succeeds → only beta in results
    const results = await svc.recomputeAll();

    expect(results).toHaveLength(1);
    expect(results[0].companySlug).toBe("beta");
  });
});
