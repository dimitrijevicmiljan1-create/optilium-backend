# Ingestion processors (Phase 1A skeleton)

This folder is reserved for **async ingestion follow-up work** (for example a queue-backed worker in a later phase).

Phase 1A routing runs **synchronously** in [`../router/`](../router) and [`../services/`](../services). Do **not** write directly to domain tables from here until processors are wired in a later phase.

Provider adapters under [`../adapters/`](../adapters) map external payloads to the canonical DTO; they must not bypass `IngestionEvent` persistence.
