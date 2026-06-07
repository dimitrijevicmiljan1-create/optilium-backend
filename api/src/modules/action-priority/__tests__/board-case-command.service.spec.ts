import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
  MarketStatus,
  PriorityBucket,
} from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { UpdateCaseStatusDto } from "../dto/update-case-status.dto";
import { BoardCaseCommandService } from "../services/board-case-command.service";
import { BookFromRecommendationService } from "../services/book-from-recommendation.service";
import { CaseHistoryService } from "../services/case-history.service";
import { CaseInsightService } from "../services/case-insight.service";
import { CasePriorityService } from "../services/case-priority.service";

const COMPANY_ID = "company-1";
const USER_ID = "user-1";
const CASE_ID = "case-1";
const LOAD_ID = "load-1";

type TestCaseRow = {
  id: string;
  companyId: string;
  loadId: string;
  driverId: string | null;
  contactStatus: ContactStatus;
  brokerReplyStatus: BrokerReplyStatus;
  bookingStatus: BookingStatus;
  priorityScore: number;
  priorityBucket: PriorityBucket;
  priorityReason: string;
  updatedAt: Date;
};

function makeCase(overrides: Partial<TestCaseRow> = {}): TestCaseRow {
  return {
    id: CASE_ID,
    companyId: COMPANY_ID,
    loadId: LOAD_ID,
    driverId: "driver-1",
    contactStatus: ContactStatus.NOT_CONTACTED,
    brokerReplyStatus: BrokerReplyStatus.NONE,
    bookingStatus: BookingStatus.BOOK_REQUESTED,
    priorityScore: 20,
    priorityBucket: PriorityBucket.LOW,
    priorityReason: "",
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeLoad() {
  return {
    id: LOAD_ID,
    pickupWindowStart: new Date(Date.now() + 4 * 3600_000),
    expiresAt: new Date(Date.now() + 5 * 3600_000),
    rateUsd: "1500",
    ratePerMileUsd: "2.50",
    broker: { rating: "4.0" },
    marketStatus: MarketStatus.OPEN,
  };
}

function makePrisma(overrides: Record<string, unknown> = {}): PrismaService {
  return {
    load: {
      findFirst: jest.fn().mockResolvedValue(makeLoad()),
      findUnique: jest.fn().mockResolvedValue(makeLoad()),
    },
    driver: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ id: "driver-1", companyId: COMPANY_ID }),
    },
    loadNegotiationCase: {
      findFirst: jest.fn().mockResolvedValue(makeCase()),
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn().mockResolvedValue(makeCase()),
      update: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ ...makeCase(), ...data }),
        ),
    },
    loadNegotiationEvent: {
      create: jest.fn().mockResolvedValue({}),
    },
    driverLoadRecommendation: {
      findFirst: jest.fn().mockResolvedValue(null),
    },
    ...(overrides as object),
  } as unknown as PrismaService;
}

function makeCommandService(prisma: PrismaService) {
  const history = new CaseHistoryService(prisma);
  const priority = new CasePriorityService();
  const insight = new CaseInsightService();
  const bookSvc = new BookFromRecommendationService(
    prisma,
    priority,
    insight,
    history,
  );
  return new BoardCaseCommandService(
    prisma,
    bookSvc,
    priority,
    insight,
    history,
  );
}

function makeStatusDto(
  overrides: Partial<UpdateCaseStatusDto> = {},
): UpdateCaseStatusDto {
  return Object.assign(new UpdateCaseStatusDto(), overrides);
}

describe("BoardCaseCommandService - updateStatus", () => {
  it("throws NotFoundException when case does not belong to company", async () => {
    const prisma = makePrisma({
      loadNegotiationCase: {
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
      },
    });
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(CASE_ID, COMPANY_ID, USER_ID, makeStatusDto()),
    ).rejects.toThrow(NotFoundException);
  });

  it("allows valid contact transition NOT_CONTACTED → CONTACT_PENDING", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(
        CASE_ID,
        COMPANY_ID,
        USER_ID,
        makeStatusDto({ contactStatus: ContactStatus.CONTACT_PENDING }),
      ),
    ).resolves.toBeDefined();
  });

  it("rejects invalid contact transition CONTACTED → NOT_CONTACTED", async () => {
    const prisma = makePrisma({
      loadNegotiationCase: {
        findFirst: jest
          .fn()
          .mockResolvedValue(
            makeCase({ contactStatus: ContactStatus.CONTACTED }),
          ),
        update: jest.fn(),
      },
    });
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(
        CASE_ID,
        COMPANY_ID,
        USER_ID,
        makeStatusDto({ contactStatus: ContactStatus.NOT_CONTACTED }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects invalid broker reply transition NONE → WAITING_ON_CONFIRMATION", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(
        CASE_ID,
        COMPANY_ID,
        USER_ID,
        makeStatusDto({
          brokerReplyStatus: BrokerReplyStatus.WAITING_ON_CONFIRMATION,
        }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("throws ConflictException when trying to change a BOOKED case", async () => {
    const prisma = makePrisma({
      loadNegotiationCase: {
        findFirst: jest
          .fn()
          .mockResolvedValue(makeCase({ bookingStatus: BookingStatus.BOOKED })),
        update: jest.fn(),
      },
    });
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(
        CASE_ID,
        COMPANY_ID,
        USER_ID,
        makeStatusDto({ bookingStatus: BookingStatus.NEGOTIATING }),
      ),
    ).rejects.toThrow(ConflictException);
  });

  it("allows valid booking transition BOOK_REQUESTED → NEGOTIATING", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(
        CASE_ID,
        COMPANY_ID,
        USER_ID,
        makeStatusDto({ bookingStatus: BookingStatus.NEGOTIATING }),
      ),
    ).resolves.toBeDefined();
  });

  it("allows BOOK_REQUESTED → LOST transition", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await expect(
      svc.updateStatus(
        CASE_ID,
        COMPANY_ID,
        USER_ID,
        makeStatusDto({ bookingStatus: BookingStatus.LOST }),
      ),
    ).resolves.toBeDefined();
  });

  it("writes STATUS_UPDATED event to history", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await svc.updateStatus(
      CASE_ID,
      COMPANY_ID,
      USER_ID,
      makeStatusDto({ contactStatus: ContactStatus.CONTACT_PENDING }),
    );

    expect(
      prisma.loadNegotiationEvent.create as jest.Mock,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ eventType: "STATUS_UPDATED" }),
      }),
    );
  });
});

describe("BoardCaseCommandService - recordContactAttempt", () => {
  it("increments contactAttemptsCount", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await svc.recordContactAttempt(CASE_ID, COMPANY_ID, USER_ID, {});

    const updateCall = (prisma.loadNegotiationCase.update as jest.Mock).mock
      .calls[0][0];
    expect(updateCall.data.contactAttemptsCount).toEqual({ increment: 1 });
  });

  it("transitions NOT_CONTACTED to CONTACT_PENDING on first attempt", async () => {
    const prisma = makePrisma();
    const svc = makeCommandService(prisma);

    await svc.recordContactAttempt(CASE_ID, COMPANY_ID, USER_ID, {});

    const updateCall = (prisma.loadNegotiationCase.update as jest.Mock).mock
      .calls[0][0];
    expect(updateCall.data.contactStatus).toBe(ContactStatus.CONTACT_PENDING);
  });

  it("does not change contactStatus if already CONTACTED", async () => {
    const prisma = makePrisma({
      loadNegotiationCase: {
        findFirst: jest
          .fn()
          .mockResolvedValue(
            makeCase({ contactStatus: ContactStatus.CONTACTED }),
          ),
        update: jest.fn().mockResolvedValue(makeCase()),
      },
    });
    const svc = makeCommandService(prisma);

    await svc.recordContactAttempt(CASE_ID, COMPANY_ID, USER_ID, {});

    const updateCall = (prisma.loadNegotiationCase.update as jest.Mock).mock
      .calls[0][0];
    expect(updateCall.data.contactStatus).toBe(ContactStatus.CONTACTED);
  });
});
