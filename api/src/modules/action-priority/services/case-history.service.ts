import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";

@Injectable()
export class CaseHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    caseId: string,
    companyId: string,
    eventType: string,
    actorUserId: string | null,
    payload?: Record<string, unknown>,
  ): Promise<void> {
    const payloadJson: Prisma.InputJsonValue | undefined =
      payload !== undefined ? (payload as Prisma.InputJsonValue) : undefined;
    await this.prisma.loadNegotiationEvent.create({
      data: {
        caseId,
        companyId,
        actorUserId,
        eventType,
        payloadJson,
      },
    });
  }

  async getLast(caseId: string, limit = 20) {
    return this.prisma.loadNegotiationEvent.findMany({
      where: { caseId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }
}
