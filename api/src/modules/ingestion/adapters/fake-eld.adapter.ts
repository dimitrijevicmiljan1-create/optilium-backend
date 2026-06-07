import { Injectable, NotImplementedException } from "@nestjs/common";
import { IngestionEventDto } from "../dto/ingestion-event.dto";
import type { CanonicalProviderAdapter } from "./canonical-provider-adapter.interface";

/**
 * Placeholder for a future fake-ELD → canonical mapper.
 */
@Injectable()
export class FakeEldAdapter implements CanonicalProviderAdapter {
  readonly sourceSystem = "fake-eld";

  toCanonicalEvent(raw: unknown): IngestionEventDto {
    void raw;
    throw new NotImplementedException(
      "FakeEldAdapter: map remote payload in Phase 2+",
    );
  }
}
