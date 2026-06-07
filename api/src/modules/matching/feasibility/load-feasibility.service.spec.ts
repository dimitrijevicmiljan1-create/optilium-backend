import { ConfigService } from "@nestjs/config";
import { LoadFeasibilityService } from "./load-feasibility.service";
import {
  DriverProjection,
  LoadCandidate,
} from "../types/recommendation-breakdown.type";

function makeConfig(overrides: Record<string, string> = {}) {
  return {
    get: (key: string) =>
      ({
        MATCHING_ROAD_FACTOR: "1.18",
        MATCHING_AVG_SPEED_MPH: "50",
        MATCHING_OPERATIONAL_BUFFER_MINUTES: "20",
        ...overrides,
      })[key] ?? undefined,
  } as unknown as ConfigService;
}

const now = new Date();

function baseProjection(
  overrides: Partial<DriverProjection> = {},
): DriverProjection {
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
    ...overrides,
  };
}

function baseLoad(overrides: Partial<LoadCandidate> = {}): LoadCandidate {
  return {
    id: "load-1",
    companyId: "comp-1",
    equipmentType: "Dry Van",
    originLat: 35.15, // same city, ~0 miles
    originLng: -90.05,
    destinationLat: 36.16,
    destinationLng: -86.78,
    origin: "Memphis, TN",
    destination: "Nashville, TN",
    distanceMiles: 210,
    rateUsd: 800,
    ratePerMileUsd: 3.8,
    pickupWindowStart: new Date(now.getTime() + 2 * 60 * 60 * 1000), // 2h from now
    pickupWindowEnd: new Date(now.getTime() + 6 * 60 * 60 * 1000), // 6h from now
    expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
    marketStatus: "OPEN",
    brokerId: "broker-1",
    broker: { rating: 4.5, avgResponseMinutes: 3 },
    ...overrides,
  };
}

describe("LoadFeasibilityService", () => {
  let svc: LoadFeasibilityService;

  beforeEach(() => {
    svc = new LoadFeasibilityService(makeConfig());
  });

  it("PASS — all conditions met", () => {
    const result = svc.evaluate(baseLoad(), baseProjection());
    expect(result.status).toBe("PASS");
    expect(result.reason).toBe("PASS");
    expect(result.deadheadMiles).toBeGreaterThanOrEqual(0);
    expect(result.deadheadMinutes).toBeGreaterThanOrEqual(0);
    expect(result.linehaulMinutes).toBeGreaterThan(0);
  });

  it("EQUIPMENT_MISMATCH — truck Dry Van, load Reefer", () => {
    const result = svc.evaluate(
      baseLoad({ equipmentType: "Reefer" }),
      baseProjection({ equipmentType: "Dry Van" }),
    );
    expect(result.status).toBe("REJECT");
    expect(result.reason).toBe("EQUIPMENT_MISMATCH");
  });

  it("EXPIRED — expiresAt in the past", () => {
    const result = svc.evaluate(
      baseLoad({
        expiresAt: new Date(now.getTime() - 1000),
      }),
      baseProjection(),
    );
    expect(result.status).toBe("REJECT");
    expect(result.reason).toBe("EXPIRED");
  });

  it("PICKUP_WINDOW_MISSED — pickup window ends before driver arrives", () => {
    // Load is 200 miles away → ~283 min deadhead + 20 buffer = ~303 min → can't make it in 30 min window
    const result = svc.evaluate(
      baseLoad({
        originLat: 38.63, // St. Louis ~280 mi from Memphis
        originLng: -90.2,
        pickupWindowEnd: new Date(now.getTime() + 30 * 60 * 1000), // only 30 min from now
      }),
      baseProjection(),
    );
    expect(result.status).toBe("REJECT");
    expect(result.reason).toBe("PICKUP_WINDOW_MISSED");
  });

  it("NO_HOS_CAPACITY — drive minutes insufficient", () => {
    const result = svc.evaluate(
      baseLoad({
        originLat: 38.63, // ~280 mi deadhead
        originLng: -90.2,
        distanceMiles: 500, // long linehaul
        pickupWindowEnd: new Date(now.getTime() + 10 * 60 * 60 * 1000),
      }),
      baseProjection({
        projectedDriveRemainingMinutes: 10, // almost no drive time
        projectedShiftRemainingMinutes: 840,
      }),
    );
    expect(result.status).toBe("REJECT");
    expect(result.reason).toBe("NO_HOS_CAPACITY");
  });

  it("NO_HOS_CAPACITY — shift minutes insufficient", () => {
    const result = svc.evaluate(
      baseLoad({
        originLat: 38.63,
        originLng: -90.2,
        distanceMiles: 500,
        pickupWindowEnd: new Date(now.getTime() + 10 * 60 * 60 * 1000),
      }),
      baseProjection({
        projectedDriveRemainingMinutes: 660, // drive ok
        projectedShiftRemainingMinutes: 10, // shift too low
      }),
    );
    expect(result.status).toBe("REJECT");
    expect(result.reason).toBe("NO_HOS_CAPACITY");
  });

  it("MISSING_REQUIRED_FIELDS — no originLat", () => {
    const result = svc.evaluate(
      baseLoad({ originLat: undefined as unknown as number }),
      baseProjection(),
    );
    expect(result.status).toBe("REJECT");
    expect(result.reason).toBe("MISSING_REQUIRED_FIELDS");
  });

  it("deadheadMiles uses haversine correctly", () => {
    // 0 distance from driver to load origin
    const result = svc.evaluate(baseLoad(), baseProjection());
    expect(result.deadheadMiles).toBeLessThan(1); // same point
    expect(result.deadheadMinutes).toBe(0); // ceil(0) = 0
  });
});
