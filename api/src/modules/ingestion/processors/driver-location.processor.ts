import { BadRequestException, Injectable } from "@nestjs/common";
import { EldDutyStatus, FakeEldRuntimePhase, Prisma } from "@prisma/client";
import { IngestionEventDto } from "../dto/ingestion-event.dto";

function parseDuty(v: unknown): EldDutyStatus | null {
  if (typeof v !== "string") return null;
  return (Object.values(EldDutyStatus) as string[]).includes(v)
    ? (v as EldDutyStatus)
    : null;
}

function parsePhase(v: unknown): FakeEldRuntimePhase | null {
  if (typeof v !== "string") return null;
  return (Object.values(FakeEldRuntimePhase) as string[]).includes(v)
    ? (v as FakeEldRuntimePhase)
    : null;
}

function nextStopFromPhase(phase: FakeEldRuntimePhase | null): {
  type: string | null;
  label: string | null;
} {
  if (
    phase === FakeEldRuntimePhase.TO_PICKUP ||
    phase === FakeEldRuntimePhase.AT_PICKUP
  ) {
    return { type: "pickup", label: "Pickup" };
  }
  if (
    phase === FakeEldRuntimePhase.TO_DELIVERY ||
    phase === FakeEldRuntimePhase.AT_DELIVERY
  ) {
    return { type: "delivery", label: "Delivery" };
  }
  return { type: null, label: null };
}

@Injectable()
export class DriverLocationProcessor {
  async handle(
    tx: Prisma.TransactionClient,
    companyId: string,
    dto: IngestionEventDto,
  ): Promise<void> {
    const p = dto.payload as Record<string, unknown>;
    const driverExternalId =
      typeof p.driverExternalId === "string" ? p.driverExternalId : null;
    const tripExternalRef =
      typeof p.tripExternalRef === "string" ? p.tripExternalRef : null;
    const lat = typeof p.lat === "number" ? p.lat : null;
    const lng = typeof p.lng === "number" ? p.lng : null;
    const city = typeof p.city === "string" ? p.city : null;
    const speedMph = typeof p.speedMph === "number" ? p.speedMph : null;
    const remainingMiles =
      typeof p.remainingMiles === "number" ? p.remainingMiles : null;
    const etaMinutes = typeof p.etaMinutes === "number" ? p.etaMinutes : null;
    const headingDeg = typeof p.headingDeg === "number" ? p.headingDeg : null;
    const stateCode = typeof p.stateCode === "string" ? p.stateCode : null;
    const runtimePhase = parsePhase(p.runtimePhase);
    const dutyFromPayload = parseDuty(p.dutyStatus);

    if (!driverExternalId) {
      throw new BadRequestException(
        "DRIVER_LOCATION requires payload.driverExternalId",
      );
    }
    if (lat === null || lng === null) {
      throw new BadRequestException("DRIVER_LOCATION requires lat and lng");
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new BadRequestException("Invalid lat/lng range");
    }

    const occurredAtRaw = dto.occurredAt;
    if (!occurredAtRaw) {
      throw new BadRequestException("DRIVER_LOCATION requires occurredAt");
    }
    const occurredAt = new Date(occurredAtRaw);
    if (!Number.isFinite(occurredAt.getTime())) {
      throw new BadRequestException("Invalid occurredAt");
    }

    const sourceEventId = dto.sourceEventId ?? null;
    if (sourceEventId) {
      const existing = await tx.driverLocation.findFirst({
        where: { companyId, sourceEventId },
      });
      if (existing) return;
    }

    const driver = await tx.driver.findFirst({
      where: { companyId, externalRef: driverExternalId },
    });
    if (!driver) {
      throw new BadRequestException(
        `Driver not found for externalRef=${driverExternalId}`,
      );
    }

    let tripId: string | null = null;
    if (tripExternalRef) {
      const trip = await tx.trip.findFirst({
        where: { companyId, externalRef: tripExternalRef },
      });
      tripId = trip?.id ?? null;
    }

    await tx.driverLocation.updateMany({
      where: { companyId, driverId: driver.id, isCurrent: true },
      data: { isCurrent: false },
    });

    await tx.driverLocation.create({
      data: {
        companyId,
        driverId: driver.id,
        tripId,
        sourceSystem: dto.sourceSystem,
        sourceEventId,
        lat,
        lng,
        city,
        stateCode,
        speedMph,
        headingDeg,
        remainingMiles,
        etaMinutes,
        isCurrent: true,
        occurredAt,
      },
    });

    const duty = dutyFromPayload ?? driver.currentDutyStatus;
    await tx.driver.update({
      where: { id: driver.id },
      data: {
        lastTelemetryAt: occurredAt,
        ...(duty ? { currentDutyStatus: duty } : {}),
      },
    });

    if (tripId) {
      let etaAt: Date | null = null;
      if (etaMinutes !== null && etaMinutes >= 0) {
        etaAt = new Date(occurredAt.getTime() + etaMinutes * 60_000);
      }
      if (runtimePhase) {
        const { type, label } = nextStopFromPhase(runtimePhase);
        await tx.trip.update({
          where: { id: tripId },
          data: {
            etaAt,
            nextStopType: type,
            nextStopLabel: label,
            currentPhase: runtimePhase,
          },
        });
      } else {
        await tx.trip.update({
          where: { id: tripId },
          data: { etaAt },
        });
      }
    }
  }
}
