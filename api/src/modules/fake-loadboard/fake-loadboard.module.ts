import { Module } from "@nestjs/common";
import { IngestionModule } from "../ingestion/ingestion.module";
import { FakeLoadboardController } from "./fake-loadboard.controller";
import { FakeLoadboardModuleAdapter } from "./adapters/fake-loadboard.adapter";
import { FakeLoadboardLockService } from "./runtime/fake-loadboard-lock.service";
import { FakeLoadboardStateService } from "./runtime/fake-loadboard-state.service";
import { LoadFingerprintService } from "./services/load-fingerprint.service";
import { MarketRelevanceService } from "./services/market-relevance.service";
import { LoadMarketGeneratorService } from "./services/load-market-generator.service";
import { FakeLoadboardRuntimeService } from "./services/fake-loadboard-runtime.service";
import { FakeLoadboardScheduler } from "./scheduler/fake-loadboard.scheduler";

@Module({
  imports: [IngestionModule],
  controllers: [FakeLoadboardController],
  providers: [
    FakeLoadboardLockService,
    FakeLoadboardStateService,
    LoadFingerprintService,
    MarketRelevanceService,
    LoadMarketGeneratorService,
    FakeLoadboardRuntimeService,
    FakeLoadboardScheduler,
    FakeLoadboardModuleAdapter,
  ],
  exports: [FakeLoadboardRuntimeService],
})
export class FakeLoadboardModule {}
