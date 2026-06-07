import { PrismaService } from "../../../prisma/prisma.service";
import { DriverAvailabilityProjectionService } from "./driver-availability-projection.service";

// Minimal PrismaService mock factory
function makePrisma(overrides: {
  driver?: object | null;
  trip?: object | null;
  driverLocation?: object | null;
  eldState?: object | null;
  eldSnapshot?: object | null;
}) {
  return {
    driver: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          overrides.driver !== undefined
            ? overrides.driver
            : { id: "drv-1", currentDutyStatus: "DRIVING" },
        ),
    },
    trip: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          overrides.trip !== undefined ? overrides.trip : null,
        ),
    },
    driverLocation: {
      findFirst: jest.fn().mockResolvedValue(
        overrides.driverLocation !== undefined
          ? overrides.driverLocation
          : {
              lat: { toNumber: () => 35.15 },
              lng: { toNumber: () => -90.05 },
              city: "Memphis",
            },
      ),
    },
    fakeEldRuntimeState: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          overrides.eldState !== undefined ? overrides.eldState : null,
        ),
    },
    eldSnapshot: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          overrides.eldSnapshot !== undefined ? overrides.eldSnapshot : null,
        ),
    },
  } as unknown as PrismaService;
}

describe("DriverAvailabilityProjectionService", () => {
  const now = new Date();

  it("no active trip → CURRENT location, availableAt ≈ now", async () => {
    const prisma = makePrisma({
      trip: null,
      eldState: {
        driveMinutesRemaining: 600,
        shiftMinutesRemaining: 800,
        breakMinutesRemaining: 400,
        remainingMiles: { toNumber: () => 0 },
        currentLat: { toNumber: () => 35.15 },
        currentLng: { toNumber: () => -90.05 },
        targetLat: null,
        targetLng: null,
        etaAt: null,
        phase: "IDLE",
        currentCity: "Memphis",
        targetLabel: null,
      },
    });

    const svc = new DriverAvailabilityProjectionService(prisma);
    const result = await svc.project("drv-1", "comp-1");

    expect(result).not.toBeNull();
    expect(result!.effectiveLocationType).toBe("CURRENT");
    expect(result!.availableAt.getTime()).toBeGreaterThanOrEqual(
      now.getTime() - 100,
    );
    expect(result!.projectedDriveRemainingMinutes).toBe(600);
  });

  it("active trip with etaAt <= now+6h → PROJECTED, availableAt = etaAt", async () => {
    const etaAt = new Date(now.getTime() + 3 * 60 * 60 * 1000); // 3h from now
    const prisma = makePrisma({
      trip: { truckId: "truck-1", truck: { equipmentType: "Dry Van" } },
      eldState: {
        driveMinutesRemaining: 500,
        shiftMinutesRemaining: 700,
        breakMinutesRemaining: 400,
        remainingMiles: { toNumber: () => 150 },
        currentLat: { toNumber: () => 35.15 },
        currentLng: { toNumber: () => -90.05 },
        targetLat: { toNumber: () => 36.16 },
        targetLng: { toNumber: () => -86.78 },
        etaAt,
        phase: "TO_DELIVERY",
        currentCity: "Memphis",
        targetLabel: "Nashville, TN",
      },
    });

    const svc = new DriverAvailabilityProjectionService(prisma);
    const result = await svc.project("drv-1", "comp-1");

    expect(result!.effectiveLocationType).toBe("PROJECTED");
    expect(result!.availableAt.getTime()).toBe(etaAt.getTime());
    expect(result!.effectiveLat).toBeCloseTo(36.16);
  });

  it("active trip with etaAt > now+6h → CURRENT location", async () => {
    const etaAt = new Date(now.getTime() + 8 * 60 * 60 * 1000); // 8h from now
    const prisma = makePrisma({
      trip: { truckId: "truck-1", truck: { equipmentType: "Dry Van" } },
      driverLocation: {
        lat: { toNumber: () => 35.15 },
        lng: { toNumber: () => -90.05 },
        city: "Memphis",
      },
      eldState: {
        driveMinutesRemaining: 500,
        shiftMinutesRemaining: 700,
        breakMinutesRemaining: 400,
        remainingMiles: { toNumber: () => 400 },
        currentLat: { toNumber: () => 35.15 },
        currentLng: { toNumber: () => -90.05 },
        targetLat: { toNumber: () => 39.96 },
        targetLng: { toNumber: () => -82.99 },
        etaAt,
        phase: "TO_DELIVERY",
        currentCity: "Memphis",
        targetLabel: "Columbus, OH",
      },
    });

    const svc = new DriverAvailabilityProjectionService(prisma);
    const result = await svc.project("drv-1", "comp-1");

    expect(result!.effectiveLocationType).toBe("CURRENT");
    expect(result!.effectiveLat).toBeCloseTo(35.15);
  });

  it("breakRequired = true → availableAt += 30 min", async () => {
    const prisma = makePrisma({
      trip: null,
      eldState: {
        driveMinutesRemaining: 60,
        shiftMinutesRemaining: 120,
        breakMinutesRemaining: 25,
        remainingMiles: { toNumber: () => 0 },
        currentLat: { toNumber: () => 35.15 },
        currentLng: { toNumber: () => -90.05 },
        targetLat: null,
        targetLng: null,
        etaAt: null,
        phase: "IDLE",
        currentCity: "Memphis",
        targetLabel: null,
      },
      eldSnapshot: {
        alertCodes: ["BREAK_NEEDED"],
      },
    });

    const svc = new DriverAvailabilityProjectionService(prisma);
    const before = Date.now();
    const result = await svc.project("drv-1", "comp-1");

    expect(result!.breakRequired).toBe(true);
    expect(result!.availableAt.getTime()).toBeGreaterThanOrEqual(
      before + 30 * 60 * 1000 - 100,
    );
  });

  it("projectedDriveRemainingMinutes is clamped to 0 when trip consumes all HOS", async () => {
    const etaAt = new Date(now.getTime() + 1 * 60 * 60 * 1000); // 1h
    const prisma = makePrisma({
      trip: { truckId: "truck-1", truck: { equipmentType: "Dry Van" } },
      eldState: {
        driveMinutesRemaining: 30, // less than trip remaining
        shiftMinutesRemaining: 60,
        breakMinutesRemaining: 480,
        remainingMiles: { toNumber: () => 100 }, // 120 min at 50mph → more than 30 drive min
        currentLat: { toNumber: () => 35.15 },
        currentLng: { toNumber: () => -90.05 },
        targetLat: { toNumber: () => 36.16 },
        targetLng: { toNumber: () => -86.78 },
        etaAt,
        phase: "TO_DELIVERY",
        currentCity: "Memphis",
        targetLabel: "Nashville, TN",
      },
    });

    const svc = new DriverAvailabilityProjectionService(prisma);
    const result = await svc.project("drv-1", "comp-1");

    expect(result!.projectedDriveRemainingMinutes).toBe(0);
  });
});
