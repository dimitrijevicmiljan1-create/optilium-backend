import { Injectable } from "@nestjs/common";
import {
  EQUIPMENT_BY_TYPE,
  EquipmentType,
} from "../../fake-loadboard/catalog/equipment.catalog";
import {
  DriverProjection,
  LoadCandidate,
  ScoreBreakdown,
} from "../types/recommendation-breakdown.type";
import { FeasibilityResult } from "../types/feasibility-result.type";
import {
  normalizeDeadhead,
  normalizeFeasibilitySlack,
  normalizeRatePerMile,
  normalizePickupTiming,
  normalizeUrgency,
  normalizeBrokerQuality,
} from "./score-normalizer.util";

@Injectable()
export class RecommendationScoringService {
  score(
    load: LoadCandidate,
    feasibility: FeasibilityResult,
    projection: DriverProjection,
    mode: "SMART" | "HOT",
  ): ScoreBreakdown {
    const now = new Date();

    // --- Sub-scores ---

    // Feasibility slack
    const feasibilitySlack = normalizeFeasibilitySlack(
      feasibility.pickupSlackMinutes,
    );

    // Deadhead proximity
    const deadheadProximity = normalizeDeadhead(feasibility.deadheadMiles);

    // Rate quality
    const equipProfile =
      load.equipmentType && load.equipmentType in EQUIPMENT_BY_TYPE
        ? EQUIPMENT_BY_TYPE[load.equipmentType as EquipmentType]
        : null;
    const rateQuality = load.ratePerMileUsd
      ? normalizeRatePerMile(
          load.ratePerMileUsd,
          equipProfile?.ratePerMileMin ?? 1.5,
          equipProfile?.ratePerMileMax ?? 5.5,
        )
      : 50;

    // Pickup timing fit (SMART)
    const minutesFromNow = load.pickupWindowStart
      ? (load.pickupWindowStart.getTime() - projection.availableAt.getTime()) /
        60000
      : 180;
    const pickupTimingFit = normalizePickupTiming(minutesFromNow);

    // Urgency (HOT): time until pickup window end
    const minutesToWindowEnd = load.pickupWindowEnd
      ? (load.pickupWindowEnd.getTime() - now.getTime()) / 60000
      : 120;
    const urgency = normalizeUrgency(minutesToWindowEnd);

    // Broker quality
    const brokerQuality = normalizeBrokerQuality(
      load.broker?.rating ?? null,
      load.broker?.avgResponseMinutes ?? null,
    );

    let total: number;
    if (mode === "SMART") {
      total =
        feasibilitySlack * 0.3 +
        deadheadProximity * 0.25 +
        rateQuality * 0.2 +
        pickupTimingFit * 0.15 +
        brokerQuality * 0.1;
    } else {
      // HOT
      total =
        urgency * 0.3 +
        feasibilitySlack * 0.25 +
        rateQuality * 0.2 +
        deadheadProximity * 0.15 +
        brokerQuality * 0.1;
    }

    return {
      feasibilitySlack: Math.round(feasibilitySlack * 100) / 100,
      deadheadProximity: Math.round(deadheadProximity * 100) / 100,
      rateQuality: Math.round(rateQuality * 100) / 100,
      pickupTimingFit: Math.round(pickupTimingFit * 100) / 100,
      urgency: Math.round(urgency * 100) / 100,
      brokerQuality: Math.round(brokerQuality * 100) / 100,
      total: Math.min(100, Math.max(0, Math.round(total * 100) / 100)),
    };
  }
}
