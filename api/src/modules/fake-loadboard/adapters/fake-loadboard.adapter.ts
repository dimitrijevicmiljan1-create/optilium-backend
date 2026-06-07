import { Injectable } from "@nestjs/common";
import { IngestionEventDto } from "../../ingestion/dto/ingestion-event.dto";
import type { CanonicalProviderAdapter } from "../../ingestion/adapters/canonical-provider-adapter.interface";
import { LoadFingerprintService } from "../services/load-fingerprint.service";

export interface RawLoadboardListing {
  companySlug: string;
  sourceListingId: string;
  brokerExternalId: string;
  brokerId: string;
  brokerName: string;
  brokerEmail: string;
  brokerPhone: string;
  origin: string;
  originLat: number;
  originLng: number;
  destination: string;
  destinationLat: number;
  destinationLng: number;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  deliveryAt: string | null;
  equipmentType: string;
  weightLb: number;
  distanceMiles: number;
  rateUsd: number;
  ratePerMileUsd: number;
  expiresAt: string;
  marketStatus: string;
  fingerprint: string;
}

@Injectable()
export class FakeLoadboardModuleAdapter implements CanonicalProviderAdapter {
  readonly sourceSystem = "fake-loadboard";

  constructor(private readonly fingerprintService: LoadFingerprintService) {}

  toCanonicalEvent(raw: unknown): IngestionEventDto {
    const listing = raw as RawLoadboardListing;
    const dedupKey =
      listing.fingerprint ||
      this.fingerprintService.compute({
        origin: listing.origin,
        destination: listing.destination,
        pickupWindowStart: new Date(listing.pickupWindowStart),
        equipmentType: listing.equipmentType,
        weightLb: listing.weightLb,
        brokerKey: listing.brokerExternalId,
      });

    const dto = new IngestionEventDto();
    dto.companySlug = listing.companySlug;
    dto.sourceSystem = "fake-loadboard";
    dto.sourceEventId = `flb_ext_${listing.sourceListingId}_${Date.now()}`;
    dto.eventType = "UPSERT";
    dto.entityType = "LOAD";
    dto.occurredAt = new Date().toISOString();
    dto.dedupKey = dedupKey;
    dto.payload = { ...listing };
    return dto;
  }
}
