import { Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { IngestionEventDto } from "../dto/ingestion-event.dto";
import { DriverLocationProcessor } from "../processors/driver-location.processor";
import { EldSnapshotProcessor } from "../processors/eld-snapshot.processor";
import { LoadIngestionHandler } from "../services/load-ingestion.handler";

/**
 * Routes canonical ingestion events to domain handlers (PDF §6 ingestion/router).
 */
@Injectable()
export class IngestionEntityRouterService {
  private readonly logger = new Logger(IngestionEntityRouterService.name);

  constructor(
    private readonly loadHandler: LoadIngestionHandler,
    private readonly driverLocationProcessor: DriverLocationProcessor,
    private readonly eldSnapshotProcessor: EldSnapshotProcessor,
  ) {}

  async route(
    tx: Prisma.TransactionClient,
    companyId: string,
    dto: IngestionEventDto,
  ): Promise<{ dedupHit?: boolean }> {
    if (dto.entityType === "LOAD") {
      this.logger.log(
        `Ingestion routing LOAD company=${companyId} dedupKey=${dto.dedupKey ?? "none"}`,
      );
      return this.loadHandler.handle(tx, companyId, dto);
    }
    if (dto.entityType === "DRIVER_LOCATION") {
      this.logger.log(`Ingestion routing DRIVER_LOCATION company=${companyId}`);
      await this.driverLocationProcessor.handle(tx, companyId, dto);
      return {};
    }
    if (dto.entityType === "ELD_SNAPSHOT") {
      this.logger.log(`Ingestion routing ELD_SNAPSHOT company=${companyId}`);
      await this.eldSnapshotProcessor.handle(tx, companyId, dto);
      return {};
    }

    this.logger.warn(
      `Ingestion routing rejected: unsupported entityType=${dto.entityType} company=${companyId} sourceSystem=${dto.sourceSystem} dedupKey=${dto.dedupKey ?? "none"}`,
    );
    throw new Error(`Unsupported entityType: ${dto.entityType}`);
  }
}
