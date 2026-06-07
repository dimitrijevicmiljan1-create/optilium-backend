import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import { ApiTags, ApiSecurity } from "@nestjs/swagger";
import { InternalIngestionGuard } from "../../common/guards/internal-ingestion.guard";
import { ResetCommandDto, RuntimeCommandDto } from "./dto/runtime-command.dto";
import { FakeLoadboardRuntimeService } from "./services/fake-loadboard-runtime.service";

@ApiTags("internal-fake-loadboard")
@ApiSecurity("internal-ingestion")
@UseGuards(InternalIngestionGuard)
@Controller("internal/fake-loadboard/runtime")
export class FakeLoadboardController {
  constructor(private readonly runtime: FakeLoadboardRuntimeService) {}

  @Post("bootstrap")
  bootstrap(@Body() dto: RuntimeCommandDto) {
    return this.runtime.bootstrap(dto.companySlug);
  }

  @Post("start")
  start(@Body() dto: RuntimeCommandDto) {
    return this.runtime.start(dto.companySlug);
  }

  @Post("pause")
  pause(@Body() dto: RuntimeCommandDto) {
    return this.runtime.pause(dto.companySlug);
  }

  @Post("reset")
  reset(@Body() dto: ResetCommandDto) {
    return this.runtime.reset(dto.companySlug, dto.clearLoads ?? false);
  }

  @Post("cycle-now")
  cycleNow(@Body() dto: RuntimeCommandDto) {
    return this.runtime.cycleNow(dto.companySlug);
  }

  @Get("status")
  status(@Query("companySlug") companySlug: string) {
    return this.runtime.status(companySlug ?? "demo");
  }

  @Get("listings")
  listings(
    @Query("companySlug") companySlug: string,
    @Query("limit") limit?: string,
  ) {
    return this.runtime.recentListings(
      companySlug ?? "demo",
      limit ? parseInt(limit, 10) : 20,
    );
  }
}
