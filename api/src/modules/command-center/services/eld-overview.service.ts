import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TelemetryAlertCode } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";

export interface EldOverviewResponse {
  driverStatus: {
    driveCount: number;
    onDutyCount: number;
    offDutyCount: number;
    sleeperCount: number;
    breakCount: number;
  };
  timeAlerts: {
    drivingLimitCount: number;
    shiftLimitCount: number;
    breakNeedCount: number;
  };
  summary: {
    totalDrivers: number;
    activeDrivers: number;
    lastComputedAt: Date;
  };
}

@Injectable()
export class EldOverviewService {
  private readonly driveLimitMin: number;
  private readonly shiftLimitMin: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.driveLimitMin = Number(
      this.config.get("ELD_ALERT_DRIVE_LIMIT_THRESHOLD_MIN") ?? "60",
    );
    this.shiftLimitMin = Number(
      this.config.get("ELD_ALERT_SHIFT_LIMIT_THRESHOLD_MIN") ?? "60",
    );
  }

  async getOverview(companyId: string): Promise<EldOverviewResponse> {
    const drivers = await this.prisma.driver.findMany({
      where: { companyId },
      select: {
        currentDutyStatus: true,
        eldSnapshots: {
          where: { isCurrent: true },
          take: 1,
          select: {
            dutyStatus: true,
            driveMinutesRemaining: true,
            shiftMinutesRemaining: true,
            alertCodes: true,
          },
        },
      },
    });

    const driverStatus = {
      driveCount: 0,
      onDutyCount: 0,
      offDutyCount: 0,
      sleeperCount: 0,
      breakCount: 0,
    };
    let drivingLimitCount = 0;
    let shiftLimitCount = 0;
    let breakNeedCount = 0;
    let activeDrivers = 0;

    for (const d of drivers) {
      const snap = d.eldSnapshots[0];
      const status = snap?.dutyStatus ?? d.currentDutyStatus;

      switch (status) {
        case "DRIVING":
          driverStatus.driveCount++;
          activeDrivers++;
          break;
        case "ON_DUTY":
          driverStatus.onDutyCount++;
          activeDrivers++;
          break;
        case "OFF_DUTY":
          driverStatus.offDutyCount++;
          break;
        case "SLEEPER":
          driverStatus.sleeperCount++;
          break;
        case "BREAK":
          driverStatus.breakCount++;
          break;
      }

      if (snap) {
        if (snap.driveMinutesRemaining < this.driveLimitMin) {
          drivingLimitCount++;
        }
        if (snap.shiftMinutesRemaining < this.shiftLimitMin) {
          shiftLimitCount++;
        }
        if (
          (snap.alertCodes as TelemetryAlertCode[]).includes(
            TelemetryAlertCode.BREAK_NEEDED,
          )
        ) {
          breakNeedCount++;
        }
      }
    }

    return {
      driverStatus,
      timeAlerts: { drivingLimitCount, shiftLimitCount, breakNeedCount },
      summary: {
        totalDrivers: drivers.length,
        activeDrivers,
        lastComputedAt: new Date(),
      },
    };
  }
}
