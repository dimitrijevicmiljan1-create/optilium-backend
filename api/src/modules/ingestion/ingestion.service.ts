import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { IngestionProcessingStatus, Prisma } from "@prisma/client";
import { TenantPrismaService } from "../../common/infrastructure/tenant-prisma.service";
import { PrismaService } from "../../prisma/prisma.service";
import { IngestionEventDto } from "./dto/ingestion-event.dto";
import { IngestionEntityRouterService } from "./router/ingestion-entity-router.service";

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly router: IngestionEntityRouterService,
  ) {}

  private normalizeEvent(
    dto: IngestionEventDto,
    companyId: string,
    dedupKey: string | null,
  ) {
    return {
      companyId,
      sourceSystem: dto.sourceSystem,
      sourceEventId: dto.sourceEventId ?? null,
      eventType: dto.eventType,
      entityType: dto.entityType,
      occurredAt: dto.occurredAt ?? null,
      dedupKey,
      payload: dto.payload,
    };
  }

  private throwRouterErrorAsClientResponse(e: unknown): never {
    if (e instanceof HttpException) {
      throw e;
    }
    if (e instanceof Error) {
      throw new BadRequestException(e.message);
    }
    throw new BadRequestException("Processing failed");
  }

  async handleEvent(dto: IngestionEventDto) {
    const companyIdRows = await this.prisma.$queryRaw<
      Array<{ resolve_company_id_by_slug: string | null }>
    >`select public.resolve_company_id_by_slug(${dto.companySlug}) as resolve_company_id_by_slug`;
    const companyId = companyIdRows[0]?.resolve_company_id_by_slug;
    if (!companyId) throw new NotFoundException("Company not found");

    const dedupKey = dto.dedupKey?.trim() || null;
    const normalized = this.normalizeEvent(dto, companyId, dedupKey);

    const { id: ingestionEventId } =
      await this.tenantPrisma.withCompanyIdTransaction(companyId, async (tx) =>
        tx.ingestionEvent.create({
          data: {
            companyId,
            companySlug: dto.companySlug,
            sourceSystem: dto.sourceSystem,
            sourceEventId: dto.sourceEventId ?? null,
            eventType: dto.eventType,
            entityType: dto.entityType,
            occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : null,
            dedupKey,
            rawPayload: dto as unknown as Prisma.InputJsonValue,
            normalizedPayload: normalized as unknown as Prisma.InputJsonValue,
            processingStatus: IngestionProcessingStatus.RECEIVED,
          },
        }),
      );

    let routeResult: { dedupHit?: boolean } = {};
    try {
      await this.tenantPrisma.withCompanyIdTransaction(
        companyId,
        async (tx) => {
          routeResult = (await this.router.route(tx, companyId, dto)) ?? {};
          await tx.ingestionEvent.update({
            where: { id: ingestionEventId },
            data: {
              processingStatus: IngestionProcessingStatus.PROCESSED,
              processedAt: new Date(),
            },
          });
        },
      );
      return {
        ok: true,
        ingestionEventId,
        dedupHit: routeResult.dedupHit ?? false,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : "Processing failed";

      // TODO: reconciliation
      this.logger.error(
        `Ingestion event processing failed; ingestionEventId=${ingestionEventId}: ${message}`,
      );

      try {
        await this.tenantPrisma.withCompanyIdTransaction(
          companyId,
          async (tx) => {
            await tx.ingestionEvent.update({
              where: { id: ingestionEventId },
              data: {
                processingStatus: IngestionProcessingStatus.FAILED,
                errorMessage: message,
                processedAt: new Date(),
              },
            });
          },
        );
      } catch (auditErr) {
        this.logger.error(
          `Ingestion FAILED audit update (Step C) failed; ingestionEventId=${ingestionEventId}`,
          auditErr instanceof Error ? auditErr.stack : String(auditErr),
        );
      }

      this.throwRouterErrorAsClientResponse(e);
    }
  }
}
