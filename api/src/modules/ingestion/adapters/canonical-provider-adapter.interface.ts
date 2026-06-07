import { IngestionEventDto } from "../dto/ingestion-event.dto";

/**
 * Provider adapters translate external payloads into the canonical envelope (PDF §9).
 * Domain tables are written only by the ingestion router/service, not by adapters.
 */
export interface CanonicalProviderAdapter {
  readonly sourceSystem: string;
  toCanonicalEvent(raw: unknown): IngestionEventDto;
}
