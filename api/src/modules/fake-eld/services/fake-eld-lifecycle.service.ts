import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { FakeEldRuntimeStatus } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { TenantPrismaService } from "../../../common/infrastructure/tenant-prisma.service";

@Injectable()
export class FakeEldLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
  ) {}

  async start(companySlug: string): Promise<{ updated: number }> {
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) throw new NotFoundException("Company not found");

    const total = await this.prisma.fakeEldRuntimeState.count({
      where: { companyId: company.id },
    });
    if (total === 0) {
      throw new ConflictException("bootstrap_required");
    }

    const res = await this.tenantPrisma.withCompanyIdTransaction(
      company.id,
      async (tx) =>
        tx.fakeEldRuntimeState.updateMany({
          where: {
            companyId: company.id,
            status: {
              in: [
                FakeEldRuntimeStatus.BOOTSTRAPPED,
                FakeEldRuntimeStatus.PAUSED,
              ],
            },
          },
          data: { status: FakeEldRuntimeStatus.RUNNING },
        }),
    );
    return { updated: res.count };
  }

  async pause(companySlug: string): Promise<{ updated: number }> {
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) throw new NotFoundException("Company not found");

    const res = await this.tenantPrisma.withCompanyIdTransaction(
      company.id,
      async (tx) =>
        tx.fakeEldRuntimeState.updateMany({
          where: {
            companyId: company.id,
            status: FakeEldRuntimeStatus.RUNNING,
          },
          data: { status: FakeEldRuntimeStatus.PAUSED },
        }),
    );
    return { updated: res.count };
  }

  async status(companySlug: string): Promise<{
    companySlug: string;
    totalDrivers: number;
    runningDrivers: number;
    pausedDrivers: number;
    bootstrappedDrivers: number;
    completedDrivers: number;
    failedDrivers: number;
    lastTickAt: string | null;
    locationCurrentCount: number;
    snapshotCurrentCount: number;
  }> {
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) throw new NotFoundException("Company not found");

    const rows = await this.prisma.fakeEldRuntimeState.findMany({
      where: { companyId: company.id },
    });
    const count = (s: FakeEldRuntimeStatus) =>
      rows.filter((r) => r.status === s).length;

    let last: Date | null = null;
    for (const r of rows) {
      if (!last || r.lastTickAt > last) last = r.lastTickAt;
    }

    const [locationCurrentCount, snapshotCurrentCount] = await Promise.all([
      this.prisma.driverLocation.count({
        where: { companyId: company.id, isCurrent: true },
      }),
      this.prisma.eldSnapshot.count({
        where: { companyId: company.id, isCurrent: true },
      }),
    ]);

    return {
      companySlug,
      totalDrivers: rows.length,
      runningDrivers: count(FakeEldRuntimeStatus.RUNNING),
      pausedDrivers: count(FakeEldRuntimeStatus.PAUSED),
      bootstrappedDrivers: count(FakeEldRuntimeStatus.BOOTSTRAPPED),
      completedDrivers: count(FakeEldRuntimeStatus.COMPLETED),
      failedDrivers: count(FakeEldRuntimeStatus.FAILED),
      lastTickAt: last ? last.toISOString() : null,
      locationCurrentCount,
      snapshotCurrentCount,
    };
  }
}
