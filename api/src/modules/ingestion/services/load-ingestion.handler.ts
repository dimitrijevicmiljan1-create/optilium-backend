import { Injectable, Logger } from "@nestjs/common";
import { MarketStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { IngestionEventDto } from "../dto/ingestion-event.dto";

@Injectable()
export class LoadIngestionHandler {
  private readonly logger = new Logger(LoadIngestionHandler.name);

  constructor(private readonly prisma: PrismaService) {}

  async handle(
    tx: Prisma.TransactionClient,
    companyId: string,
    dto: IngestionEventDto,
  ): Promise<{ dedupHit: boolean }> {
    const dedupKey = dto.dedupKey?.trim() || null;
    const p = dto.payload as Record<string, unknown>;

    const externalRef = str(p.externalRef);
    const status = str(p.status) ?? "NEW";
    const origin = str(p.origin);
    const destination = str(p.destination);
    const sourceSystem = str(p.sourceSystem);
    const sourceListingId = str(p.sourceListingId);
    const brokerId = str(p.brokerId);
    const fingerprint = str(p.fingerprint);

    const marketStatus = isMarketStatus(p.marketStatus)
      ? (p.marketStatus as MarketStatus)
      : null;
    const equipmentType = str(p.equipmentType);
    const weightLb = num(p.weightLb);
    const distanceMiles = num(p.distanceMiles);
    const rateUsd = decimal(p.rateUsd);
    const ratePerMileUsd = decimal(p.ratePerMileUsd);
    const originLat = decimal(p.originLat);
    const originLng = decimal(p.originLng);
    const destinationLat = decimal(p.destinationLat);
    const destinationLng = decimal(p.destinationLng);
    const pickupWindowStart = dateField(p.pickupWindowStart);
    const pickupWindowEnd = dateField(p.pickupWindowEnd);
    const deliveryAt = dateField(p.deliveryAt);
    const expiresAt = dateField(p.expiresAt);

    const marketFields = {
      sourceSystem,
      sourceListingId,
      brokerId,
      marketStatus,
      equipmentType,
      weightLb,
      distanceMiles,
      rateUsd,
      ratePerMileUsd,
      originLat,
      originLng,
      destinationLat,
      destinationLng,
      pickupWindowStart,
      pickupWindowEnd,
      deliveryAt,
      expiresAt,
      fingerprint,
      payload: dto.payload as Prisma.InputJsonValue,
    };

    // Dedup: try dedupKey first, then fingerprint
    const lookupKey = dedupKey || fingerprint;

    if (lookupKey) {
      const existing = await tx.load.findFirst({
        where: {
          companyId,
          OR: [
            ...(dedupKey ? [{ dedupKey }] : []),
            ...(fingerprint ? [{ fingerprint }] : []),
          ],
        },
        orderBy: { createdAt: "asc" },
      });

      if (existing) {
        await tx.load.update({
          where: { id: existing.id },
          data: {
            status,
            origin,
            destination,
            externalRef,
            dedupKey: dedupKey ?? existing.dedupKey,
            ...marketFields,
          },
        });
        this.logger.debug(
          `dedup hit: load id=${existing.id} dedupKey=${lookupKey}`,
        );
        return { dedupHit: true };
      }
    }

    // No existing record — insert
    if (!dedupKey) {
      await tx.load.create({
        data: {
          companyId,
          externalRef,
          dedupKey: null,
          status,
          origin,
          destination,
          ...marketFields,
        },
      });
      return { dedupHit: false };
    }

    // Has dedupKey but no existing record — use SQL upsert for backward compat
    const payloadJson = JSON.stringify(dto.payload ?? {});
    const rows = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT upsert_load_by_dedup($1::uuid, $2::text, $3::jsonb, $4::text, $5::text, $6::text, $7::text) AS id`,
      companyId,
      dedupKey,
      payloadJson,
      externalRef,
      status,
      origin,
      destination,
    );
    if (!rows?.[0]?.id) {
      throw new Error("upsert_load_by_dedup returned no id");
    }

    // Patch market fields onto the upserted record
    await tx.load.update({
      where: { id: rows[0].id },
      data: marketFields,
    });

    return { dedupHit: false };
  }
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

function num(v: unknown): number | null {
  if (typeof v === "number" && isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    return isFinite(n) ? n : null;
  }
  return null;
}

function decimal(v: unknown): Prisma.Decimal | null {
  const n = num(v);
  return n !== null ? new Prisma.Decimal(String(n)) : null;
}

function dateField(v: unknown): Date | null {
  if (!v) return null;
  const d = new Date(v as string);
  return isNaN(d.getTime()) ? null : d;
}

function isMarketStatus(v: unknown): boolean {
  return v === "OPEN" || v === "EXPIRED" || v === "REMOVED";
}
