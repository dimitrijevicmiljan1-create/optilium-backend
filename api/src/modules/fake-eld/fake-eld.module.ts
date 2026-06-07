import { Module } from "@nestjs/common";
import { IngestionModule } from "../ingestion/ingestion.module";
import { InternalFakeEldController } from "./controllers/internal-fake-eld.controller";
import { FakeEldBootstrapService } from "./services/fake-eld-bootstrap.service";
import { FakeEldIngestionEmitterService } from "./services/fake-eld-ingestion-emitter.service";
import { FakeEldLifecycleService } from "./services/fake-eld-lifecycle.service";
import { FakeEldRuntimeOrchestratorService } from "./services/fake-eld-runtime-orchestrator.service";
import { FakeEldTickLockService } from "./services/fake-eld-tick-lock.service";
import { HosCalculatorService } from "./services/hos-calculator.service";
import { TelemetrySimulatorService } from "./services/telemetry-simulator.service";

@Module({
  imports: [IngestionModule],
  controllers: [InternalFakeEldController],
  providers: [
    FakeEldTickLockService,
    TelemetrySimulatorService,
    HosCalculatorService,
    FakeEldIngestionEmitterService,
    FakeEldBootstrapService,
    FakeEldLifecycleService,
    FakeEldRuntimeOrchestratorService,
  ],
  exports: [FakeEldBootstrapService, FakeEldLifecycleService],
})
export class FakeEldModule {}
