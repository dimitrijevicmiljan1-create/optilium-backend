import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { HealthService } from "./health.service";

/**
 * Readiness probe (dependencies up). PDF lists health + readiness; liveness stays on GET /health.
 */
@ApiTags("health")
@Controller("ready")
export class ReadinessController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({ summary: "Readiness probe (same checks as /health)" })
  readiness() {
    return this.health.check();
  }
}
