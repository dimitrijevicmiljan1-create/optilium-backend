import { BadRequestException, NotFoundException } from "@nestjs/common";
import { IngestionService } from "./ingestion.service";
import { IngestionEntityRouterService } from "./router/ingestion-entity-router.service";
import { TenantPrismaService } from "../../common/infrastructure/tenant-prisma.service";
import { PrismaService } from "../../prisma/prisma.service";
import { IngestionEventDto } from "./dto/ingestion-event.dto";

describe("IngestionService (three-phase audit)", () => {
  const companyId = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const dto: IngestionEventDto = {
    companySlug: "demo",
    sourceSystem: "unit",
    sourceEventId: "se-1",
    eventType: "UPSERT",
    entityType: "LOAD",
    occurredAt: new Date().toISOString(),
    dedupKey: "unit-dedup-1",
    payload: { externalRef: "U-1", status: "NEW" },
  };

  let prisma: jest.Mocked<Pick<PrismaService, "$queryRaw">>;
  let tenantPrisma: { withCompanyIdTransaction: jest.Mock };
  let router: { route: jest.Mock };
  let service: IngestionService;

  beforeEach(() => {
    prisma = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue([{ resolve_company_id_by_slug: companyId }]),
    };
    tenantPrisma = { withCompanyIdTransaction: jest.fn() };
    router = { route: jest.fn() };
    service = new IngestionService(
      prisma as unknown as PrismaService,
      tenantPrisma as unknown as TenantPrismaService,
      router as unknown as IngestionEntityRouterService,
    );
  });

  it("resolves company and completes Steps A then B", async () => {
    let step = 0;
    tenantPrisma.withCompanyIdTransaction.mockImplementation(
      async (
        _cid: string,
        fn: (tx: unknown, cid: string) => Promise<unknown>,
      ) => {
        step += 1;
        if (step === 1) {
          const tx = {
            ingestionEvent: {
              create: jest.fn().mockResolvedValue({ id: "evt-1" }),
            },
          };
          return fn(tx, companyId);
        }
        if (step === 2) {
          const tx = {
            ingestionEvent: {
              update: jest.fn().mockResolvedValue(undefined),
            },
          };
          return fn(tx, companyId);
        }
        throw new Error(`unexpected step ${step}`);
      },
    );
    router.route.mockResolvedValue(undefined);

    const out = await service.handleEvent(dto);
    expect(out).toMatchObject({ ok: true, ingestionEventId: "evt-1" });
    expect(tenantPrisma.withCompanyIdTransaction).toHaveBeenCalledTimes(2);
    expect(router.route).toHaveBeenCalledTimes(1);
  });

  it("when Step B fails and Step C fails, still propagates original router error", async () => {
    let step = 0;
    tenantPrisma.withCompanyIdTransaction.mockImplementation(
      async (
        _cid: string,
        fn: (tx: unknown, cid: string) => Promise<unknown>,
      ) => {
        step += 1;
        if (step === 1) {
          const tx = {
            ingestionEvent: {
              create: jest.fn().mockResolvedValue({ id: "evt-2" }),
            },
          };
          return fn(tx, companyId);
        }
        if (step === 2) {
          const tx = {
            ingestionEvent: {
              update: jest.fn().mockResolvedValue(undefined),
            },
          };
          return fn(tx, companyId);
        }
        if (step === 3) {
          const tx = {
            ingestionEvent: {
              update: jest
                .fn()
                .mockRejectedValue(new Error("audit db unavailable")),
            },
          };
          return fn(tx, companyId);
        }
        throw new Error(`unexpected step ${step}`);
      },
    );
    router.route.mockRejectedValue(new Error("router explosion"));

    try {
      await service.handleEvent(dto);
      throw new Error("expected handleEvent to throw");
    } catch (e) {
      if (e instanceof Error && e.message === "expected handleEvent to throw") {
        throw e;
      }
      expect(e).toBeInstanceOf(BadRequestException);
      const body = (e as BadRequestException).getResponse();
      expect(JSON.stringify(body)).toContain("router explosion");
    }

    expect(tenantPrisma.withCompanyIdTransaction).toHaveBeenCalledTimes(3);
  });

  it("rethrows HttpException from router unchanged", async () => {
    let step = 0;
    tenantPrisma.withCompanyIdTransaction.mockImplementation(
      async (
        _cid: string,
        fn: (tx: unknown, cid: string) => Promise<unknown>,
      ) => {
        step += 1;
        if (step === 1) {
          const tx = {
            ingestionEvent: {
              create: jest.fn().mockResolvedValue({ id: "evt-3" }),
            },
          };
          return fn(tx, companyId);
        }
        if (step === 2) {
          const tx = {
            ingestionEvent: {
              update: jest.fn(),
            },
          };
          return fn(tx, companyId);
        }
        if (step === 3) {
          const tx = {
            ingestionEvent: {
              update: jest.fn().mockResolvedValue(undefined),
            },
          };
          return fn(tx, companyId);
        }
        throw new Error(`unexpected step ${step}`);
      },
    );
    router.route.mockRejectedValue(new BadRequestException("router says no"));

    try {
      await service.handleEvent(dto);
      throw new Error("expected handleEvent to throw");
    } catch (e) {
      if (e instanceof Error && e.message === "expected handleEvent to throw") {
        throw e;
      }
      expect(e).toBeInstanceOf(BadRequestException);
      const body = (e as BadRequestException).getResponse();
      if (typeof body === "object" && body !== null && "message" in body) {
        expect(String((body as { message: string }).message)).toContain(
          "router says no",
        );
      } else {
        expect(String(body)).toContain("router says no");
      }
    }
    expect(tenantPrisma.withCompanyIdTransaction).toHaveBeenCalledTimes(3);
  });

  it("throws NotFound when company slug does not resolve", async () => {
    prisma.$queryRaw.mockResolvedValue([{ resolve_company_id_by_slug: null }]);
    await expect(service.handleEvent(dto)).rejects.toThrow(NotFoundException);
    expect(tenantPrisma.withCompanyIdTransaction).not.toHaveBeenCalled();
  });
});
