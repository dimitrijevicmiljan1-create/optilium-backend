import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BookingStatus,
  CaseSource,
  ContactStatus,
  LoadNegotiationCase,
  MarketStatus,
} from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { BookLoadCommandDto } from "../dto/book-load.command.dto";
import { CaseHistoryService } from "./case-history.service";
import { CaseInsightService } from "./case-insight.service";
import { CasePriorityService } from "./case-priority.service";

@Injectable()
export class BookFromRecommendationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly priority: CasePriorityService,
    private readonly insight: CaseInsightService,
    private readonly history: CaseHistoryService,
  ) {}

  async execute(
    companyId: string,
    userId: string,
    dto: BookLoadCommandDto,
    source: CaseSource = CaseSource.BOOK_FROM_RECOMMENDATION,
  ): Promise<LoadNegotiationCase> {
    const { driverId, loadId, sourceMode, recommendationId } = dto;

    const [load, driver] = await Promise.all([
      this.prisma.load.findFirst({
        where: { id: loadId, companyId },
        include: { broker: true },
      }),
      this.prisma.driver.findFirst({ where: { id: driverId, companyId } }),
    ]);

    if (!load) throw new NotFoundException("Load not found in this company");
    if (!driver)
      throw new NotFoundException("Driver not found in this company");
    if (load.marketStatus !== MarketStatus.OPEN) {
      throw new BadRequestException("Load is no longer available (not OPEN)");
    }

    if (recommendationId) {
      const rec = await this.prisma.driverLoadRecommendation.findFirst({
        where: { id: recommendationId, companyId },
      });
      if (rec && rec.expiresAt < new Date()) {
        throw new BadRequestException("Recommendation has expired");
      }
    }

    const matchingScore = recommendationId
      ? await this.prisma.driverLoadRecommendation
          .findFirst({
            where: { id: recommendationId, companyId },
            select: { totalScore: true },
          })
          .then((r) => (r ? Number(r.totalScore) : null))
      : null;

    const priorityResult = this.priority.compute({
      pickupWindowStart: load.pickupWindowStart,
      expiresAt: load.expiresAt,
      bookingStatus: BookingStatus.BOOK_REQUESTED,
      brokerReplyStatus: "NONE",
      contactStatus: ContactStatus.NOT_CONTACTED,
      matchingScore,
    });

    const insightResult = this.insight.compute({
      pickupWindowStart: load.pickupWindowStart,
      expiresAt: load.expiresAt,
      rateUsd: load.rateUsd,
      ratePerMileUsd: load.ratePerMileUsd,
      brokerRating: load.broker?.rating ?? null,
      contactStatus: ContactStatus.NOT_CONTACTED,
      brokerReplyStatus: "NONE",
      bookingStatus: BookingStatus.BOOK_REQUESTED,
    });

    const existingCase = await this.prisma.loadNegotiationCase.findUnique({
      where: { unique_active_case_per_tenant_load: { companyId, loadId } },
    });

    if (existingCase?.bookingStatus === BookingStatus.BOOKED) {
      throw new ConflictException(
        "This load is already booked. No changes made.",
      );
    }

    const negotiationMinUsd =
      insightResult.negotiationMinUsd != null
        ? insightResult.negotiationMinUsd
        : undefined;
    const negotiationMaxUsd =
      insightResult.negotiationMaxUsd != null
        ? insightResult.negotiationMaxUsd
        : undefined;

    const boardCase = await this.prisma.loadNegotiationCase.upsert({
      where: { unique_active_case_per_tenant_load: { companyId, loadId } },
      create: {
        companyId,
        loadId,
        driverId,
        dispatcherUserId: userId,
        source,
        contactStatus: ContactStatus.NOT_CONTACTED,
        brokerReplyStatus: "NONE",
        bookingStatus: BookingStatus.BOOK_REQUESTED,
        createdFromMode: sourceMode,
        createdFromRecommendationId: recommendationId ?? null,
        priorityScore: priorityResult.priorityScore,
        priorityBucket: priorityResult.priorityBucket,
        priorityReason: priorityResult.priorityReason,
        recommendedAction: insightResult.recommendedAction,
        rateDirection: insightResult.rateDirection,
        bookingWindowLabel: insightResult.bookingWindowLabel,
        rateIncreaseProbability: insightResult.rateIncreaseProbability,
        negotiationMinUsd,
        negotiationMaxUsd,
      },
      update: {
        driverId,
        dispatcherUserId: userId,
        createdFromMode: sourceMode,
        createdFromRecommendationId: recommendationId ?? null,
        priorityScore: priorityResult.priorityScore,
        priorityBucket: priorityResult.priorityBucket,
        priorityReason: priorityResult.priorityReason,
        recommendedAction: insightResult.recommendedAction,
        rateDirection: insightResult.rateDirection,
        bookingWindowLabel: insightResult.bookingWindowLabel,
        rateIncreaseProbability: insightResult.rateIncreaseProbability,
        negotiationMinUsd,
        negotiationMaxUsd,
      },
    });

    const eventType =
      source === CaseSource.BOOK_AND_CONTACT_FROM_RECOMMENDATION
        ? "BOOK_AND_CONTACT_CLICKED"
        : "BOOK_CLICKED";

    await this.history.record(boardCase.id, companyId, eventType, userId, {
      loadId,
      driverId,
      sourceMode,
      recommendationId: recommendationId ?? null,
    });

    return boardCase;
  }
}
