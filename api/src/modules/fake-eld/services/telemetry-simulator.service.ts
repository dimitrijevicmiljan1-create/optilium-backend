import { Injectable } from "@nestjs/common";
import { FakeEldRuntimePhase } from "@prisma/client";
import type { DemoDriverScenario } from "../scenarios/demo-driver-scenarios";
import { haversineMiles, interpolateLatLng } from "./telemetry-math";

export interface SimInput {
  phase: FakeEldRuntimePhase;
  currentLat: number;
  currentLng: number;
  targetLat: number | null;
  targetLng: number | null;
  speedMph: number;
  remainingMiles: number;
  legStartedAt: Date;
  leg: DemoDriverScenario["legs"][0];
  now: Date;
  deltaSeconds: number;
}

export interface SimResult {
  currentLat: number;
  currentLng: number;
  speedMph: number;
  remainingMiles: number;
  etaAt: Date | null;
  etaMinutes: number | null;
  legCompleted: boolean;
}

function isMobilePhase(phase: FakeEldRuntimePhase): boolean {
  return (
    phase === FakeEldRuntimePhase.TO_PICKUP ||
    phase === FakeEldRuntimePhase.TO_DELIVERY
  );
}

@Injectable()
export class TelemetrySimulatorService {
  step(input: SimInput): SimResult {
    const leg = input.leg;
    const phase = input.phase;

    if (isMobilePhase(phase)) {
      const tLat = input.targetLat ?? leg.endLat;
      const tLng = input.targetLng ?? leg.endLng;
      const speed = leg.avgSpeedMph > 0 ? leg.avgSpeedMph : input.speedMph;
      let rem =
        input.remainingMiles > 0
          ? input.remainingMiles
          : haversineMiles(input.currentLat, input.currentLng, tLat, tLng);
      const distStep = speed * (input.deltaSeconds / 3600);
      let lat = input.currentLat;
      let lng = input.currentLng;
      let legCompleted = false;

      if (rem <= 0.0001 || distStep >= rem) {
        lat = tLat;
        lng = tLng;
        rem = 0;
        legCompleted = true;
      } else {
        const t = distStep / rem;
        const p = interpolateLatLng(lat, lng, tLat, tLng, t);
        lat = p.lat;
        lng = p.lng;
        rem = haversineMiles(lat, lng, tLat, tLng);
      }

      let etaMinutes: number | null = null;
      let etaAt: Date | null = null;
      if (speed > 0 && rem > 0) {
        etaMinutes = Math.ceil((rem / speed) * 60);
        etaAt = new Date(input.now.getTime() + etaMinutes * 60_000);
      }

      return {
        currentLat: lat,
        currentLng: lng,
        speedMph: speed,
        remainingMiles: rem,
        etaAt,
        etaMinutes,
        legCompleted,
      };
    }

    // Stationary leg
    const fixedMin = leg.fixedDurationMinutes ?? 0;
    const elapsedMin =
      (input.now.getTime() - input.legStartedAt.getTime()) / 60_000;
    const legCompleted = fixedMin > 0 && elapsedMin >= fixedMin;

    return {
      currentLat: input.currentLat,
      currentLng: input.currentLng,
      speedMph: 0,
      remainingMiles: input.remainingMiles,
      etaAt: null,
      etaMinutes: null,
      legCompleted,
    };
  }
}
