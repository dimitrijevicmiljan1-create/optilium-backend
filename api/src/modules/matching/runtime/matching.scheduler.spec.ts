import { ConfigService } from "@nestjs/config";
import { MatchingScheduler } from "./matching.scheduler";
import {
  AllRecomputeStats,
  MatchingRuntimeService,
} from "./matching-runtime.service";

function makeStats(slug: string, driversProcessed = 2): AllRecomputeStats {
  return {
    companySlug: slug,
    driversProcessed,
    totalCandidates: 6,
    totalPassed: 4,
    totalRejected: 2,
    smartInserted: 4,
    hotInserted: 4,
    durationMs: 30,
    lastRecomputeAt: new Date(),
  };
}

function makeConfig(enabled: string): ConfigService {
  return {
    get: (key: string) => (key === "MATCHING_ENABLED" ? enabled : undefined),
  } as unknown as ConfigService;
}

function makeRuntime(stats: AllRecomputeStats[]): MatchingRuntimeService {
  return {
    recomputeAll: jest.fn().mockResolvedValue(stats),
  } as unknown as MatchingRuntimeService;
}

describe("MatchingScheduler", () => {
  it("enabled flag is false until onModuleInit() is called", async () => {
    const runtime = makeRuntime([makeStats("alpha")]);
    const scheduler = new MatchingScheduler(makeConfig("true"), runtime);
    // intentionally skip onModuleInit()

    await scheduler.onTick();

    expect(runtime.recomputeAll).not.toHaveBeenCalled();
  });

  it("calls recomputeAll() once per tick with no slug — all-tenants mode", async () => {
    const runtime = makeRuntime([makeStats("alpha"), makeStats("beta")]);
    const scheduler = new MatchingScheduler(makeConfig("true"), runtime);
    await scheduler.onModuleInit();

    await scheduler.onTick();

    expect(runtime.recomputeAll).toHaveBeenCalledTimes(1);
    expect(runtime.recomputeAll).toHaveBeenCalledWith(); // no companySlug arg
  });

  it("tick completes processing two companies without error", async () => {
    const runtime = makeRuntime([makeStats("alpha", 3), makeStats("beta", 1)]);
    const scheduler = new MatchingScheduler(makeConfig("true"), runtime);
    await scheduler.onModuleInit();

    await expect(scheduler.onTick()).resolves.toBeUndefined();

    expect(runtime.recomputeAll).toHaveBeenCalledTimes(1);
  });

  it("skips recomputeAll() when MATCHING_ENABLED is false", async () => {
    const runtime = makeRuntime([]);
    const scheduler = new MatchingScheduler(makeConfig("false"), runtime);
    await scheduler.onModuleInit();

    await scheduler.onTick();

    expect(runtime.recomputeAll).not.toHaveBeenCalled();
  });

  it("skips recomputeAll() when MATCHING_ENABLED is 0", async () => {
    const runtime = makeRuntime([]);
    const scheduler = new MatchingScheduler(makeConfig("0"), runtime);
    await scheduler.onModuleInit();

    await scheduler.onTick();

    expect(runtime.recomputeAll).not.toHaveBeenCalled();
  });

  it("handles empty results without throwing", async () => {
    const runtime = makeRuntime([]);
    const scheduler = new MatchingScheduler(makeConfig("true"), runtime);
    await scheduler.onModuleInit();

    await expect(scheduler.onTick()).resolves.toBeUndefined();
    expect(runtime.recomputeAll).toHaveBeenCalledTimes(1);
  });

  it("handles recomputeAll() rejection without crashing", async () => {
    const runtime = {
      recomputeAll: jest.fn().mockRejectedValue(new Error("DB down")),
    } as unknown as MatchingRuntimeService;
    const scheduler = new MatchingScheduler(makeConfig("true"), runtime);
    await scheduler.onModuleInit();

    await expect(scheduler.onTick()).resolves.toBeUndefined();
  });
});
