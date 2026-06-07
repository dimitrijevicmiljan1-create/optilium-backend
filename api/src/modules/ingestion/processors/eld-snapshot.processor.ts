import { BadRequestException, Injectable } from "@nestjs/common";
import {
  EldDutyStatus,
  FakeEldRuntimePhase,
  Prisma,
  TelemetryAlertCode,
} from "@prisma/client";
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

function parseAlertCodes(v: unknown): TelemetryAlertCode[] {
  if (!Array.isArray(v)) return [];
  const allowed = new Set(Object.values(TelemetryAlertCode));
  const out: TelemetryAlertCode[] = [];
  for (const x of v) {
    if (typeof x === "string" && allowed.has(x as TelemetryAlertCode)) {
      out.push(x as TelemetryAlertCode);
    }
  }
  return out;
}

@Injectable()
export class EldSnapshotProcessor {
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
    const dutyStatus = parseDuty(p.dutyStatus);
    const driveMin =
      typeof p.driveMinutesRemaining === "number"
        ? p.driveMinutesRemaining
        : null;
    const shiftMin =
      typeof p.shiftMinutesRemaining === "number"
        ? p.shiftMinutesRemaining
        : null;
    const breakMin =
      typeof p.breakMinutesRemaining === "number"
        ? p.breakMinutesRemaining
        : null;
    const runtimePhase = parsePhase(p.runtimePhase);
    const alertCodes = parseAlertCodes(p.alertCodes);

    if (!driverExternalId) {
      throw new BadRequestException(
        "ELD_SNAPSHOT requires payload.driverExternalId",
      );
    }
    if (!dutyStatus) {
      throw new BadRequestException("ELD_SNAPSHOT requires dutyStatus");
    }
    if (driveMin === null || shiftMin === null || breakMin === null) {
      throw new BadRequestException(
        "ELD_SNAPSHOT requires drive/shift/break minutes remaining",
      );
    }

    const occurredAtRaw = dto.occurredAt;
    if (!occurredAtRaw) {
      throw new BadRequestException("ELD_SNAPSHOT requires occurredAt");
    }
    const occurredAt = new Date(occurredAtRaw);
    if (!Number.isFinite(occurredAt.getTime())) {
      throw new BadRequestException("Invalid occurredAt");
    }

    const sourceEventId = dto.sourceEventId ?? null;
    if (sourceEventId) {
      const existing = await tx.eldSnapshot.findFirst({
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

    await tx.eldSnapshot.updateMany({
      where: { companyId, driverId: driver.id, isCurrent: true },
      data: { isCurrent: false },
    });

    await tx.eldSnapshot.create({
      data: {
        companyId,
        driverId: driver.id,
        tripId,
        sourceSystem: dto.sourceSystem,
        sourceEventId,
        dutyStatus,
        driveMinutesRemaining: Math.max(0, Math.min(660, Math.floor(driveMin))),
        shiftMinutesRemaining: Math.max(0, Math.min(840, Math.floor(shiftMin))),
        breakMinutesRemaining: Math.max(0, Math.min(480, Math.floor(breakMin))),
        alertCodes,
        isCurrent: true,
        occurredAt,
      },
    });

    await tx.driver.update({
      where: { id: driver.id },
      data: {
        currentDutyStatus: dutyStatus,
        lastTelemetryAt: occurredAt,
      },
    });

    if (tripId && runtimePhase) {
      await tx.trip.update({
        where: { id: tripId },
        data: { currentPhase: runtimePhase },
      });
    }
  }
}
