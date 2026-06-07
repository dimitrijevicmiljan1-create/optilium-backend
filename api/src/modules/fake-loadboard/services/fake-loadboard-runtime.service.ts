import { Injectable, Logger } from "@nestjs/common";
import type { FakeLoadboardRuntimeState } from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { FakeLoadboardStateService } from "../runtime/fake-loadboard-state.service";
import { LoadMarketGeneratorService } from "./load-market-generator.service";

@Injectable()
export class FakeLoadboardRuntimeService {
  private readonly logger = new Logger(FakeLoadboardRuntimeService.name);

  constructor(
    private readonly state: FakeLoadboardStateService,
    private readonly generator: LoadMarketGeneratorService,
    private readonly prisma: PrismaService,
  ) {}

  async bootstrap(
    companySlug: string,
  ): Promise<{ runtimeKey: string; cycleStats: { generated: number } }> {
    const runtimeState = await this.state.getOrCreate(companySlug);
    this.logger.log(
      `Bootstrap for ${companySlug}: runtimeKey=${runtimeState.runtimeKey}`,
    );

    await this.state.recordCycleStart(companySlug);
    const cycleStats = await this.generator.runCycle(companySlug);
    await this.state.recordCycleResult(companySlug, cycleStats);

    return {
      runtimeKey: runtimeState.runtimeKey,
      cycleStats: { generated: cycleStats.generated },
    };
  }

  async start(companySlug: string): Promise<FakeLoadboardRuntimeState> {
    await this.state.getOrCreate(companySlug);
    const updated = await this.state.setPaused(companySlug, false);
    this.logger.log(`Runtime started for ${companySlug}`);
    return updated;
  }

  async pause(companySlug: string): Promise<FakeLoadboardRuntimeState> {
    const updated = await this.state.setPaused(companySlug, true);
    this.logger.log(`Runtime paused for ${companySlug}`);
    return updated;
  }

  async reset(
    companySlug: string,
    clearLoads = false,
  ): Promise<{ deleted: boolean }> {
    if (clearLoads) {
      await this.prisma.load.deleteMany({
        where: {
          sourceSystem: "fake-loadboard",
          company: { slug: companySlug },
        },
      });
    }
    await this.state.delete(companySlug);
    this.logger.log(
      `Runtime reset for ${companySlug} (clearLoads=${clearLoads})`,
    );
    return { deleted: true };
  }

  async cycleNow(companySlug: string): Promise<{
    generated: number;
    inserted: number;
    updated: number;
    dedup: number;
  }> {
    await this.state.getOrCreate(companySlug);
    await this.state.recordCycleStart(companySlug);
    const stats = await this.generator.runCycle(companySlug);
    await this.state.recordCycleResult(companySlug, stats);
    return stats;
  }

  async status(companySlug: string): Promise<FakeLoadboardRuntimeState | null> {
    return this.state.get(companySlug);
  }

  async recentListings(companySlug: string, limit = 20): Promise<unknown[]> {
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) return [];
    return this.prisma.load.findMany({
      where: { companyId: company.id, sourceSystem: "fake-loadboard" },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { broker: true },
    });
  }
}
