export type FeasibilityStatus = "PASS" | "REJECT";

export type FeasibilityReasonCode =
  | "PASS"
  | "EQUIPMENT_MISMATCH"
  | "EXPIRED"
  | "PICKUP_WINDOW_MISSED"
  | "NO_CURRENT_LOCATION"
  | "NO_HOS_CAPACITY"
  | "MISSING_REQUIRED_FIELDS";

export interface FeasibilityResult {
  status: FeasibilityStatus;
  reason: FeasibilityReasonCode;
  deadheadMiles: number;
  deadheadMinutes: number;
  linehaulMinutes: number;
  pickupSlackMinutes: number;
  arrivalAtPickup: Date;
}
