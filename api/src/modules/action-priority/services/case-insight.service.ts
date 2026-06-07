import { Injectable } from "@nestjs/common";
import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
} from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

export interface InsightInput {
  pickupWindowStart: Date | null;
  expiresAt: Date | null;
  rateUsd: Decimal | null;
  ratePerMileUsd: Decimal | null;
  brokerRating: Decimal | null;
  contactStatus: ContactStatus;
  brokerReplyStatus: BrokerReplyStatus;
  bookingStatus: BookingStatus;
}

export interface InsightResult {
  rateDirection: string;
  bookingWindowLabel: string;
  rateIncreaseProbability: string;
  negotiationMinUsd: number | null;
  negotiationMaxUsd: number | null;
  recommendedAction: string;
}

const DRY_VAN_AVG_RATE_PER_MILE = 2.5;

@Injectable()
export class CaseInsightService {
  compute(input: InsightInput): InsightResult {
    const now = Date.now();

    const minutesUntilPickup = input.pickupWindowStart
      ? (input.pickupWindowStart.getTime() - now) / 60_000
      : null;
    const minutesUntilExpiry = input.expiresAt
      ? (input.expiresAt.getTime() - now) / 60_000
      : null;

    const ratePerMile = input.ratePerMileUsd
      ? Number(input.ratePerMileUsd)
      : null;
    const brokerRating = input.brokerRating ? Number(input.brokerRating) : null;
    const rateUsd = input.rateUsd ? Number(input.rateUsd) : null;

    const rateDirection = this.computeRateDirection(
      minutesUntilPickup,
      minutesUntilExpiry,
      ratePerMile,
    );

    const bookingWindowLabel = this.computeBookingWindowLabel(
      minutesUntilPickup,
      minutesUntilExpiry,
    );

    const rateIncreaseProbability = this.computeRateIncreaseProbability(
      minutesUntilPickup,
      minutesUntilExpiry,
      brokerRating,
    );

    const { negotiationMinUsd, negotiationMaxUsd } =
      this.computeNegotiationRange(rateUsd, brokerRating, minutesUntilPickup);

    const recommendedAction = this.computeRecommendedAction(
      input.contactStatus,
      input.brokerReplyStatus,
      input.bookingStatus,
    );

    return {
      rateDirection,
      bookingWindowLabel,
      rateIncreaseProbability,
      negotiationMinUsd,
      negotiationMaxUsd,
      recommendedAction,
    };
  }

  private computeRateDirection(
    minutesUntilPickup: number | null,
    minutesUntilExpiry: number | null,
    ratePerMile: number | null,
  ): string {
    const isExpiringSoon =
      minutesUntilExpiry != null && minutesUntilExpiry < 120;
    const isPickupVeryClose =
      minutesUntilPickup != null && minutesUntilPickup < 60;

    if (isExpiringSoon && isPickupVeryClose) return "DOWN";

    if (
      minutesUntilPickup != null &&
      minutesUntilPickup > 360 &&
      ratePerMile != null &&
      ratePerMile >= DRY_VAN_AVG_RATE_PER_MILE
    ) {
      return "UP";
    }

    return "FLAT";
  }

  private computeBookingWindowLabel(
    minutesUntilPickup: number | null,
    minutesUntilExpiry: number | null,
  ): string {
    const pickupUrgent = minutesUntilPickup != null && minutesUntilPickup < 90;
    const expiryUrgent = minutesUntilExpiry != null && minutesUntilExpiry < 45;

    if (pickupUrgent || expiryUrgent) return "BOOK_NOW";
    if (minutesUntilPickup != null && minutesUntilPickup < 180)
      return "THIS_HOUR";
    return "TODAY";
  }

  private computeRateIncreaseProbability(
    minutesUntilPickup: number | null,
    minutesUntilExpiry: number | null,
    brokerRating: number | null,
  ): string {
    const expiringVerySoon =
      minutesUntilExpiry != null && minutesUntilExpiry < 60;
    const poorBroker = brokerRating != null && brokerRating < 3.5;

    if (expiringVerySoon || poorBroker) return "LOW";

    const goodBroker = brokerRating != null && brokerRating >= 4.3;
    const plentyOfTime = minutesUntilPickup != null && minutesUntilPickup > 240;

    if (goodBroker && plentyOfTime) return "HIGH";
    return "MEDIUM";
  }

  private computeNegotiationRange(
    rateUsd: number | null,
    brokerRating: number | null,
    minutesUntilPickup: number | null,
  ): { negotiationMinUsd: number | null; negotiationMaxUsd: number | null } {
    if (rateUsd == null)
      return { negotiationMinUsd: null, negotiationMaxUsd: null };

    const goodBroker = brokerRating != null && brokerRating >= 4.3;
    const urgentPickup = minutesUntilPickup != null && minutesUntilPickup < 120;
    const poorBroker = brokerRating != null && brokerRating < 3.5;
    const wideWindow = minutesUntilPickup != null && minutesUntilPickup > 360;

    let rangePct: number;
    if (goodBroker && urgentPickup) rangePct = 0.03;
    else if (poorBroker && wideWindow) rangePct = 0.1;
    else rangePct = 0.06;

    return {
      negotiationMinUsd: Math.round(rateUsd * (1 - rangePct) * 100) / 100,
      negotiationMaxUsd: Math.round(rateUsd * (1 + rangePct) * 100) / 100,
    };
  }

  private computeRecommendedAction(
    contactStatus: ContactStatus,
    brokerReplyStatus: BrokerReplyStatus,
    bookingStatus: BookingStatus,
  ): string {
    if (brokerReplyStatus === BrokerReplyStatus.WAITING_ON_CONFIRMATION) {
      return "CONFIRM_BOOKING";
    }
    if (
      contactStatus === ContactStatus.CONTACTED &&
      brokerReplyStatus === BrokerReplyStatus.REPLIED
    ) {
      return "CONFIRM_BOOKING";
    }
    if (
      contactStatus === ContactStatus.CONTACTED &&
      brokerReplyStatus === BrokerReplyStatus.WAITING_ON_RATE
    ) {
      return "FOLLOW_UP";
    }
    if (
      contactStatus === ContactStatus.CONTACTED &&
      brokerReplyStatus === BrokerReplyStatus.NONE
    ) {
      return "WAIT";
    }
    if (contactStatus === ContactStatus.CONTACT_PENDING) {
      return "SEND_EMAIL";
    }
    if (contactStatus === ContactStatus.FOLLOW_UP_REQUIRED) {
      return "FOLLOW_UP";
    }
    if (
      contactStatus === ContactStatus.NOT_CONTACTED &&
      bookingStatus === BookingStatus.BOOK_REQUESTED
    ) {
      return "CALL_BROKER";
    }
    return "CALL_BROKER";
  }
}
