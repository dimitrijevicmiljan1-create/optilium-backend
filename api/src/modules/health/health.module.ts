import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { HealthService } from "./health.service";
import { ReadinessController } from "./readiness.controller";

@Module({
  controllers: [HealthController, ReadinessController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
