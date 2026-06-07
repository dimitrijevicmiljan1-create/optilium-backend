import { PrismaService } from "../../../prisma/prisma.service";
import { DriverListQueryDto } from "../dto/driver-list-query.dto";
import { DriverListService } from "./driver-list.service";

function makeDriver(overrides: {
  id?: string;
  fullName?: string | null;
  currentDutyStatus?: string | null;
  trip?: {
    truck?: { unitNumber: string | null; equipmentType: string | null } | null;
    load?: {
      origin: string | null;
      destination: string | null;
      sourceListingId: string | null;
      externalRef: string | null;
    } | null;
  } | null;
  loc?: {
    city: string | null;
    stateCode: string | null;
    etaMinutes: number | null;
  } | null;
}) {
  return {
    id: overrides.id ?? "drv-1",
    fullName: overrides.fullName ?? "John Doe",
    currentDutyStatus: overrides.currentDutyStatus ?? "DRIVING",
    lastTelemetryAt: new Date(),
    trips:
      overrides.trip !== undefined
        ? overrides.trip
          ? [
              {
                truck: overrides.trip.truck ?? null,
                load: overrides.trip.load ?? null,
              },
            ]
          : []
        : [
            {
              truck: { unitNumber: "T-001", equipmentType: "Dry Van" },
              load: {
                origin: "Memphis, TN",
                destination: "Nashville, TN",
                sourceListingId: "LB-001",
                externalRef: "EXT-001",
              },
            },
          ],
    driverLocations:
      overrides.loc !== undefined
        ? overrides.loc
          ? [overrides.loc]
          : []
        : [{ city: "Memphis", stateCode: "TN", etaMinutes: 75 }],
  };
}

function makePrisma(drivers: ReturnType<typeof makeDriver>[], total?: number) {
  return {
    driver: {
      count: jest.fn().mockResolvedValue(total ?? drivers.length),
      findMany: jest.fn().mockResolvedValue(drivers),
    },
  } as unknown as PrismaService;
}

function makeQuery(
  overrides: Partial<DriverListQueryDto> = {},
): DriverListQueryDto {
  const q = new DriverListQueryDto();
  q.page = overrides.page ?? 1;
  q.pageSize = overrides.pageSize ?? 25;
  q.search = overrides.search;
  return q;
}

describe("DriverListService", () => {
  it("maps routeLabel from load.origin and load.destination", async () => {
    const svc = new DriverListService(makePrisma([makeDriver({})]));

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].routeLabel).toBe("Memphis, TN - Nashville, TN");
  });

  it("returns null routeLabel when driver has no active trip", async () => {
    const svc = new DriverListService(makePrisma([makeDriver({ trip: null })]));

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].routeLabel).toBeNull();
    expect(items[0].activeLoadRef).toBeNull();
    expect(items[0].truckUnitNumber).toBeNull();
    expect(items[0].equipmentType).toBeNull();
  });

  it("prefers sourceListingId over externalRef for activeLoadRef", async () => {
    const svc = new DriverListService(
      makePrisma([
        makeDriver({
          trip: {
            truck: null,
            load: {
              origin: "A",
              destination: "B",
              sourceListingId: "SL-99",
              externalRef: "EXT-99",
            },
          },
        }),
      ]),
    );

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].activeLoadRef).toBe("SL-99");
  });

  it("falls back to externalRef when sourceListingId is null", async () => {
    const svc = new DriverListService(
      makePrisma([
        makeDriver({
          trip: {
            truck: null,
            load: {
              origin: "A",
              destination: "B",
              sourceListingId: null,
              externalRef: "EXT-FALLBACK",
            },
          },
        }),
      ]),
    );

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].activeLoadRef).toBe("EXT-FALLBACK");
  });

  it("formats currentLocationLabel as City, ST", async () => {
    const svc = new DriverListService(makePrisma([makeDriver({})]));

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].currentLocationLabel).toBe("Memphis, TN");
  });

  it("returns null locationLabel when no isCurrent location", async () => {
    const svc = new DriverListService(makePrisma([makeDriver({ loc: null })]));

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].currentLocationLabel).toBeNull();
    expect(items[0].etaMinutes).toBeNull();
    expect(items[0].etaLabel).toBeNull();
  });

  it("formats etaLabel correctly — hours and minutes", async () => {
    const svc = new DriverListService(
      makePrisma([
        makeDriver({
          loc: { city: "Dallas", stateCode: "TX", etaMinutes: 95 },
        }),
      ]),
    );

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].etaMinutes).toBe(95);
    expect(items[0].etaLabel).toBe("~1h 35m");
  });

  it("formats etaLabel correctly — minutes only", async () => {
    const svc = new DriverListService(
      makePrisma([
        makeDriver({
          loc: { city: "Dallas", stateCode: "TX", etaMinutes: 45 },
        }),
      ]),
    );

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].etaLabel).toBe("~45 min");
  });

  it("formats etaLabel correctly — exact hours, no minutes", async () => {
    const svc = new DriverListService(
      makePrisma([
        makeDriver({
          loc: { city: "Dallas", stateCode: "TX", etaMinutes: 120 },
        }),
      ]),
    );

    const { items } = await svc.list("c1", makeQuery());

    expect(items[0].etaLabel).toBe("~2h");
  });

  it("computes pagination correctly", async () => {
    const svc = new DriverListService(makePrisma([makeDriver({})], 53));

    const { pagination } = await svc.list(
      "c1",
      makeQuery({ page: 2, pageSize: 10 }),
    );

    expect(pagination.page).toBe(2);
    expect(pagination.pageSize).toBe(10);
    expect(pagination.totalItems).toBe(53);
    expect(pagination.totalPages).toBe(6);
  });

  it("passes search filter through to Prisma where clause", async () => {
    const prisma = makePrisma([]);
    const svc = new DriverListService(prisma);

    await svc.list("c1", makeQuery({ search: "John" }));

    const countCall = (prisma.driver.count as jest.Mock).mock.calls[0][0];
    expect(countCall.where.fullName).toEqual({
      contains: "John",
      mode: "insensitive",
    });
    // companyId always in where — tenant isolation
    expect(countCall.where.companyId).toBe("c1");
  });

  it("omits fullName filter when no search provided", async () => {
    const prisma = makePrisma([]);
    const svc = new DriverListService(prisma);

    await svc.list("c1", makeQuery());

    const countCall = (prisma.driver.count as jest.Mock).mock.calls[0][0];
    expect(countCall.where.fullName).toBeUndefined();
    expect(countCall.where.companyId).toBe("c1");
  });
});
