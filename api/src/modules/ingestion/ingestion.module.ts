import { Module } from "@nestjs/common";
import { FakeEldAdapter } from "./adapters/fake-eld.adapter";
import { FakeLoadboardAdapter } from "./adapters/fake-loadboard.adapter";
import { IngestionController } from "./ingestion.controller";
import { IngestionService } from "./ingestion.service";
import { DriverLocationProcessor } from "./processors/driver-location.processor";
import { EldSnapshotProcessor } from "./processors/eld-snapshot.processor";
import { IngestionEntityRouterService } from "./router/ingestion-entity-router.service";
import { LoadIngestionHandler } from "./services/load-ingestion.handler";

@Module({
  controllers: [IngestionController],
  providers: [
    IngestionService,
    IngestionEntityRouterService,
    LoadIngestionHandler,
    DriverLocationProcessor,
    EldSnapshotProcessor,
    FakeLoadboardAdapter,
    FakeEldAdapter,
  ],
  exports: [IngestionService],
})
export class IngestionModule {}
