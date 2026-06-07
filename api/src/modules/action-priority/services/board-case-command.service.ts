import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  BookingStatus,
  BrokerReplyStatus,
  CaseSource,
  ContactStatus,
  PriorityBucket,
} from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { BookLoadCommandDto } from "../dto/book-load.command.dto";
import { RecordContactAttemptDto } from "../dto/record-contact-attempt.dto";
import { UpdateCaseStatusDto } from "../dto/update-case-status.dto";
import { BookFromRecommendationService } from "./book-from-recommendation.service";
import { CaseHistoryService } from "./case-history.service";
import { CaseInsightService } from "./case-insight.service";
import { CasePriorityService } from "./case-priority.service";

const CONTACT_TRANSITIONS: Record<ContactStatus, ContactStatus[]> = {
  [ContactStatus.NOT_CONTACTED]: [ContactStatus.CONTACT_PENDING],
  [ContactStatus.CONTACT_PENDING]: [ContactStatus.CONTACTED],
  [ContactStatus.CONTACTED]: [ContactStatus.FOLLOW_UP_REQUIRED],
  [ContactStatus.FOLLOW_UP_REQUIRED]: [ContactStatus.CONTACTED],
};

const BROKER_REPLY_TRANSITIONS: Record<BrokerReplyStatus, BrokerReplyStatus[]> =
  {
    [BrokerReplyStatus.NONE]: [
      BrokerReplyStatus.REPLIED,
      BrokerReplyStatus.WAITING_ON_RATE,
    ],
    [BrokerReplyStatus.WAITING_ON_RATE]: [
      BrokerReplyStatus.WAITING_ON_CONFIRMATION,
      BrokerReplyStatus.REPLIED,
    ],
    [BrokerReplyStatus.REPLIED]: [],
    [BrokerReplyStatus.WAITING_ON_CONFIRMATION]: [],
  };

const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.NONE]: [BookingStatus.BOOK_REQUESTED],
  [BookingStatus.BOOK_REQUESTED]: [
    BookingStatus.NEGOTIATING,
    BookingStatus.LOST,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.NEGOTIATING]: [
    BookingStatus.BOOKED,
    BookingStatus.LOST,
    BookingStatus.CANCELLED,
  ],
  [BookingStatus.BOOKED]: [],
  [BookingStatus.LOST]: [],
  [BookingStatus.CANCELLED]: [],
};

@Injectable()
export class BoardCaseCommandService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookService: BookFromRecommendationService,
    private readonly priority: CasePriorityService,
    private readonly insight: CaseInsightService,
    private readonly history: CaseHistoryService,
  ) {}

  async bookAndContact(
    companyId: string,
    userId: string,
    dto: BookLoadCommandDto,
  ) {
    const boardCase = await this.bookService.execute(
      companyId,
      userId,
      dto,
      CaseSource.BOOK_AND_CONTACT_FROM_RECOMMENDATION,
    );

    if (boardCase.contactStatus === ContactStatus.NOT_CONTACTED) {
      await this.prisma.loadNegotiationCase.update({
        where: { id: boardCase.id },
        data: { contactStatus: ContactStatus.CONTACT_PENDING },
      });
      return { ...boardCase, contactStatus: ContactStatus.CONTACT_PENDING };
    }

    return boardCase;
  }

  async updateStatus(
    caseId: string,
    companyId: string,
    userId: string,
    dto: UpdateCaseStatusDto,
  ) {
    const boardCase = await this.prisma.loadNegotiationCase.findFirst({
      where: { id: caseId, companyId },
    });
    if (!boardCase) throw new NotFoundException("Board case not found");

    const updates: Partial<{
      contactStatus: ContactStatus;
      brokerReplyStatus: BrokerReplyStatus;
      bookingStatus: BookingStatus;
      dispatcherUserId: string;
      bookedAt: Date;
      priorityScore: number;
      priorityBucket: PriorityBucket;
      priorityReason: string;
      recommendedAction: string;
    }> = {};

    const transitionErrors: string[] = [];

    if (dto.contactStatus && dto.contactStatus !== boardCase.contactStatus) {
      const allowed = CONTACT_TRANSITIONS[boardCase.contactStatus] ?? [];
      if (!allowed.includes(dto.contactStatus)) {
        transitionErrors.push(
          `contactStatus: ${boardCase.contactStatus} → ${dto.contactStatus} is not allowed`,
        );
      } else {
        updates.contactStatus = dto.contactStatus;
      }
    }

    if (
      dto.brokerReplyStatus &&
      dto.brokerReplyStatus !== boardCase.brokerReplyStatus
    ) {
      const allowed =
        BROKER_REPLY_TRANSITIONS[boardCase.brokerReplyStatus] ?? [];
      if (!allowed.includes(dto.brokerReplyStatus)) {
        transitionErrors.push(
          `brokerReplyStatus: ${boardCase.brokerReplyStatus} → ${dto.brokerReplyStatus} is not allowed`,
        );
      } else {
        updates.brokerReplyStatus = dto.brokerReplyStatus;
      }
    }

    if (dto.bookingStatus && dto.bookingStatus !== boardCase.bookingStatus) {
      if (boardCase.bookingStatus === BookingStatus.BOOKED) {
        throw new ConflictException(
          "Case is already BOOKED and cannot be changed",
        );
      }
      const allowed = BOOKING_TRANSITIONS[boardCase.bookingStatus] ?? [];
      if (!allowed.includes(dto.bookingStatus)) {
        transitionErrors.push(
          `bookingStatus: ${boardCase.bookingStatus} → ${dto.bookingStatus} is not allowed`,
        );
      } else {
        updates.bookingStatus = dto.bookingStatus;
        if (dto.bookingStatus === BookingStatus.BOOKED) {
          updates.bookedAt = new Date();
        }
      }
    }

    if (transitionErrors.length > 0) {
      throw new BadRequestException(transitionErrors.join("; "));
    }

    if (dto.dispatcherUserId) {
      updates.dispatcherUserId = dto.dispatcherUserId;
    }

    const effectiveBookingStatus =
      updates.bookingStatus ?? boardCase.bookingStatus;
    const effectiveContactStatus =
      updates.contactStatus ?? boardCase.contactStatus;
    const effectiveBrokerReplyStatus =
      updates.brokerReplyStatus ?? boardCase.brokerReplyStatus;

    const load = await this.prisma.load.findUnique({
      where: { id: boardCase.loadId },
      include: { broker: true },
    });

    if (load) {
      const priorityResult = this.priority.compute({
        pickupWindowStart: load.pickupWindowStart,
        expiresAt: load.expiresAt,
        bookingStatus: effectiveBookingStatus,
        brokerReplyStatus: effectiveBrokerReplyStatus,
        contactStatus: effectiveContactStatus,
      });
      updates.priorityScore = priorityResult.priorityScore;
      updates.priorityBucket = priorityResult.priorityBucket;
      updates.priorityReason = priorityResult.priorityReason;

      const insightResult = this.insight.compute({
        pickupWindowStart: load.pickupWindowStart,
        expiresAt: load.expiresAt,
        rateUsd: load.rateUsd,
        ratePerMileUsd: load.ratePerMileUsd,
        brokerRating: load.broker?.rating ?? null,
        contactStatus: effectiveContactStatus,
        brokerReplyStatus: effectiveBrokerReplyStatus,
        bookingStatus: effectiveBookingStatus,
      });
      updates.recommendedAction = insightResult.recommendedAction;
    }

    const updated = await this.prisma.loadNegotiationCase.update({
      where: { id: caseId },
      data: updates,
    });

    await this.history.record(caseId, companyId, "STATUS_UPDATED", userId, {
      changes: dto,
    });

    return updated;
  }

  async recordContactAttempt(
    caseId: string,
    companyId: string,
    userId: string,
    dto: RecordContactAttemptDto,
  ) {
    const boardCase = await this.prisma.loadNegotiationCase.findFirst({
      where: { id: caseId, companyId },
    });
    if (!boardCase) throw new NotFoundException("Board case not found");

    const contactStatusUpdate =
      boardCase.contactStatus === ContactStatus.NOT_CONTACTED
        ? ContactStatus.CONTACT_PENDING
        : boardCase.contactStatus;

    const updated = await this.prisma.loadNegotiationCase.update({
      where: { id: caseId },
      data: {
        contactAttemptsCount: { increment: 1 },
        lastContactAt: new Date(),
        contactStatus: contactStatusUpdate,
      },
    });

    await this.history.record(
      caseId,
      companyId,
      "CONTACT_ATTEMPT_RECORDED",
      userId,
      { method: dto.method ?? null, note: dto.note ?? null },
    );

    return updated;
  }

  async addNote(
    caseId: string,
    companyId: string,
    userId: string,
    note: string,
  ) {
    const boardCase = await this.prisma.loadNegotiationCase.findFirst({
      where: { id: caseId, companyId },
    });
    if (!boardCase) throw new NotFoundException("Board case not found");

    const updated = await this.prisma.loadNegotiationCase.update({
      where: { id: caseId },
      data: { notes: note },
    });

    await this.history.record(caseId, companyId, "NOTE_ADDED", userId, {
      note,
    });

    return updated;
  }
}
