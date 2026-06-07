import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import {
  BookingStatus,
  BrokerReplyStatus,
  CaseSource,
  ContactStatus,
  MarketStatus,
  PriorityBucket,
} from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { BookLoadCommandDto } from "../dto/book-load.command.dto";
import { BookFromRecommendationService } from "../services/book-from-recommendation.service";
import { CaseHistoryService } from "../services/case-history.service";
import { CaseInsightService } from "../services/case-insight.service";
import { CasePriorityService } from "../services/case-priority.service";

const COMPANY_ID = "company-1";
const USER_ID = "user-1";
const LOAD_ID = "load-1";
const DRIVER_ID = "driver-1";
const CASE_ID = "case-1";

type TestLoadRow = {
  id: string;
  companyId: string;
  marketStatus: MarketStatus;
  pickupWindowStart: Date;
  expiresAt: Date;
  rateUsd: string;
  ratePerMileUsd: string;
  broker: { rating: string };
};

function makeLoad(overrides: Partial<TestLoadRow> = {}): TestLoadRow {
  return {
    id: LOAD_ID,
    companyId: COMPANY_ID,
    marketStatus: MarketStatus.OPEN,
    pickupWindowStart: new Date(Date.now() + 4 * 3600_000),
    expiresAt: new Date(Date.now() + 5 * 3600_000),
    rateUsd: "1500",
    ratePerMileUsd: "2.50",
    broker: { rating: "4.0" },
    ...overrides,
  };
}

function makeDriver() {
  return { id: DRIVER_ID, companyId: COMPANY_ID };
}

type TestCaseRow = {
  id: string;
  companyId: string;
  loadId: string;
  driverId: string;
  dispatcherUserId: string;
  caseStatus: string;
  source: CaseSource;
  contactStatus: ContactStatus;
  brokerReplyStatus: BrokerReplyStatus;
  bookingStatus: BookingStatus;
  priorityScore: number;
  priorityBucket: PriorityBucket;
  priorityReason: string;
  recommendedAction: string;
  rateDirection: string;
  bookingWindowLabel: string;
  rateIncreaseProbability: string;
  negotiationMinUsd: string;
  negotiationMaxUsd: string;
  createdFromMode: string;
  createdFromRecommendationId: string | null;
  notes: string | null;
  contactAttemptsCount: number;
  lastContactAt: Date | null;
  lastBrokerReplyAt: Date | null;
  bookedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function makeCase(overrides: Partial<TestCaseRow> = {}): TestCaseRow {
  return {
    id: CASE_ID,
    companyId: COMPANY_ID,
    loadId: LOAD_ID,
    driverId: DRIVER_ID,
    dispatcherUserId: USER_ID,
    caseStatus: "ACTIVE",
    source: CaseSource.BOOK_FROM_RECOMMENDATION,
    contactStatus: ContactStatus.NOT_CONTACTED,
    brokerReplyStatus: BrokerReplyStatus.NONE,
    bookingStatus: BookingStatus.BOOK_REQUESTED,
    priorityScore: 20,
    priorityBucket: PriorityBucket.LOW,
    priorityReason: "active-booking",
    recommendedAction: "CALL_BROKER",
    rateDirection: "FLAT",
    bookingWindowLabel: "TODAY",
    rateIncreaseProbability: "MEDIUM",
    negotiationMinUsd: "1410",
    negotiationMaxUsd: "1590",
    createdFromMode: "SMART",
    createdFromRecommendationId: null,
    notes: null,
    contactAttemptsCount: 0,
    lastContactAt: null,
    lastBrokerReplyAt: null,
    bookedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}): PrismaService {
  return {
    load: {
      findFirst: jest.fn().mockResolvedValue(makeLoad()),
    },
    driver: {
      findFirst: jest.fn().mockResolvedValue(makeDriver()),
    },
    driverLoadRecommendation: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    loadNegotiationCase: {
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue(makeCase()),
    },
    loadNegotiationEvent: {
      create: jest.fn().mockResolvedValue({}),
    },
    ...(overrides as object),
  } as unknown as PrismaService;
}

function makeDto(
  overrides: Partial<BookLoadCommandDto> = {},
): BookLoadCommandDto {
  const dto = new BookLoadCommandDto();
  dto.driverId = DRIVER_ID;
  dto.loadId = LOAD_ID;
  dto.sourceMode = "SMART";
  dto.recommendationId = undefined;
  return Object.assign(dto, overrides);
}

function makeService(prisma: PrismaService) {
  const history = new CaseHistoryService(prisma);
  return new BookFromRecommendationService(
    prisma,
    new CasePriorityService(),
    new CaseInsightService(),
    history,
  );
}

describe("BookFromRecommendationService", () => {
  it("creates a new case with BOOK_REQUESTED status", async () => {
    const prisma = makePrisma();
    const svc = makeService(prisma);

    const result = await svc.execute(COMPANY_ID, USER_ID, makeDto());

    expect(
      (prisma.loadNegotiationCase.upsert as jest.Mock).mock.calls[0][0].create
        .bookingStatus,
    ).toBe(BookingStatus.BOOK_REQUESTED);
    expect(result.bookingStatus).toBe(BookingStatus.BOOK_REQUESTED);
  });

  it("creates case with NOT_CONTACTED contact status", async () => {
    const prisma = makePrisma();
    const svc = makeService(prisma);

    await svc.execute(COMPANY_ID, USER_ID, makeDto());

    const createArg = (prisma.loadNegotiationCase.upsert as jest.Mock).mock
      .calls[0][0].create;
    expect(createArg.contactStatus).toBe(ContactStatus.NOT_CONTACTED);
  });

  it("upserts — returns same caseId on second Book for same load", async () => {
    const existingCase = makeCase();
    const prisma = makePrisma({
      loadNegotiationCase: {
        findUnique: jest.fn().mockResolvedValue(existingCase),
        upsert: jest.fn().mockResolvedValue(existingCase),
      },
    });
    const svc = makeService(prisma);

    const result = await svc.execute(COMPANY_ID, USER_ID, makeDto());

    expect(result.id).toBe(CASE_ID);
    expect(
      prisma.loadNegotiationCase.upsert as jest.Mock,
    ).toHaveBeenCalledTimes(1);
  });

  it("throws 409 ConflictException when case is already BOOKED", async () => {
    const bookedCase = makeCase({ bookingStatus: BookingStatus.BOOKED });
    const prisma = makePrisma({
      loadNegotiationCase: {
        findUnique: jest.fn().mockResolvedValue(bookedCase),
        upsert: jest.fn(),
      },
    });
    const svc = makeService(prisma);

    await expect(svc.execute(COMPANY_ID, USER_ID, makeDto())).rejects.toThrow(
      ConflictException,
    );
    expect(
      prisma.loadNegotiationCase.upsert as jest.Mock,
    ).not.toHaveBeenCalled();
  });

  it("throws NotFoundException when load does not belong to company", async () => {
    const prisma = makePrisma({
      load: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    const svc = makeService(prisma);

    await expect(svc.execute(COMPANY_ID, USER_ID, makeDto())).rejects.toThrow(
      NotFoundException,
    );
  });

  it("throws NotFoundException when driver does not belong to company", async () => {
    const prisma = makePrisma({
      driver: { findFirst: jest.fn().mockResolvedValue(null) },
    });
    const svc = makeService(prisma);

    await expect(svc.execute(COMPANY_ID, USER_ID, makeDto())).rejects.toThrow(
      NotFoundException,
    );
  });

  it("throws BadRequestException when load is not OPEN", async () => {
    const prisma = makePrisma({
      load: {
        findFirst: jest
          .fn()
          .mockResolvedValue(makeLoad({ marketStatus: MarketStatus.EXPIRED })),
      },
    });
    const svc = makeService(prisma);

    await expect(svc.execute(COMPANY_ID, USER_ID, makeDto())).rejects.toThrow(
      BadRequestException,
    );
  });

  it("throws BadRequestException when recommendation is expired", async () => {
    const expiredRec = {
      id: "rec-1",
      expiresAt: new Date(Date.now() - 60_000),
      totalScore: "75",
    };
    const prisma = makePrisma({
      driverLoadRecommendation: {
        findFirst: jest.fn().mockResolvedValue(expiredRec),
      },
    });
    const svc = makeService(prisma);

    await expect(
      svc.execute(COMPANY_ID, USER_ID, makeDto({ recommendationId: "rec-1" })),
    ).rejects.toThrow(BadRequestException);
  });

  it("writes BOOK_CLICKED event to history", async () => {
    const prisma = makePrisma();
    const svc = makeService(prisma);

    await svc.execute(COMPANY_ID, USER_ID, makeDto());

    expect(
      prisma.loadNegotiationEvent.create as jest.Mock,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ eventType: "BOOK_CLICKED" }),
      }),
    );
  });

  it("writes BOOK_AND_CONTACT_CLICKED event when source is BOOK_AND_CONTACT", async () => {
    const prisma = makePrisma();
    const svc = makeService(prisma);

    await svc.execute(
      COMPANY_ID,
      USER_ID,
      makeDto(),
      CaseSource.BOOK_AND_CONTACT_FROM_RECOMMENDATION,
    );

    expect(
      prisma.loadNegotiationEvent.create as jest.Mock,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: "BOOK_AND_CONTACT_CLICKED",
        }),
      }),
    );
  });

  it("companyId in upsert always comes from the parameter, not body", async () => {
    const prisma = makePrisma();
    const svc = makeService(prisma);

    await svc.execute("tenant-x", USER_ID, makeDto());

    const upsertCall = (prisma.loadNegotiationCase.upsert as jest.Mock).mock
      .calls[0][0];
    expect(upsertCall.create.companyId).toBe("tenant-x");
    expect(upsertCall.where.unique_active_case_per_tenant_load.companyId).toBe(
      "tenant-x",
    );
  });
});
