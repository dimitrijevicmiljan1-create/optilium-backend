import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiSecurity, ApiTags } from "@nestjs/swagger";
import { InternalIngestionGuard } from "../../../common/guards/internal-ingestion.guard";
import {
  BootstrapRuntimeDto,
  CompanySlugDto,
  ResetRuntimeDto,
} from "../dto/runtime-ops.dto";
import { FakeEldBootstrapService } from "../services/fake-eld-bootstrap.service";
import { FakeEldLifecycleService } from "../services/fake-eld-lifecycle.service";

@ApiTags("internal")
@ApiSecurity("internal-ingestion")
@Controller("internal/fake-eld/runtime")
@UseGuards(InternalIngestionGuard)
export class InternalFakeEldController {
  constructor(
    private readonly bootstrapService: FakeEldBootstrapService,
    private readonly lifecycle: FakeEldLifecycleService,
  ) {}

  @Post("bootstrap")
  @ApiOperation({
    summary: "Bootstrap fake ELD runtime rows for demo scenarios",
  })
  async bootstrap(@Body() body: BootstrapRuntimeDto) {
    const slug = body.companySlug ?? "demo";
    return this.bootstrapService.bootstrap(slug, body.resetExisting ?? false);
  }

  @Post("start")
  @ApiOperation({ summary: "Start scheduler processing (RUNNING)" })
  async start(@Body() body: CompanySlugDto) {
    const slug = body.companySlug ?? "demo";
    return this.lifecycle.start(slug);
  }

  @Post("pause")
  @ApiOperation({ summary: "Pause scheduler processing (PAUSED)" })
  async pause(@Body() body: CompanySlugDto) {
    const slug = body.companySlug ?? "demo";
    return this.lifecycle.pause(slug);
  }

  @Post("reset")
  @ApiOperation({
    summary: "Reset runtime state and re-bootstrap demo scenarios",
  })
  async reset(@Body() body: ResetRuntimeDto) {
    const slug = body.companySlug ?? "demo";
    return this.bootstrapService.resetRuntime(slug, body.hardReset ?? false);
  }

  @Get("status")
  @ApiOperation({ summary: "Runtime status counters" })
  async status(@Query("companySlug") companySlug?: string) {
    const slug = companySlug ?? "demo";
    return this.lifecycle.status(slug);
  }
}
