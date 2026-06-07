import { EldDutyStatus, FakeEldRuntimePhase } from "@prisma/client";
import type { DemoDriverScenario } from "./scenarios/demo-driver-scenarios";

export function phaseToDuty(phase: FakeEldRuntimePhase): EldDutyStatus {
  switch (phase) {
    case FakeEldRuntimePhase.TO_PICKUP:
    case FakeEldRuntimePhase.TO_DELIVERY:
      return EldDutyStatus.DRIVING;
    case FakeEldRuntimePhase.AT_PICKUP:
    case FakeEldRuntimePhase.AT_DELIVERY:
      return EldDutyStatus.ON_DUTY;
    case FakeEldRuntimePhase.BREAK:
      return EldDutyStatus.BREAK;
    case FakeEldRuntimePhase.OFF_DUTY:
    case FakeEldRuntimePhase.IDLE:
      return EldDutyStatus.OFF_DUTY;
    case FakeEldRuntimePhase.SLEEPER:
      return EldDutyStatus.SLEEPER;
    default:
      return EldDutyStatus.OFF_DUTY;
  }
}

export function scenarioLegPhaseToEnum(
  p: DemoDriverScenario["legs"][0]["phase"],
): FakeEldRuntimePhase {
  return p as FakeEldRuntimePhase;
}
