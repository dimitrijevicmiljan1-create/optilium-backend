import { Injectable, Logger } from "@nestjs/common";
import type { FakeLoadboardRuntimeState } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";

export interface CycleStats {
  generated: number;
  inserted: number;
  updated: number;
  dedup: number;
}

@Injectable()
export class FakeLoadboardStateService {
  private readonly logger = new Logger(FakeLoadboardStateService.name);

  constructor(private readonly prisma: PrismaService) {}

  private runtimeKey(companySlug: string): string {
    return `fake-loadboard:${companySlug}`;
  }

  async getOrCreate(companySlug: string): Promise<FakeLoadboardRuntimeState> {
    const key = this.runtimeKey(companySlug);
    const existing = await this.prisma.fakeLoadboardRuntimeState.findUnique({
      where: { runtimeKey: key },
    });
    if (existing) return existing;

    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });

    return this.prisma.fakeLoadboardRuntimeState.create({
      data: {
        runtimeKey: key,
        companyId: company?.id ?? null,
        isEnabled: true,
        isPaused: false,
      },
    });
  }

  async setPaused(
    companySlug: string,
    paused: boolean,
  ): Promise<FakeLoadboardRuntimeState> {
    const key = this.runtimeKey(companySlug);
    return this.prisma.fakeLoadboardRuntimeState.update({
      where: { runtimeKey: key },
      data: { isPaused: paused },
    });
  }

  async recordCycleStart(companySlug: string): Promise<void> {
    const key = this.runtimeKey(companySlug);
    await this.prisma.fakeLoadboardRuntimeState.update({
      where: { runtimeKey: key },
      data: { lastCycleStartedAt: new Date() },
    });
  }

  async recordCycleResult(
    companySlug: string,
    stats: CycleStats,
  ): Promise<void> {
    const key = this.runtimeKey(companySlug);
    await this.prisma.fakeLoadboardRuntimeState.update({
      where: { runtimeKey: key },
      data: {
        lastCycleFinishedAt: new Date(),
        lastCycleGeneratedCount: stats.generated,
        lastCycleInsertedCount: stats.inserted,
        lastCycleUpdatedCount: stats.updated,
        lastCycleDedupCount: stats.dedup,
        lastError: null,
      },
    });
  }

  async setError(companySlug: string, error: string): Promise<void> {
    const key = this.runtimeKey(companySlug);
    try {
      await this.prisma.fakeLoadboardRuntimeState.update({
        where: { runtimeKey: key },
        data: { lastError: error },
      });
    } catch {
      this.logger.warn(`setError failed for ${companySlug}: ${error}`);
    }
  }

  async delete(companySlug: string): Promise<void> {
    const key = this.runtimeKey(companySlug);
    await this.prisma.fakeLoadboardRuntimeState.deleteMany({
      where: { runtimeKey: key },
    });
  }

  async get(companySlug: string): Promise<FakeLoadboardRuntimeState | null> {
    return this.prisma.fakeLoadboardRuntimeState.findUnique({
      where: { runtimeKey: this.runtimeKey(companySlug) },
    });
  }
}
