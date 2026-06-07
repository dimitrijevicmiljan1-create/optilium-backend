import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { haversineMiles } from "../../fake-eld/services/telemetry-math";
import {
  DriverProjection,
  LoadCandidate,
} from "../types/recommendation-breakdown.type";
import { FeasibilityResult } from "../types/feasibility-result.type";

const DEFAULT_ROAD_FACTOR = 1.18;
const DEFAULT_AVG_SPEED_MPH = 50;
const DEFAULT_BUFFER_MINUTES = 20;

@Injectable()
export class LoadFeasibilityService {
  private readonly roadFactor: number;
  private readonly avgSpeedMph: number;
  private readonly bufferMinutes: number;

  constructor(private readonly config: ConfigService) {
    this.roadFactor =
      Number(this.config.get<string>("MATCHING_ROAD_FACTOR")) ||
      DEFAULT_ROAD_FACTOR;
    this.avgSpeedMph =
      Number(this.config.get<string>("MATCHING_AVG_SPEED_MPH")) ||
      DEFAULT_AVG_SPEED_MPH;
    this.bufferMinutes =
      Number(this.config.get<string>("MATCHING_OPERATIONAL_BUFFER_MINUTES")) ||
      DEFAULT_BUFFER_MINUTES;
  }

  evaluate(
    load: LoadCandidate,
    projection: DriverProjection,
  ): FeasibilityResult {
    const now = new Date();

    // 1. Missing required fields
    if (!load.originLat || !load.pickupWindowStart || !load.pickupWindowEnd) {
      return this.reject("MISSING_REQUIRED_FIELDS", 0, 0, 0, 0, now);
    }

    // 2. Expired or not OPEN
    if (
      load.marketStatus !== "OPEN" ||
      !load.expiresAt ||
      load.expiresAt <= now
    ) {
      return this.reject("EXPIRED", 0, 0, 0, 0, now);
    }

    // 3. Equipment mismatch
    if (
      projection.equipmentType &&
      load.equipmentType &&
      projection.equipmentType !== load.equipmentType
    ) {
      return this.reject("EQUIPMENT_MISMATCH", 0, 0, 0, 0, now);
    }

    // 4. No effective location
    if (!projection.effectiveLat || !projection.effectiveLng) {
      return this.reject("NO_CURRENT_LOCATION", 0, 0, 0, 0, now);
    }

    // Travel model
    const airDistanceMiles = haversineMiles(
      projection.effectiveLat,
      projection.effectiveLng,
      load.originLat,
      load.originLng,
    );
    const roadDistanceMiles = airDistanceMiles * this.roadFactor;
    const deadheadMinutes = Math.ceil(
      (roadDistanceMiles / this.avgSpeedMph) * 60,
    );
    const linehaulMinutes = load.distanceMiles
      ? Math.ceil((load.distanceMiles / this.avgSpeedMph) * 60)
      : 0;

    const arrivalAtPickup = new Date(
      projection.availableAt.getTime() +
        (deadheadMinutes + this.bufferMinutes) * 60 * 1000,
    );
    const pickupSlackMinutes = Math.floor(
      (load.pickupWindowEnd.getTime() - arrivalAtPickup.getTime()) / 60000,
    );

    // 5. Pickup window already passed before driver even available
    if (load.pickupWindowEnd < projection.availableAt) {
      return this.reject(
        "PICKUP_WINDOW_MISSED",
        airDistanceMiles,
        deadheadMinutes,
        linehaulMinutes,
        pickupSlackMinutes,
        arrivalAtPickup,
      );
    }

    // 6. Driver can't arrive before window closes
    if (arrivalAtPickup > load.pickupWindowEnd) {
      return this.reject(
        "PICKUP_WINDOW_MISSED",
        airDistanceMiles,
        deadheadMinutes,
        linehaulMinutes,
        pickupSlackMinutes,
        arrivalAtPickup,
      );
    }

    // 7. HOS drive check
    if (
      projection.projectedDriveRemainingMinutes <
      deadheadMinutes + linehaulMinutes
    ) {
      return this.reject(
        "NO_HOS_CAPACITY",
        airDistanceMiles,
        deadheadMinutes,
        linehaulMinutes,
        pickupSlackMinutes,
        arrivalAtPickup,
      );
    }

    // 8. HOS shift check
    if (
      projection.projectedShiftRemainingMinutes <
      deadheadMinutes + linehaulMinutes + this.bufferMinutes
    ) {
      return this.reject(
        "NO_HOS_CAPACITY",
        airDistanceMiles,
        deadheadMinutes,
        linehaulMinutes,
        pickupSlackMinutes,
        arrivalAtPickup,
      );
    }

    // All checks passed
    return {
      status: "PASS",
      reason: "PASS",
      deadheadMiles: airDistanceMiles,
      deadheadMinutes,
      linehaulMinutes,
      pickupSlackMinutes,
      arrivalAtPickup,
    };
  }

  private reject(
    reason: FeasibilityResult["reason"],
    deadheadMiles: number,
    deadheadMinutes: number,
    linehaulMinutes: number,
    pickupSlackMinutes: number,
    arrivalAtPickup: Date,
  ): FeasibilityResult {
    return {
      status: "REJECT",
      reason,
      deadheadMiles,
      deadheadMinutes,
      linehaulMinutes,
      pickupSlackMinutes,
      arrivalAtPickup,
    };
  }
}
