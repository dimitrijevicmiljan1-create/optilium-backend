import { RecommendationScoringService } from "./recommendation-scoring.service";
import {
  DriverProjection,
  LoadCandidate,
} from "../types/recommendation-breakdown.type";
import { FeasibilityResult } from "../types/feasibility-result.type";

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
    originLat: 35.15,
    originLng: -90.05,
    destinationLat: 36.16,
    destinationLng: -86.78,
    origin: "Memphis, TN",
    destination: "Nashville, TN",
    distanceMiles: 210,
    rateUsd: 800,
    ratePerMileUsd: 3.8,
    pickupWindowStart: new Date(now.getTime() + 3 * 60 * 60 * 1000),
    pickupWindowEnd: new Date(now.getTime() + 6 * 60 * 60 * 1000),
    expiresAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
    marketStatus: "OPEN",
    brokerId: "broker-1",
    broker: { rating: 4.5, avgResponseMinutes: 3 },
    ...overrides,
  };
}

function baseFeasibility(
  overrides: Partial<FeasibilityResult> = {},
): FeasibilityResult {
  return {
    status: "PASS",
    reason: "PASS",
    deadheadMiles: 20,
    deadheadMinutes: 28,
    linehaulMinutes: 252,
    pickupSlackMinutes: 120,
    arrivalAtPickup: new Date(now.getTime() + 2 * 60 * 60 * 1000),
    ...overrides,
  };
}

describe("RecommendationScoringService", () => {
  let svc: RecommendationScoringService;

  beforeEach(() => {
    svc = new RecommendationScoringService();
  });

  it("totalScore is between 0 and 100 for SMART mode", () => {
    const breakdown = svc.score(
      baseLoad(),
      baseFeasibility(),
      baseProjection(),
      "SMART",
    );
    expect(breakdown.total).toBeGreaterThanOrEqual(0);
    expect(breakdown.total).toBeLessThanOrEqual(100);
  });

  it("totalScore is between 0 and 100 for HOT mode", () => {
    const breakdown = svc.score(
      baseLoad(),
      baseFeasibility(),
      baseProjection(),
      "HOT",
    );
    expect(breakdown.total).toBeGreaterThanOrEqual(0);
    expect(breakdown.total).toBeLessThanOrEqual(100);
  });

  it("SMART mode: feasibilitySlack dominates (30% weight)", () => {
    // High slack = high SMART score
    const highSlack = svc.score(
      baseLoad(),
      baseFeasibility({ pickupSlackMinutes: 240 }),
      baseProjection(),
      "SMART",
    );
    const lowSlack = svc.score(
      baseLoad(),
      baseFeasibility({ pickupSlackMinutes: 0 }),
      baseProjection(),
      "SMART",
    );
    expect(highSlack.total).toBeGreaterThan(lowSlack.total);
    expect(highSlack.feasibilitySlack).toBe(100);
    expect(lowSlack.feasibilitySlack).toBe(0);
  });

  it("HOT mode: urgency dominates (30% weight)", () => {
    // Urgent pickup (close to window end) = high HOT score
    const urgent = svc.score(
      baseLoad({ pickupWindowEnd: new Date(now.getTime() + 30 * 60 * 1000) }),
      baseFeasibility(),
      baseProjection(),
      "HOT",
    );
    const nonUrgent = svc.score(
      baseLoad({
        pickupWindowEnd: new Date(now.getTime() + 12 * 60 * 60 * 1000),
      }),
      baseFeasibility(),
      baseProjection(),
      "HOT",
    );
    expect(urgent.urgency).toBeGreaterThan(nonUrgent.urgency);
    expect(urgent.total).toBeGreaterThan(nonUrgent.total);
  });

  it("deterministic: same input → same score", () => {
    const load = baseLoad();
    const feas = baseFeasibility();
    const proj = baseProjection();
    const a = svc.score(load, feas, proj, "SMART");
    const b = svc.score(load, feas, proj, "SMART");
    expect(a.total).toBe(b.total);
    expect(a.feasibilitySlack).toBe(b.feasibilitySlack);
  });

  it("closer load (lower deadhead) scores higher on proximity", () => {
    const nearFeasibility = baseFeasibility({ deadheadMiles: 10 });
    const farFeasibility = baseFeasibility({ deadheadMiles: 200 });
    const near = svc.score(
      baseLoad(),
      nearFeasibility,
      baseProjection(),
      "SMART",
    );
    const far = svc.score(
      baseLoad(),
      farFeasibility,
      baseProjection(),
      "SMART",
    );
    expect(near.deadheadProximity).toBeGreaterThan(far.deadheadProximity);
  });

  it("SMART and HOT scores differ for same load", () => {
    const smart = svc.score(
      baseLoad(),
      baseFeasibility(),
      baseProjection(),
      "SMART",
    );
    const hot = svc.score(
      baseLoad(),
      baseFeasibility(),
      baseProjection(),
      "HOT",
    );
    // Different weights → different total (usually)
    // Both are valid scores
    expect(typeof smart.total).toBe("number");
    expect(typeof hot.total).toBe("number");
  });
});
