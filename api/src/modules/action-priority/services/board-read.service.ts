import { Injectable, NotFoundException } from "@nestjs/common";
import { BoardCaseStatus, Prisma } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { BoardListQueryDto } from "../dto/board-list.query.dto";
import { mapToBoardDetail, mapToBoardRow } from "../mappers/board-row.mapper";
import { CaseHistoryService } from "./case-history.service";

@Injectable()
export class BoardReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly history: CaseHistoryService,
  ) {}

  async list(companyId: string, query: BoardListQueryDto) {
    const {
      search,
      contactStatus,
      brokerReplyStatus,
      bookingStatus,
      dispatcherUserId,
      priorityBucket,
      page,
      limit,
    } = query;

    const where: Prisma.LoadNegotiationCaseWhereInput = {
      companyId,
      caseStatus: BoardCaseStatus.ACTIVE,
      ...(contactStatus && { contactStatus }),
      ...(brokerReplyStatus && { brokerReplyStatus }),
      ...(bookingStatus && { bookingStatus }),
      ...(dispatcherUserId && { dispatcherUserId }),
      ...(priorityBucket && { priorityBucket }),
      ...(search
        ? {
            OR: [
              { load: { origin: { contains: search, mode: "insensitive" } } },
              {
                load: {
                  destination: { contains: search, mode: "insensitive" },
                },
              },
              {
                load: {
                  broker: { name: { contains: search, mode: "insensitive" } },
                },
              },
              {
                load: {
                  sourceListingId: { contains: search, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    };

    const [totalItems, cases] = await Promise.all([
      this.prisma.loadNegotiationCase.count({ where }),
      this.prisma.loadNegotiationCase.findMany({
        where,
        include: {
          load: { include: { broker: true } },
          driver: true,
          dispatcher: true,
        },
        orderBy: [
          { priorityScore: "desc" },
          { load: { pickupWindowStart: "asc" } },
          { updatedAt: "desc" },
        ],
        take: limit,
        skip: (page - 1) * limit,
      }),
    ]);

    return {
      items: cases.map(mapToBoardRow),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit),
      },
    };
  }

  async detail(caseId: string, companyId: string) {
    const boardCase = await this.prisma.loadNegotiationCase.findFirst({
      where: { id: caseId, companyId },
      include: {
        load: { include: { broker: true } },
        driver: true,
        dispatcher: true,
      },
    });

    if (!boardCase) throw new NotFoundException("Board case not found");

    const historyEvents = await this.history.getLast(caseId, 20);

    return mapToBoardDetail(boardCase, historyEvents);
  }
}
