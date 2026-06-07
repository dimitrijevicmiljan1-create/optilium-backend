import { Injectable } from "@nestjs/common";
import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
  PriorityBucket,
} from "@prisma/client";

export interface PriorityInput {
  pickupWindowStart: Date | null;
  expiresAt: Date | null;
  bookingStatus: BookingStatus;
  brokerReplyStatus: BrokerReplyStatus;
  contactStatus: ContactStatus;
  matchingScore?: number | null;
}

export interface PriorityResult {
  priorityScore: number;
  priorityBucket: PriorityBucket;
  priorityReason: string;
}

@Injectable()
export class CasePriorityService {
  compute(input: PriorityInput): PriorityResult {
    const now = Date.now();
    let score = 0;
    const reasons: string[] = [];

    if (input.pickupWindowStart) {
      const minutesUntilPickup =
        (input.pickupWindowStart.getTime() - now) / 60_000;
      if (minutesUntilPickup < 120) {
        score += 25;
        reasons.push("pickup<2h");
      } else if (minutesUntilPickup < 360) {
        score += 15;
        reasons.push("pickup<6h");
      }
    }

    if (input.expiresAt) {
      const minutesUntilExpiry = (input.expiresAt.getTime() - now) / 60_000;
      if (minutesUntilExpiry < 30) {
        score += 20;
        reasons.push("expires<30m");
      }
    }

    if (
      input.bookingStatus === BookingStatus.BOOK_REQUESTED ||
      input.bookingStatus === BookingStatus.NEGOTIATING
    ) {
      score += 20;
      reasons.push("active-booking");
    }

    if (
      input.brokerReplyStatus === BrokerReplyStatus.REPLIED ||
      input.brokerReplyStatus === BrokerReplyStatus.WAITING_ON_CONFIRMATION
    ) {
      score += 15;
      reasons.push("broker-replied");
    }

    if (input.contactStatus === ContactStatus.FOLLOW_UP_REQUIRED) {
      score += 10;
      reasons.push("follow-up-needed");
    }

    if (input.matchingScore != null && input.matchingScore > 0) {
      const matchBonus = Math.min(
        10,
        Math.round((input.matchingScore / 100) * 10),
      );
      score += matchBonus;
      if (matchBonus > 0) reasons.push(`match+${matchBonus}`);
    }

    score = Math.min(100, Math.max(0, score));

    let priorityBucket: PriorityBucket;
    if (score >= 80) priorityBucket = PriorityBucket.CRITICAL;
    else if (score >= 60) priorityBucket = PriorityBucket.HIGH;
    else if (score >= 35) priorityBucket = PriorityBucket.MEDIUM;
    else priorityBucket = PriorityBucket.LOW;

    return {
      priorityScore: score,
      priorityBucket,
      priorityReason: reasons.join(", ") || "none",
    };
  }
}
