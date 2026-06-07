import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
  PriorityBucket,
} from "@prisma/client";
import {
  CasePriorityService,
  PriorityInput,
} from "../services/case-priority.service";

function minutes(n: number): Date {
  return new Date(Date.now() + n * 60_000);
}

function input(overrides: Partial<PriorityInput> = {}): PriorityInput {
  return {
    pickupWindowStart: null,
    expiresAt: null,
    bookingStatus: BookingStatus.NONE,
    brokerReplyStatus: BrokerReplyStatus.NONE,
    contactStatus: ContactStatus.NOT_CONTACTED,
    matchingScore: null,
    ...overrides,
  };
}

describe("CasePriorityService", () => {
  let svc: CasePriorityService;

  beforeEach(() => {
    svc = new CasePriorityService();
  });

  it("returns LOW bucket and 0 score for empty input", () => {
    const result = svc.compute(input());
    expect(result.priorityScore).toBe(0);
    expect(result.priorityBucket).toBe(PriorityBucket.LOW);
  });

  it("adds +25 when pickup is within 120 minutes", () => {
    const result = svc.compute(input({ pickupWindowStart: minutes(90) }));
    expect(result.priorityScore).toBeGreaterThanOrEqual(25);
  });

  it("adds +15 when pickup is between 120 and 360 minutes", () => {
    const result = svc.compute(input({ pickupWindowStart: minutes(200) }));
    expect(result.priorityScore).toBe(15);
  });

  it("adds +20 when load expires within 30 minutes", () => {
    const result = svc.compute(input({ expiresAt: minutes(20) }));
    expect(result.priorityScore).toBe(20);
  });

  it("adds +20 for BOOK_REQUESTED booking status", () => {
    const result = svc.compute(
      input({ bookingStatus: BookingStatus.BOOK_REQUESTED }),
    );
    expect(result.priorityScore).toBe(20);
  });

  it("adds +20 for NEGOTIATING booking status", () => {
    const result = svc.compute(
      input({ bookingStatus: BookingStatus.NEGOTIATING }),
    );
    expect(result.priorityScore).toBe(20);
  });

  it("adds +15 for REPLIED broker status", () => {
    const result = svc.compute(
      input({ brokerReplyStatus: BrokerReplyStatus.REPLIED }),
    );
    expect(result.priorityScore).toBe(15);
  });

  it("adds +10 for FOLLOW_UP_REQUIRED contact status", () => {
    const result = svc.compute(
      input({ contactStatus: ContactStatus.FOLLOW_UP_REQUIRED }),
    );
    expect(result.priorityScore).toBe(10);
  });

  it("computes CRITICAL bucket for high-urgency combination", () => {
    const result = svc.compute(
      input({
        pickupWindowStart: minutes(60),
        expiresAt: minutes(25),
        bookingStatus: BookingStatus.BOOK_REQUESTED,
        brokerReplyStatus: BrokerReplyStatus.REPLIED,
      }),
    );
    expect(result.priorityScore).toBeGreaterThanOrEqual(80);
    expect(result.priorityBucket).toBe(PriorityBucket.CRITICAL);
  });

  it("computes HIGH bucket for score 60-79", () => {
    const result = svc.compute(
      input({
        pickupWindowStart: minutes(60),
        bookingStatus: BookingStatus.BOOK_REQUESTED,
        brokerReplyStatus: BrokerReplyStatus.REPLIED,
      }),
    );
    expect(result.priorityScore).toBeGreaterThanOrEqual(60);
    expect(result.priorityBucket).toBe(PriorityBucket.HIGH);
  });

  it("caps score at 100", () => {
    const result = svc.compute(
      input({
        pickupWindowStart: minutes(60),
        expiresAt: minutes(25),
        bookingStatus: BookingStatus.BOOK_REQUESTED,
        brokerReplyStatus: BrokerReplyStatus.REPLIED,
        contactStatus: ContactStatus.FOLLOW_UP_REQUIRED,
        matchingScore: 100,
      }),
    );
    expect(result.priorityScore).toBeLessThanOrEqual(100);
  });

  it("adds matching bonus capped at 10 points", () => {
    const withBonus = svc.compute(input({ matchingScore: 100 }));
    const withoutBonus = svc.compute(input({ matchingScore: null }));
    expect(
      withBonus.priorityScore - withoutBonus.priorityScore,
    ).toBeLessThanOrEqual(10);
    expect(withBonus.priorityScore).toBeGreaterThan(0);
  });
});
