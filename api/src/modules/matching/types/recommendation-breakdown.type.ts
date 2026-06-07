export interface ScoreBreakdown {
  /** 0-100: how much slack remains before pickup window closes */
  feasibilitySlack: number;
  /** 0-100: proximity of load origin to effective driver location */
  deadheadProximity: number;
  /** 0-100: rate per mile vs equipment band min/max */
  rateQuality: number;
  /** 0-100 (SMART only): ideal 1-6h from availableAt */
  pickupTimingFit: number;
  /** 0-100 (HOT only): urgency based on time to pickup window end */
  urgency: number;
  /** 0-100: broker rating + response speed */
  brokerQuality: number;
  /** weighted total 0-100 */
  total: number;
}

export interface DriverProjection {
  driverId: string;
  truckId: string | null;
  equipmentType: string | null;
  effectiveLat: number;
  effectiveLng: number;
  effectiveCity: string | null;
  effectiveLocationType: "CURRENT" | "PROJECTED";
  availableAt: Date;
  projectedDriveRemainingMinutes: number;
  projectedShiftRemainingMinutes: number;
  currentDutyStatus: string | null;
  breakRequired: boolean;
}

export interface LoadCandidate {
  id: string;
  companyId: string;
  equipmentType: string | null;
  originLat: number;
  originLng: number;
  destinationLat: number | null;
  destinationLng: number | null;
  origin: string | null;
  destination: string | null;
  distanceMiles: number | null;
  rateUsd: number | null;
  ratePerMileUsd: number | null;
  pickupWindowStart: Date | null;
  pickupWindowEnd: Date | null;
  expiresAt: Date | null;
  marketStatus: string | null;
  brokerId: string | null;
  broker: {
    rating: number | null;
    avgResponseMinutes: number | null;
  } | null;
}

export interface RankedRecommendation {
  load: LoadCandidate;
  feasibility: import("./feasibility-result.type").FeasibilityResult;
  breakdown: ScoreBreakdown;
  totalScore: number;
}

export interface RecomputeStats {
  driverId: string;
  candidatesTotal: number;
  passed: number;
  rejected: number;
  smartInserted: number;
  hotInserted: number;
}
