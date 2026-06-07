import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../../../prisma/prisma.service";
import { IngestionService } from "../../ingestion/ingestion.service";
import {
  LANE_TEMPLATES,
  type LaneTemplate,
} from "../catalog/lane-templates.catalog";
import {
  EQUIPMENT_BY_TYPE,
  type EquipmentType,
} from "../catalog/equipment.catalog";
import {
  BROKER_CATALOG,
  type BrokerCatalogEntry,
} from "../catalog/brokers.catalog";
import { LoadFingerprintService } from "./load-fingerprint.service";
import {
  MarketRelevanceService,
  type DriverZone,
} from "./market-relevance.service";
import { haversineMiles } from "../../fake-eld/services/telemetry-math";
import type { CycleStats } from "../runtime/fake-loadboard-state.service";

interface GeneratedListing {
  sourceListingId: string;
  broker: BrokerCatalogEntry;
  dbBrokerId: string;
  lane: LaneTemplate;
  pickupWindowStart: Date;
  pickupWindowEnd: Date;
  deliveryAt: Date | null;
  expiresAt: Date;
  weightLb: number;
  rateUsd: number;
  ratePerMileUsd: number;
  fingerprint: string;
  dedupKey: string;
}

@Injectable()
export class LoadMarketGeneratorService {
  private readonly logger = new Logger(LoadMarketGeneratorService.name);
  private cycleCounter = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ingestion: IngestionService,
    private readonly fingerprint: LoadFingerprintService,
    private readonly relevance: MarketRelevanceService,
    private readonly config: ConfigService,
  ) {}

  private rand(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  private randInt(min: number, max: number): number {
    return Math.floor(this.rand(min, max + 1));
  }

  private pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  private async loadDbBrokers(): Promise<Map<string, string>> {
    const brokers = await this.prisma.broker.findMany({
      where: { companyId: null },
    });
    const map = new Map<string, string>();
    for (const b of brokers) map.set(b.email, b.id);
    return map;
  }

  private buildListing(
    lane: LaneTemplate,
    broker: BrokerCatalogEntry,
    dbBrokerId: string,
    index: number,
    cycleTs: string,
  ): GeneratedListing {
    const now = new Date();
    const profile = EQUIPMENT_BY_TYPE[lane.equipmentType as EquipmentType];

    const ratePerMile = this.rand(
      profile.ratePerMileMin,
      profile.ratePerMileMax,
    );
    const rateUsd = Math.round(
      lane.typicalMiles * ratePerMile * (0.85 + Math.random() * 0.3),
    );
    const ratePerMileUsd = parseFloat((rateUsd / lane.typicalMiles).toFixed(4));

    const weightLb =
      profile.weightLbMax > 0
        ? this.randInt(profile.weightLbMin, profile.weightLbMax)
        : 0;

    const pickupOffsetMin = this.randInt(30, 18 * 60);
    const pickupWindowStart = new Date(
      now.getTime() + pickupOffsetMin * 60_000,
    );
    const pickupDurationMin = this.randInt(30, 4 * 60);
    const pickupWindowEnd = new Date(
      pickupWindowStart.getTime() + pickupDurationMin * 60_000,
    );

    const avgSpeedMph = 55;
    const deliveryAt =
      lane.typicalMiles > 0
        ? new Date(
            pickupWindowStart.getTime() +
              (lane.typicalMiles / avgSpeedMph) * 3_600_000,
          )
        : null;

    const expiresOffsetMin = this.randInt(45, 6 * 60);
    const expiresAt = new Date(now.getTime() + expiresOffsetMin * 60_000);

    const fp = this.fingerprint.compute({
      origin: `${lane.originCity}, ${lane.originState}`,
      destination: `${lane.destCity}, ${lane.destState}`,
      pickupWindowStart,
      equipmentType: lane.equipmentType,
      weightLb,
      brokerKey: broker.externalId,
    });

    return {
      sourceListingId: `FLB-${cycleTs}-${String(index).padStart(4, "0")}`,
      broker,
      dbBrokerId,
      lane,
      pickupWindowStart,
      pickupWindowEnd,
      deliveryAt,
      expiresAt,
      weightLb,
      rateUsd,
      ratePerMileUsd,
      fingerprint: fp,
      dedupKey: fp,
    };
  }

  async runCycle(companySlug: string): Promise<CycleStats> {
    this.cycleCounter++;
    const cycleTs = new Date()
      .toISOString()
      .replace(/[-:T.Z]/g, "")
      .substring(0, 15);

    const minListings =
      this.config.get<number>("FAKE_LOADBOARD_MIN_LISTINGS") ?? 18;
    const maxListings =
      this.config.get<number>("FAKE_LOADBOARD_MAX_LISTINGS") ?? 40;
    const relevantRatio =
      this.config.get<number>("FAKE_LOADBOARD_RELEVANT_RATIO") ?? 0.7;

    const dbBrokerMap = await this.loadDbBrokers();
    if (dbBrokerMap.size === 0) {
      throw new Error(
        "Broker catalog not seeded — run prisma db seed before starting the runtime",
      );
    }

    const zones: DriverZone[] =
      await this.relevance.getActiveDriverZones(companySlug);
    const activeCount = zones.length;

    const totalCount = Math.min(
      maxListings,
      Math.max(minListings, minListings + activeCount * 2),
    );
    const relevantCount = Math.floor(totalCount * relevantRatio);
    const noiseCount = totalCount - relevantCount;

    const listings: GeneratedListing[] = [];

    const relevantLanes =
      zones.length > 0
        ? LANE_TEMPLATES.filter((t) =>
            zones.some(
              (z) =>
                haversineMiles(t.originLat, t.originLng, z.lat, z.lng) <= 150 ||
                (z.projectedLat !== undefined &&
                  haversineMiles(
                    t.originLat,
                    t.originLng,
                    z.projectedLat!,
                    z.projectedLng!,
                  ) <= 150),
            ),
          )
        : [];

    for (let i = 0; i < relevantCount; i++) {
      const lane =
        relevantLanes.length > 0
          ? this.pick(relevantLanes)
          : this.pick(LANE_TEMPLATES);
      const broker = this.pick(BROKER_CATALOG);
      const dbBrokerId = dbBrokerMap.get(broker.email) ?? "";
      if (!dbBrokerId) continue;
      listings.push(
        this.buildListing(lane, broker, dbBrokerId, listings.length, cycleTs),
      );
    }

    for (let i = 0; i < noiseCount; i++) {
      const lane = this.pick(LANE_TEMPLATES);
      const broker = this.pick(BROKER_CATALOG);
      const dbBrokerId = dbBrokerMap.get(broker.email) ?? "";
      if (!dbBrokerId) continue;
      listings.push(
        this.buildListing(lane, broker, dbBrokerId, listings.length, cycleTs),
      );
    }

    // Mark expired listings
    await this.prisma.load.updateMany({
      where: {
        sourceSystem: "fake-loadboard",
        marketStatus: "OPEN",
        expiresAt: { lt: new Date() },
      },
      data: { marketStatus: "EXPIRED", status: "EXPIRED" },
    });

    const stats: CycleStats = {
      generated: listings.length,
      inserted: 0,
      updated: 0,
      dedup: 0,
    };

    for (const listing of listings) {
      try {
        const result = await this.ingestion.handleEvent({
          companySlug,
          sourceSystem: "fake-loadboard",
          sourceEventId: `flb_${cycleTs}_${listing.sourceListingId}`,
          eventType: "UPSERT",
          entityType: "LOAD",
          occurredAt: new Date().toISOString(),
          dedupKey: listing.dedupKey,
          payload: {
            sourceListingId: listing.sourceListingId,
            sourceSystem: "fake-loadboard",
            brokerExternalId: listing.broker.externalId,
            brokerId: listing.dbBrokerId,
            brokerName: listing.broker.name,
            brokerEmail: listing.broker.email,
            brokerPhone: listing.broker.phone,
            origin: `${listing.lane.originCity}, ${listing.lane.originState}`,
            originLat: listing.lane.originLat,
            originLng: listing.lane.originLng,
            destination: `${listing.lane.destCity}, ${listing.lane.destState}`,
            destinationLat: listing.lane.destLat,
            destinationLng: listing.lane.destLng,
            pickupWindowStart: listing.pickupWindowStart.toISOString(),
            pickupWindowEnd: listing.pickupWindowEnd.toISOString(),
            deliveryAt: listing.deliveryAt?.toISOString() ?? null,
            equipmentType: listing.lane.equipmentType,
            weightLb: listing.weightLb,
            distanceMiles: listing.lane.typicalMiles,
            rateUsd: listing.rateUsd,
            ratePerMileUsd: listing.ratePerMileUsd,
            expiresAt: listing.expiresAt.toISOString(),
            marketStatus: "OPEN",
            fingerprint: listing.fingerprint,
            status: "NEW",
          },
        });
        if ((result as { dedupHit?: boolean }).dedupHit) {
          stats.dedup++;
          stats.updated++;
        } else {
          stats.inserted++;
        }
      } catch (e) {
        this.logger.error(
          `Ingestion failed for listing ${listing.sourceListingId}: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }

    this.logger.log(
      `Cycle done: generated=${stats.generated} inserted=${stats.inserted} updated=${stats.updated} dedup=${stats.dedup}`,
    );
    return stats;
  }
}
