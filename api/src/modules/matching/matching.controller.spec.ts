import { BadRequestException, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { MatchingRuntimeService } from "./runtime/matching-runtime.service";
import { RecommendationReadService } from "./services/recommendation-read.service";
import { MatchingController } from "./matching.controller";

function makeController(companyRow?: { id: string; slug: string } | null) {
  const resolvedCompany =
    companyRow === undefined ? { id: "c1", slug: "demo" } : companyRow;

  const prisma = {
    company: {
      findUnique: jest.fn().mockResolvedValue(resolvedCompany),
    },
  } as unknown as PrismaService;

  const runtime = {
    recomputeAll: jest.fn().mockResolvedValue([]),
    recomputeDriver: jest.fn().mockResolvedValue({}),
    getStatus: jest.fn().mockReturnValue({ status: "No recompute run yet" }),
  } as unknown as MatchingRuntimeService;

  const read = {
    getRecommendations: jest.fn().mockResolvedValue({ smart: [], hot: [] }),
    getFeasibilityDebug: jest.fn().mockResolvedValue({}),
  } as unknown as RecommendationReadService;

  return {
    ctrl: new MatchingController(prisma, runtime, read),
    prisma,
    runtime,
    read,
  };
}

describe("MatchingController — companySlug validation (400)", () => {
  describe("POST recompute-driver/:driverId", () => {
    it("missing companySlug → BadRequestException", async () => {
      const { ctrl } = makeController();
      await expect(ctrl.recomputeDriver("drv-1", undefined)).rejects.toThrow(
        BadRequestException,
      );
    });

    it("missing companySlug → message is 'Query parameter companySlug is required'", async () => {
      const { ctrl } = makeController();
      await expect(ctrl.recomputeDriver("drv-1", undefined)).rejects.toThrow(
        "Query parameter companySlug is required",
      );
    });

    it("unknown company slug → NotFoundException", async () => {
      const { ctrl } = makeController(null);
      await expect(ctrl.recomputeDriver("drv-1", "unknown")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("valid slug → delegates to runtime.recomputeDriver", async () => {
      const { ctrl, runtime } = makeController();
      await ctrl.recomputeDriver("drv-1", "demo");
      expect(runtime.recomputeDriver).toHaveBeenCalledWith("drv-1", "c1");
    });
  });

  describe("GET drivers/:driverId/recommendations", () => {
    it("missing companySlug → BadRequestException", async () => {
      const { ctrl } = makeController();
      await expect(ctrl.recommendations("drv-1", undefined)).rejects.toThrow(
        BadRequestException,
      );
    });

    it("missing companySlug → message is 'Query parameter companySlug is required'", async () => {
      const { ctrl } = makeController();
      await expect(ctrl.recommendations("drv-1", undefined)).rejects.toThrow(
        "Query parameter companySlug is required",
      );
    });

    it("unknown company slug → NotFoundException", async () => {
      const { ctrl } = makeController(null);
      await expect(ctrl.recommendations("drv-1", "unknown")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("valid slug → delegates to read.getRecommendations", async () => {
      const { ctrl, read } = makeController();
      await ctrl.recommendations("drv-1", "demo");
      expect(read.getRecommendations).toHaveBeenCalledWith("drv-1", "c1");
    });
  });

  describe("GET drivers/:driverId/feasibility-debug", () => {
    it("missing companySlug → BadRequestException", async () => {
      const { ctrl } = makeController();
      await expect(ctrl.feasibilityDebug("drv-1", undefined)).rejects.toThrow(
        BadRequestException,
      );
    });

    it("missing companySlug → message is 'Query parameter companySlug is required'", async () => {
      const { ctrl } = makeController();
      await expect(ctrl.feasibilityDebug("drv-1", undefined)).rejects.toThrow(
        "Query parameter companySlug is required",
      );
    });

    it("unknown company slug → NotFoundException", async () => {
      const { ctrl } = makeController(null);
      await expect(ctrl.feasibilityDebug("drv-1", "unknown")).rejects.toThrow(
        NotFoundException,
      );
    });

    it("valid slug → delegates to read.getFeasibilityDebug", async () => {
      const { ctrl, read } = makeController();
      await ctrl.feasibilityDebug("drv-1", "demo");
      expect(read.getFeasibilityDebug).toHaveBeenCalledWith("drv-1", "c1");
    });
  });

  describe("POST runtime/recompute-all", () => {
    it("without companySlug → processes all companies (no 400)", async () => {
      const { ctrl, runtime } = makeController();
      await ctrl.recomputeAll(undefined);
      expect(runtime.recomputeAll).toHaveBeenCalledWith(undefined);
    });

    it("with companySlug → filters to that company", async () => {
      const { ctrl, runtime } = makeController();
      await ctrl.recomputeAll("demo");
      expect(runtime.recomputeAll).toHaveBeenCalledWith("demo");
    });
  });
});
