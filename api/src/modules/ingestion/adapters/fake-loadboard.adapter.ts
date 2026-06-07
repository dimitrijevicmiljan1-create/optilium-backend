import { Injectable, NotImplementedException } from "@nestjs/common";
import { IngestionEventDto } from "../dto/ingestion-event.dto";
import type { CanonicalProviderAdapter } from "./canonical-provider-adapter.interface";

/**
 * Placeholder for a future HTTP fake-loadboard → canonical mapper (Kickoff: adapter at boundary).
 * Replace implementation without changing the ingestion router.
 */
@Injectable()
export class FakeLoadboardAdapter implements CanonicalProviderAdapter {
  readonly sourceSystem = "fake-loadboard";

  toCanonicalEvent(raw: unknown): IngestionEventDto {
    void raw;
    throw new NotImplementedException(
      "FakeLoadboardAdapter: map remote payload in Phase 2+",
    );
  }
}
