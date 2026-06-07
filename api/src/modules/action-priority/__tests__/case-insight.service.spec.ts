import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
} from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import {
  CaseInsightService,
  InsightInput,
} from "../services/case-insight.service";

function minutes(n: number): Date {
  return new Date(Date.now() + n * 60_000);
}

function input(overrides: Partial<InsightInput> = {}): InsightInput {
  return {
    pickupWindowStart: null,
    expiresAt: null,
    rateUsd: new Decimal("1500"),
    ratePerMileUsd: new Decimal("2.50"),
    brokerRating: new Decimal("4.0"),
    contactStatus: ContactStatus.NOT_CONTACTED,
    brokerReplyStatus: BrokerReplyStatus.NONE,
    bookingStatus: BookingStatus.BOOK_REQUESTED,
    ...overrides,
  };
}

describe("CaseInsightService", () => {
  let svc: CaseInsightService;

  beforeEach(() => {
    svc = new CaseInsightService();
  });

  describe("rateDirection", () => {
    it("returns UP for pickup > 6h and good rate per mile", () => {
      const result = svc.compute(
        input({
          pickupWindowStart: minutes(400),
          ratePerMileUsd: new Decimal("2.60"),
        }),
      );
      expect(result.rateDirection).toBe("UP");
    });

    it("returns DOWN when load expires soon and pickup is very close", () => {
      const result = svc.compute(
        input({
          pickupWindowStart: minutes(30),
          expiresAt: minutes(50),
        }),
      );
      expect(result.rateDirection).toBe("DOWN");
    });

    it("returns FLAT for middle conditions", () => {
      const result = svc.compute(input());
      expect(result.rateDirection).toBe("FLAT");
    });
  });

  describe("bookingWindowLabel", () => {
    it("returns BOOK_NOW when pickup < 90 minutes", () => {
      const result = svc.compute(input({ pickupWindowStart: minutes(60) }));
      expect(result.bookingWindowLabel).toBe("BOOK_NOW");
    });

    it("returns BOOK_NOW when expiresAt < 45 minutes", () => {
      const result = svc.compute(
        input({ expiresAt: minutes(30), pickupWindowStart: minutes(200) }),
      );
      expect(result.bookingWindowLabel).toBe("BOOK_NOW");
    });

    it("returns THIS_HOUR when pickup between 90 and 180 minutes", () => {
      const result = svc.compute(input({ pickupWindowStart: minutes(120) }));
      expect(result.bookingWindowLabel).toBe("THIS_HOUR");
    });

    it("returns TODAY for wide pickup window", () => {
      const result = svc.compute(input({ pickupWindowStart: minutes(400) }));
      expect(result.bookingWindowLabel).toBe("TODAY");
    });
  });

  describe("rateIncreaseProbability", () => {
    it("returns HIGH for good broker and plenty of time", () => {
      const result = svc.compute(
        input({
          brokerRating: new Decimal("4.5"),
          pickupWindowStart: minutes(300),
        }),
      );
      expect(result.rateIncreaseProbability).toBe("HIGH");
    });

    it("returns LOW for poor broker", () => {
      const result = svc.compute(input({ brokerRating: new Decimal("3.0") }));
      expect(result.rateIncreaseProbability).toBe("LOW");
    });

    it("returns LOW when load expires very soon", () => {
      const result = svc.compute(input({ expiresAt: minutes(30) }));
      expect(result.rateIncreaseProbability).toBe("LOW");
    });
  });

  describe("negotiationRange", () => {
    it("computes narrow range for good broker and urgent pickup", () => {
      const result = svc.compute(
        input({
          rateUsd: new Decimal("1000"),
          brokerRating: new Decimal("4.5"),
          pickupWindowStart: minutes(60),
        }),
      );
      expect(result.negotiationMinUsd).toBeCloseTo(970, 0);
      expect(result.negotiationMaxUsd).toBeCloseTo(1030, 0);
    });

    it("computes wide range for poor broker and wide window", () => {
      const result = svc.compute(
        input({
          rateUsd: new Decimal("1000"),
          brokerRating: new Decimal("3.0"),
          pickupWindowStart: minutes(500),
        }),
      );
      expect(result.negotiationMinUsd).toBeCloseTo(900, 0);
      expect(result.negotiationMaxUsd).toBeCloseTo(1100, 0);
    });

    it("returns null range when rateUsd is null", () => {
      const result = svc.compute(input({ rateUsd: null }));
      expect(result.negotiationMinUsd).toBeNull();
      expect(result.negotiationMaxUsd).toBeNull();
    });
  });

  describe("recommendedAction", () => {
    it("returns CALL_BROKER when not contacted and book requested", () => {
      const result = svc.compute(
        input({
          contactStatus: ContactStatus.NOT_CONTACTED,
          bookingStatus: BookingStatus.BOOK_REQUESTED,
        }),
      );
      expect(result.recommendedAction).toBe("CALL_BROKER");
    });

    it("returns SEND_EMAIL when contact is pending", () => {
      const result = svc.compute(
        input({ contactStatus: ContactStatus.CONTACT_PENDING }),
      );
      expect(result.recommendedAction).toBe("SEND_EMAIL");
    });

    it("returns CONFIRM_BOOKING when broker replied", () => {
      const result = svc.compute(
        input({
          contactStatus: ContactStatus.CONTACTED,
          brokerReplyStatus: BrokerReplyStatus.REPLIED,
        }),
      );
      expect(result.recommendedAction).toBe("CONFIRM_BOOKING");
    });

    it("returns CONFIRM_BOOKING when WAITING_ON_CONFIRMATION", () => {
      const result = svc.compute(
        input({
          brokerReplyStatus: BrokerReplyStatus.WAITING_ON_CONFIRMATION,
        }),
      );
      expect(result.recommendedAction).toBe("CONFIRM_BOOKING");
    });

    it("returns FOLLOW_UP when WAITING_ON_RATE", () => {
      const result = svc.compute(
        input({
          contactStatus: ContactStatus.CONTACTED,
          brokerReplyStatus: BrokerReplyStatus.WAITING_ON_RATE,
        }),
      );
      expect(result.recommendedAction).toBe("FOLLOW_UP");
    });
  });
});
