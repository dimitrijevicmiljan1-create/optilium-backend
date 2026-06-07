import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiSecurity, ApiTags } from "@nestjs/swagger";
import { InternalIngestionGuard } from "../../common/guards/internal-ingestion.guard";
import { IngestionEventDto } from "./dto/ingestion-event.dto";
import { IngestionService } from "./ingestion.service";

@ApiTags("internal")
@ApiSecurity("internal-ingestion")
@Controller("internal/ingestion")
@UseGuards(InternalIngestionGuard)
export class IngestionController {
  constructor(private readonly ingestion: IngestionService) {}

  @Post("events")
  @ApiOperation({ summary: "Ingest canonical event (internal key)" })
  ingest(@Body() dto: IngestionEventDto) {
    return this.ingestion.handleEvent(dto);
  }
}
