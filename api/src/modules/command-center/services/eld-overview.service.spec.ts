import { ConfigService } from "@nestjs/config";
import { TelemetryAlertCode } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { EldOverviewService } from "./eld-overview.service";

type SnapRow = {
  dutyStatus: string;
  driveMinutesRemaining: number;
  shiftMinutesRemaining: number;
  alertCodes: TelemetryAlertCode[];
};

function makeDriver(dutyStatus: string | null, snap?: Partial<SnapRow>) {
  return {
    currentDutyStatus: dutyStatus,
    eldSnapshots: snap
      ? [
          {
            dutyStatus: snap.dutyStatus ?? dutyStatus ?? "OFF_DUTY",
            driveMinutesRemaining: snap.driveMinutesRemaining ?? 600,
            shiftMinutesRemaining: snap.shiftMinutesRemaining ?? 800,
            alertCodes: snap.alertCodes ?? [],
          },
        ]
      : [],
  };
}

function makePrisma(drivers: ReturnType<typeof makeDriver>[]) {
  return {
    driver: {
      findMany: jest.fn().mockResolvedValue(drivers),
    },
  } as unknown as PrismaService;
}

function makeConfig(driveMin = 60, shiftMin = 60): ConfigService {
  return {
    get: (key: string) => {
      if (key === "ELD_ALERT_DRIVE_LIMIT_THRESHOLD_MIN")
        return String(driveMin);
      if (key === "ELD_ALERT_SHIFT_LIMIT_THRESHOLD_MIN")
        return String(shiftMin);
      return undefined;
    },
  } as unknown as ConfigService;
}

describe("EldOverviewService", () => {
  it("counts drivers by dutyStatus from EldSnapshot", async () => {
    const prisma = makePrisma([
      makeDriver("DRIVING", { dutyStatus: "DRIVING" }),
      makeDriver("DRIVING", { dutyStatus: "DRIVING" }),
      makeDriver("ON_DUTY", { dutyStatus: "ON_DUTY" }),
      makeDriver("OFF_DUTY", { dutyStatus: "OFF_DUTY" }),
      makeDriver("SLEEPER", { dutyStatus: "SLEEPER" }),
      makeDriver("BREAK", { dutyStatus: "BREAK" }),
    ]);
    const svc = new EldOverviewService(prisma, makeConfig());

    const result = await svc.getOverview("c1");

    expect(result.driverStatus.driveCount).toBe(2);
    expect(result.driverStatus.onDutyCount).toBe(1);
    expect(result.driverStatus.offDutyCount).toBe(1);
    expect(result.driverStatus.sleeperCount).toBe(1);
    expect(result.driverStatus.breakCount).toBe(1);
  });

  it("falls back to driver.currentDutyStatus when no snapshot exists", async () => {
    const prisma = makePrisma([
      makeDriver("DRIVING"), // no snap
      makeDriver("OFF_DUTY"), // no snap
    ]);
    const svc = new EldOverviewService(prisma, makeConfig());

    const result = await svc.getOverview("c1");

    expect(result.driverStatus.driveCount).toBe(1);
    expect(result.driverStatus.offDutyCount).toBe(1);
  });

  it("counts drivingLimitCount when driveMinutesRemaining < threshold", async () => {
    const prisma = makePrisma([
      makeDriver("DRIVING", { driveMinutesRemaining: 59 }), // below threshold
      makeDriver("DRIVING", { driveMinutesRemaining: 60 }), // exactly at threshold — not counted
      makeDriver("DRIVING", { driveMinutesRemaining: 100 }), // above threshold
    ]);
    const svc = new EldOverviewService(prisma, makeConfig(60));

    const result = await svc.getOverview("c1");

    expect(result.timeAlerts.drivingLimitCount).toBe(1);
  });

  it("counts shiftLimitCount when shiftMinutesRemaining < threshold", async () => {
    const prisma = makePrisma([
      makeDriver("ON_DUTY", { shiftMinutesRemaining: 30 }), // below
      makeDriver("ON_DUTY", { shiftMinutesRemaining: 60 }), // at threshold
      makeDriver("ON_DUTY", { shiftMinutesRemaining: 120 }), // above
    ]);
    const svc = new EldOverviewService(prisma, makeConfig(60, 60));

    const result = await svc.getOverview("c1");

    expect(result.timeAlerts.shiftLimitCount).toBe(1);
  });

  it("counts breakNeedCount from alertCodes", async () => {
    const prisma = makePrisma([
      makeDriver("DRIVING", {
        alertCodes: [TelemetryAlertCode.BREAK_NEEDED],
      }),
      makeDriver("DRIVING", {
        alertCodes: [TelemetryAlertCode.DRIVING_LIMIT],
      }),
      makeDriver("ON_DUTY", { alertCodes: [] }),
    ]);
    const svc = new EldOverviewService(prisma, makeConfig());

    const result = await svc.getOverview("c1");

    expect(result.timeAlerts.breakNeedCount).toBe(1);
  });

  it("activeDrivers counts only DRIVING and ON_DUTY", async () => {
    const prisma = makePrisma([
      makeDriver("DRIVING", { dutyStatus: "DRIVING" }),
      makeDriver("ON_DUTY", { dutyStatus: "ON_DUTY" }),
      makeDriver("OFF_DUTY", { dutyStatus: "OFF_DUTY" }),
      makeDriver("SLEEPER", { dutyStatus: "SLEEPER" }),
    ]);
    const svc = new EldOverviewService(prisma, makeConfig());

    const result = await svc.getOverview("c1");

    expect(result.summary.activeDrivers).toBe(2);
    expect(result.summary.totalDrivers).toBe(4);
  });

  it("returns zero counts for empty fleet", async () => {
    const prisma = makePrisma([]);
    const svc = new EldOverviewService(prisma, makeConfig());

    const result = await svc.getOverview("c1");

    expect(result.summary.totalDrivers).toBe(0);
    expect(result.summary.activeDrivers).toBe(0);
    expect(result.timeAlerts.drivingLimitCount).toBe(0);
    expect(result.timeAlerts.breakNeedCount).toBe(0);
  });

  it("does not count same driver in multiple status buckets", async () => {
    // Driver with DRIVING snap — must appear only in driveCount
    const prisma = makePrisma([
      makeDriver("DRIVING", {
        dutyStatus: "DRIVING",
        driveMinutesRemaining: 30,
      }),
    ]);
    const svc = new EldOverviewService(prisma, makeConfig());

    const result = await svc.getOverview("c1");

    const total =
      result.driverStatus.driveCount +
      result.driverStatus.onDutyCount +
      result.driverStatus.offDutyCount +
      result.driverStatus.sleeperCount +
      result.driverStatus.breakCount;

    expect(total).toBe(1);
    expect(result.summary.totalDrivers).toBe(1);
  });
});
