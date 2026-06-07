import { Injectable, UnauthorizedException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { getTenantContext } from "../context/tenant-context.storage";
import { PrismaService } from "../../prisma/prisma.service";

/**
 * Executes all tenant-scoped DB work inside a transaction that sets
 * `SET LOCAL optilium.company_id = '<uuid>'` so Postgres RLS policies can enforce isolation.
 */
@Injectable()
export class TenantPrismaService {
  constructor(private readonly prisma: PrismaService) {}

  async withRequestTenant<T>(
    fn: (tx: Prisma.TransactionClient, companyId: string) => Promise<T>,
  ): Promise<T> {
    const ctx = getTenantContext();
    const companyId = ctx?.companyId;
    if (!companyId) {
      throw new UnauthorizedException("Company context required");
    }
    return this.withCompanyId(companyId, fn);
  }

  /**
   * One committed transaction with tenant RLS context (`optilium.company_id`).
   * Use for short units of work (e.g. ingestion steps A/B/C) instead of one long transaction.
   */
  async withCompanyIdTransaction<T>(
    companyId: string,
    fn: (tx: Prisma.TransactionClient, companyId: string) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `select set_config('optilium.company_id', $1, true)`,
        companyId,
      );
      return await fn(tx, companyId);
    });
  }

  async withCompanyId<T>(
    companyId: string,
    fn: (tx: Prisma.TransactionClient, companyId: string) => Promise<T>,
  ): Promise<T> {
    return this.withCompanyIdTransaction(companyId, fn);
  }
}
