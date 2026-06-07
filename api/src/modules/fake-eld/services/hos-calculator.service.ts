import { Injectable } from "@nestjs/common";
import { EldDutyStatus, TelemetryAlertCode } from "@prisma/client";

export interface HosState {
  driveMinutesRemaining: number;
  shiftMinutesRemaining: number;
  breakMinutesRemaining: number;
  breakAccumulatorMinutes: number;
  offDutyAccumulatorMinutes: number;
}

export interface HosResult extends HosState {
  alertCodes: TelemetryAlertCode[];
}

@Injectable()
export class HosCalculatorService {
  /**
   * Apply simplified MVP HOS rules (PDF §7.5–7.6) for deltaSeconds of elapsed time.
   */
  applyDelta(
    duty: EldDutyStatus,
    deltaSeconds: number,
    prev: HosState,
  ): HosResult {
    const dSec = Math.max(0, deltaSeconds);
    const dMin = dSec / 60;

    let drive = prev.driveMinutesRemaining;
    let shift = prev.shiftMinutesRemaining;
    let brk = prev.breakMinutesRemaining;
    let breakAcc = prev.breakAccumulatorMinutes;
    let offAcc = prev.offDutyAccumulatorMinutes;

    if (duty === EldDutyStatus.DRIVING) {
      drive -= dMin;
      shift -= dMin;
      brk -= dMin;
      breakAcc = 0;
      offAcc = 0;
    } else if (duty === EldDutyStatus.ON_DUTY) {
      shift -= dMin;
      breakAcc = 0;
      offAcc = 0;
    } else if (duty === EldDutyStatus.BREAK) {
      breakAcc += dMin;
      if (breakAcc >= 30) {
        brk = 480;
        breakAcc = 0;
      }
      offAcc = 0;
    } else if (
      duty === EldDutyStatus.OFF_DUTY ||
      duty === EldDutyStatus.SLEEPER
    ) {
      offAcc += dMin;
      breakAcc = 0;
      if (offAcc >= 600) {
        drive = 660;
        shift = 840;
        brk = 480;
        offAcc = 0;
      }
    }

    drive = Math.max(0, drive);
    shift = Math.max(0, shift);
    brk = Math.max(0, brk);

    const alertCodes: TelemetryAlertCode[] = [];
    if (drive <= 60) alertCodes.push(TelemetryAlertCode.DRIVING_LIMIT);
    if (shift <= 60) alertCodes.push(TelemetryAlertCode.SHIFT_LIMIT);
    if (brk <= 30) alertCodes.push(TelemetryAlertCode.BREAK_NEEDED);

    return {
      driveMinutesRemaining: drive,
      shiftMinutesRemaining: shift,
      breakMinutesRemaining: brk,
      breakAccumulatorMinutes: breakAcc,
      offDutyAccumulatorMinutes: offAcc,
      alertCodes,
    };
  }
}
