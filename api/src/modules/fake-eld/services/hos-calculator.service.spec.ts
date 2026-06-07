import { EldDutyStatus, TelemetryAlertCode } from "@prisma/client";
import { HosCalculatorService } from "./hos-calculator.service";

describe("HosCalculatorService", () => {
  const svc = new HosCalculatorService();

  const base = () => ({
    driveMinutesRemaining: 100,
    shiftMinutesRemaining: 100,
    breakMinutesRemaining: 100,
    breakAccumulatorMinutes: 0,
    offDutyAccumulatorMinutes: 0,
  });

  it("DRIVING decreases all three remaining timers", () => {
    const r = svc.applyDelta(EldDutyStatus.DRIVING, 60, base());
    expect(r.driveMinutesRemaining).toBeCloseTo(99, 5);
    expect(r.shiftMinutesRemaining).toBeCloseTo(99, 5);
    expect(r.breakMinutesRemaining).toBeCloseTo(99, 5);
  });

  it("BREAK resets break minutes after 30 accumulated minutes", () => {
    const r = svc.applyDelta(EldDutyStatus.BREAK, 30 * 60, {
      ...base(),
      breakMinutesRemaining: 10,
      breakAccumulatorMinutes: 0,
    });
    expect(r.breakMinutesRemaining).toBe(480);
    expect(r.breakAccumulatorMinutes).toBe(0);
  });

  it("OFF_DUTY resets cycle after 600 accumulated minutes", () => {
    const r = svc.applyDelta(EldDutyStatus.OFF_DUTY, 600 * 60, {
      ...base(),
      driveMinutesRemaining: 10,
      shiftMinutesRemaining: 10,
      breakMinutesRemaining: 10,
      offDutyAccumulatorMinutes: 0,
    });
    expect(r.driveMinutesRemaining).toBe(660);
    expect(r.shiftMinutesRemaining).toBe(840);
    expect(r.breakMinutesRemaining).toBe(480);
    expect(r.offDutyAccumulatorMinutes).toBe(0);
  });

  it("emits alert codes near limits", () => {
    const r = svc.applyDelta(EldDutyStatus.DRIVING, 0, {
      ...base(),
      driveMinutesRemaining: 60,
      shiftMinutesRemaining: 60,
      breakMinutesRemaining: 30,
    });
    expect(r.alertCodes).toContain(TelemetryAlertCode.DRIVING_LIMIT);
    expect(r.alertCodes).toContain(TelemetryAlertCode.SHIFT_LIMIT);
    expect(r.alertCodes).toContain(TelemetryAlertCode.BREAK_NEEDED);
  });
});
