import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";
import { DriverProjection } from "../types/recommendation-breakdown.type";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const BREAK_BUFFER_MINUTES = 30;
const AVG_SPEED_MPH = 50;

@Injectable()
export class DriverAvailabilityProjectionService {
  constructor(private readonly prisma: PrismaService) {}

  async project(
    driverId: string,
    companyId: string,
  ): Promise<DriverProjection | null> {
    // 1. Driver basic info
    const driver = await this.prisma.driver.findFirst({
      where: { id: driverId, companyId },
    });
    if (!driver) return null;

    // 2. Active trip → truck → equipmentType
    const activeTrip = await this.prisma.trip.findFirst({
      where: { driverId, companyId, status: "ACTIVE" },
      include: { truck: true },
    });

    // 3. Current driver location
    const currentLoc = await this.prisma.driverLocation.findFirst({
      where: { driverId, companyId, isCurrent: true },
      orderBy: { occurredAt: "desc" },
    });

    // 4. FakeEld runtime state for HOS and position
    const eldState = await this.prisma.fakeEldRuntimeState.findFirst({
      where: { driverId, companyId },
    });

    // 5. Latest ELD snapshot for breakRequired
    const eldSnapshot = await this.prisma.eldSnapshot.findFirst({
      where: { driverId, companyId, isCurrent: true },
      orderBy: { occurredAt: "desc" },
    });

    const now = new Date();

    // Resolve base HOS from eldState or defaults
    const driveMin = eldState?.driveMinutesRemaining ?? 660;
    const shiftMin = eldState?.shiftMinutesRemaining ?? 840;
    const breakMin = eldState?.breakMinutesRemaining ?? 480;

    // breakRequired: BREAK_NEEDED in alertCodes
    const breakRequired =
      (eldSnapshot?.alertCodes ?? []).includes("BREAK_NEEDED") || false;

    // Determine effective location and availableAt
    let effectiveLat: number;
    let effectiveLng: number;
    let effectiveCity: string | null = null;
    let effectiveLocationType: "CURRENT" | "PROJECTED" = "CURRENT";
    let availableAt: Date = now;
    let tripRemainingDriveMinutes = 0;

    const hasActiveTrip = !!activeTrip;
    const etaAt = eldState?.etaAt ?? null;

    if (!hasActiveTrip || !eldState) {
      // No active trip: use current location
      effectiveLat = currentLoc
        ? currentLoc.lat.toNumber()
        : (eldState?.currentLat?.toNumber() ?? 0);
      effectiveLng = currentLoc
        ? currentLoc.lng.toNumber()
        : (eldState?.currentLng?.toNumber() ?? 0);
      effectiveCity = currentLoc?.city ?? eldState?.currentCity ?? null;
      effectiveLocationType = "CURRENT";
      availableAt = now;
    } else if (etaAt && etaAt.getTime() - now.getTime() <= SIX_HOURS_MS) {
      // Active trip finishing within 6h → project to delivery location
      effectiveLat =
        eldState.targetLat?.toNumber() ?? eldState.currentLat.toNumber();
      effectiveLng =
        eldState.targetLng?.toNumber() ?? eldState.currentLng.toNumber();
      effectiveCity = eldState.targetLabel ?? eldState.currentCity ?? null;
      effectiveLocationType = "PROJECTED";
      availableAt = etaAt;

      // Remaining drive time for current trip
      const remainingMiles = eldState.remainingMiles.toNumber();
      tripRemainingDriveMinutes = Math.ceil(
        (remainingMiles / AVG_SPEED_MPH) * 60,
      );
    } else {
      // Active trip but ETA > 6h → use current location
      effectiveLat = eldState
        ? eldState.currentLat.toNumber()
        : (currentLoc?.lat.toNumber() ?? 0);
      effectiveLng = eldState
        ? eldState.currentLng.toNumber()
        : (currentLoc?.lng.toNumber() ?? 0);
      effectiveCity = eldState?.currentCity ?? currentLoc?.city ?? null;
      effectiveLocationType = "CURRENT";
      availableAt = now;

      // Still consume remaining drive for current leg (use remainingMiles)
      if (eldState) {
        const remainingMiles = eldState.remainingMiles.toNumber();
        tripRemainingDriveMinutes = Math.ceil(
          (remainingMiles / AVG_SPEED_MPH) * 60,
        );
      }
    }

    // Break buffer
    if (breakRequired) {
      const alreadyInBreak =
        eldState?.phase === "BREAK" && breakMin < BREAK_BUFFER_MINUTES;
      if (!alreadyInBreak) {
        availableAt = new Date(
          availableAt.getTime() + BREAK_BUFFER_MINUTES * 60 * 1000,
        );
      }
    }

    // Projected HOS after finishing current trip
    const projectedDriveRemainingMinutes = Math.max(
      0,
      driveMin - tripRemainingDriveMinutes,
    );
    const projectedShiftRemainingMinutes = Math.max(
      0,
      shiftMin - tripRemainingDriveMinutes,
    );

    return {
      driverId,
      truckId: activeTrip?.truckId ?? null,
      equipmentType: activeTrip?.truck?.equipmentType ?? null,
      effectiveLat,
      effectiveLng,
      effectiveCity,
      effectiveLocationType,
      availableAt,
      projectedDriveRemainingMinutes,
      projectedShiftRemainingMinutes,
      currentDutyStatus: driver.currentDutyStatus ?? null,
      breakRequired,
    };
  }
}
