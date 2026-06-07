import { LoadNegotiationEvent, Prisma } from "@prisma/client";

type CaseWithRelations = {
  id: string;
  loadId: string;
  driverId: string | null;
  dispatcherUserId: string | null;
  contactStatus: unknown;
  brokerReplyStatus: unknown;
  bookingStatus: unknown;
  priorityScore: number;
  priorityBucket: unknown;
  recommendedAction?: string | null;
  contactAttemptsCount?: number;
  notes?: string | null;
  lastContactAt?: Date | null;
  lastBrokerReplyAt?: Date | null;
  bookedAt?: Date | null;
  createdFromMode?: string | null;
  source?: unknown;
  rateDirection?: string | null;
  bookingWindowLabel?: string | null;
  rateIncreaseProbability?: string | null;
  negotiationMinUsd?: string | number | Prisma.Decimal | null;
  negotiationMaxUsd?: string | number | Prisma.Decimal | null;
  createdAt?: Date;
  updatedAt: Date;
  load?: {
    sourceListingId?: string | null;
    externalRef?: string | null;
    origin?: string | null;
    destination?: string | null;
    pickupWindowStart?: Date | null;
    pickupWindowEnd?: Date | null;
    deliveryAt?: Date | null;
    distanceMiles?: number | null;
    equipmentType?: string | null;
    rateUsd?: string | number | Prisma.Decimal | null;
    ratePerMileUsd?: string | number | Prisma.Decimal | null;
    broker?: {
      name?: string | null;
      phone?: string | null;
      email?: string | null;
      rating?: string | number | Prisma.Decimal | null;
      avgResponseMinutes?: number | null;
    } | null;
  } | null;
};

export function mapToBoardRow(c: CaseWithRelations) {
  const load = c.load;
  const broker = load?.broker;

  return {
    caseId: c.id,
    loadId: c.loadId,
    driverId: c.driverId ?? null,
    dispatcherUserId: c.dispatcherUserId ?? null,
    loadLabel: load?.sourceListingId ?? load?.externalRef ?? c.loadId,
    brokerName: broker?.name ?? null,
    origin: load?.origin ?? null,
    destination: load?.destination ?? null,
    pickupTime: load?.pickupWindowStart ?? null,
    contactStatus: c.contactStatus,
    brokerReplyStatus: c.brokerReplyStatus,
    bookingStatus: c.bookingStatus,
    priorityScore: c.priorityScore,
    priorityBucket: c.priorityBucket,
    recommendedAction: c.recommendedAction ?? null,
    updatedAt: c.updatedAt,
  };
}

export function mapToBoardDetail(
  c: CaseWithRelations,
  history: LoadNegotiationEvent[],
) {
  const load = c.load;
  const broker = load?.broker;

  return {
    caseId: c.id,

    load: {
      loadId: c.loadId,
      loadLabel: load?.sourceListingId ?? load?.externalRef ?? c.loadId,
      origin: load?.origin ?? null,
      destination: load?.destination ?? null,
      pickupWindowStart: load?.pickupWindowStart ?? null,
      pickupWindowEnd: load?.pickupWindowEnd ?? null,
      deliveryAt: load?.deliveryAt ?? null,
      distanceMiles: load?.distanceMiles ?? null,
      equipmentType: load?.equipmentType ?? null,
      rateUsd: load?.rateUsd != null ? Number(load.rateUsd) : null,
      ratePerMileUsd:
        load?.ratePerMileUsd != null ? Number(load.ratePerMileUsd) : null,
    },

    broker: broker
      ? {
          name: broker.name,
          phone: broker.phone,
          email: broker.email,
          rating: broker.rating != null ? Number(broker.rating) : null,
          avgResponseMinutes: broker.avgResponseMinutes ?? null,
        }
      : null,

    caseData: {
      contactStatus: c.contactStatus,
      brokerReplyStatus: c.brokerReplyStatus,
      bookingStatus: c.bookingStatus,
      contactAttemptsCount: c.contactAttemptsCount,
      notes: c.notes ?? null,
      dispatcherUserId: c.dispatcherUserId ?? null,
      driverId: c.driverId ?? null,
      lastContactAt: c.lastContactAt ?? null,
      lastBrokerReplyAt: c.lastBrokerReplyAt ?? null,
      bookedAt: c.bookedAt ?? null,
      createdFromMode: c.createdFromMode ?? null,
      source: c.source,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    },

    insight: {
      rateDirection: c.rateDirection ?? null,
      bookingWindowLabel: c.bookingWindowLabel ?? null,
      rateIncreaseProbability: c.rateIncreaseProbability ?? null,
      negotiationMinUsd:
        c.negotiationMinUsd != null ? Number(c.negotiationMinUsd) : null,
      negotiationMaxUsd:
        c.negotiationMaxUsd != null ? Number(c.negotiationMaxUsd) : null,
      recommendedAction: c.recommendedAction ?? null,
    },

    history: history.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      actorUserId: e.actorUserId ?? null,
      payloadJson: e.payloadJson,
      createdAt: e.createdAt,
    })),
  };
}
