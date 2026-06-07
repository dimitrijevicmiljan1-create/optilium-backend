import { Injectable } from "@nestjs/common";
import {
  EldDutyStatus,
  FakeEldRuntimePhase,
  TelemetryAlertCode,
} from "@prisma/client";
import { IngestionService } from "../../ingestion/ingestion.service";

@Injectable()
export class FakeEldIngestionEmitterService {
  constructor(private readonly ingestion: IngestionService) {}

  async emitDriverLocation(input: {
    companySlug: string;
    driverExternalId: string;
    tripExternalRef: string | null;
    occurredAt: Date;
    lat: number;
    lng: number;
    city: string | null;
    stateCode: string | null;
    speedMph: number;
    remainingMiles: number;
    etaMinutes: number | null;
    runtimePhase: FakeEldRuntimePhase;
    dutyStatus: EldDutyStatus;
  }): Promise<void> {
    const occurredIso = input.occurredAt.toISOString();
    const sourceEventId = `eldloc_${input.driverExternalId}_${occurredIso}`;
    const dedupKey = `${input.companySlug}|${input.driverExternalId}|driver_location|${occurredIso}`;
    await this.ingestion.handleEvent({
      companySlug: input.companySlug,
      sourceSystem: "fake-eld",
      sourceEventId,
      eventType: "UPSERT",
      entityType: "DRIVER_LOCATION",
      occurredAt: occurredIso,
      dedupKey,
      payload: {
        driverExternalId: input.driverExternalId,
        tripExternalRef: input.tripExternalRef,
        lat: input.lat,
        lng: input.lng,
        city: input.city,
        stateCode: input.stateCode,
        speedMph: input.speedMph,
        remainingMiles: input.remainingMiles,
        etaMinutes: input.etaMinutes,
        runtimePhase: input.runtimePhase,
        dutyStatus: input.dutyStatus,
      },
    });
  }

  async emitEldSnapshot(input: {
    companySlug: string;
    driverExternalId: string;
    tripExternalRef: string | null;
    occurredAt: Date;
    dutyStatus: EldDutyStatus;
    driveMinutesRemaining: number;
    shiftMinutesRemaining: number;
    breakMinutesRemaining: number;
    alertCodes: TelemetryAlertCode[];
    runtimePhase: FakeEldRuntimePhase;
  }): Promise<void> {
    const occurredIso = input.occurredAt.toISOString();
    const sourceEventId = `eldsnap_${input.driverExternalId}_${occurredIso}`;
    const dedupKey = `${input.companySlug}|${input.driverExternalId}|eld_snapshot|${occurredIso}`;
    await this.ingestion.handleEvent({
      companySlug: input.companySlug,
      sourceSystem: "fake-eld",
      sourceEventId,
      eventType: "UPSERT",
      entityType: "ELD_SNAPSHOT",
      occurredAt: occurredIso,
      dedupKey,
      payload: {
        driverExternalId: input.driverExternalId,
        tripExternalRef: input.tripExternalRef,
        dutyStatus: input.dutyStatus,
        driveMinutesRemaining: input.driveMinutesRemaining,
        shiftMinutesRemaining: input.shiftMinutesRemaining,
        breakMinutesRemaining: input.breakMinutesRemaining,
        alertCodes: input.alertCodes,
        runtimePhase: input.runtimePhase,
      },
    });
  }
}
