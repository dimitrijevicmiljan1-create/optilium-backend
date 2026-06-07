import { Injectable, Logger } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import {
  FakeEldRuntimePhase,
  FakeEldRuntimeStatus,
  Prisma,
  type FakeEldRuntimeState,
} from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { TenantPrismaService } from "../../../common/infrastructure/tenant-prisma.service";
import { DEMO_SCENARIOS_BY_KEY } from "../scenarios/demo-driver-scenarios";
import type { DemoDriverScenario } from "../scenarios/demo-driver-scenarios";
import { phaseToDuty, scenarioLegPhaseToEnum } from "../fake-eld-phase.util";
import { TelemetrySimulatorService } from "./telemetry-simulator.service";
import { HosCalculatorService } from "./hos-calculator.service";
import { FakeEldIngestionEmitterService } from "./fake-eld-ingestion-emitter.service";
import { FakeEldTickLockService } from "./fake-eld-tick-lock.service";
import { haversineMiles } from "./telemetry-math";

@Injectable()
export class FakeEldRuntimeOrchestratorService {
  private readonly logger = new Logger(FakeEldRuntimeOrchestratorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly tickLock: FakeEldTickLockService,
    private readonly simulator: TelemetrySimulatorService,
    private readonly hos: HosCalculatorService,
    private readonly emitter: FakeEldIngestionEmitterService,
  ) {}

  @Interval(30_000)
  async onTick(): Promise<void> {
    const got = await this.tickLock.tryAcquireTickLock();
    if (!got) {
      this.logger.log("skipped_due_to_lock");
      return;
    }

    const now = new Date();
    const running = await this.prisma.fakeEldRuntimeState.findMany({
      where: { status: FakeEldRuntimeStatus.RUNNING },
    });

    for (const state of running) {
      try {
        await this.processOne(state, now);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        this.logger.error(
          `Fake ELD tick failed driverId=${state.driverId}: ${msg}`,
        );
        await this.prisma.fakeEldRuntimeState.update({
          where: { id: state.id },
          data: {
            status: FakeEldRuntimeStatus.FAILED,
            metadata: { error: msg } as Prisma.InputJsonValue,
          },
        });
      }
    }
  }

  private advanceLegState(
    state: { legIndex: number; currentCity: string | null },
    scenario: DemoDriverScenario,
  ): {
    legIndex: number;
    phase: FakeEldRuntimePhase;
    currentLat: Prisma.Decimal;
    currentLng: Prisma.Decimal;
    targetLat: Prisma.Decimal | null;
    targetLng: Prisma.Decimal | null;
    speedMph: number;
    remainingMiles: Prisma.Decimal;
    currentCity: string | null;
    targetLabel: string | null;
    legStartedAt: Date;
    etaAt: Date | null;
    status?: FakeEldRuntimeStatus;
  } {
    const nextIdx = state.legIndex + 1;
    if (nextIdx >= scenario.legs.length) {
      return {
        legIndex: nextIdx,
        phase: FakeEldRuntimePhase.IDLE,
        currentLat: new Prisma.Decimal(String(scenario.legs.at(-1)!.endLat)),
        currentLng: new Prisma.Decimal(String(scenario.legs.at(-1)!.endLng)),
        targetLat: null,
        targetLng: null,
        speedMph: 0,
        remainingMiles: new Prisma.Decimal(0),
        currentCity: state.currentCity,
        targetLabel: null,
        legStartedAt: new Date(),
        etaAt: null,
        status: FakeEldRuntimeStatus.COMPLETED,
      };
    }
    const leg = scenario.legs[nextIdx];
    const phase = scenarioLegPhaseToEnum(leg.phase);
    const mobile =
      phase === FakeEldRuntimePhase.TO_PICKUP ||
      phase === FakeEldRuntimePhase.TO_DELIVERY;
    const speedMph = mobile ? leg.avgSpeedMph : 0;
    const rem = mobile
      ? haversineMiles(leg.startLat, leg.startLng, leg.endLat, leg.endLng)
      : 0;
    let etaAt: Date | null = null;
    if (mobile && speedMph > 0 && rem > 0) {
      const etaMin = Math.ceil((rem / speedMph) * 60);
      etaAt = new Date(Date.now() + etaMin * 60_000);
    }
    return {
      legIndex: nextIdx,
      phase,
      currentLat: new Prisma.Decimal(String(leg.startLat)),
      currentLng: new Prisma.Decimal(String(leg.startLng)),
      targetLat: new Prisma.Decimal(String(leg.endLat)),
      targetLng: new Prisma.Decimal(String(leg.endLng)),
      speedMph,
      remainingMiles: new Prisma.Decimal(String(rem)),
      currentCity: leg.startLabel,
      targetLabel: leg.endLabel,
      legStartedAt: new Date(),
      etaAt,
    };
  }

  private async processOne(
    state: FakeEldRuntimeState,
    now: Date,
  ): Promise<void> {
    const scenario = DEMO_SCENARIOS_BY_KEY[state.scenarioKey];
    if (!scenario) {
      throw new Error(`Unknown scenarioKey=${state.scenarioKey}`);
    }

    const company = await this.prisma.company.findUnique({
      where: { id: state.companyId },
    });
    const driver = await this.prisma.driver.findUnique({
      where: { id: state.driverId },
    });
    if (!company || !driver?.externalRef) {
      throw new Error("Company or driver.externalRef missing");
    }

    const trip = state.tripId
      ? await this.prisma.trip.findUnique({ where: { id: state.tripId } })
      : null;

    let deltaSeconds = (now.getTime() - state.lastTickAt.getTime()) / 1000;
    deltaSeconds = Math.min(300, Math.max(0, deltaSeconds));

    const leg = scenario.legs[state.legIndex];
    if (!leg) {
      await this.tenantPrisma.withCompanyIdTransaction(
        state.companyId,
        async (tx) => {
          await tx.fakeEldRuntimeState.update({
            where: { id: state.id },
            data: {
              status: FakeEldRuntimeStatus.COMPLETED,
              phase: FakeEldRuntimePhase.IDLE,
              lastTickAt: now,
            },
          });
        },
      );
      return;
    }

    const startPhase = state.phase;

    const sim = this.simulator.step({
      phase: state.phase,
      currentLat: state.currentLat.toNumber(),
      currentLng: state.currentLng.toNumber(),
      targetLat: state.targetLat?.toNumber() ?? null,
      targetLng: state.targetLng?.toNumber() ?? null,
      speedMph: state.speedMph,
      remainingMiles: state.remainingMiles.toNumber(),
      legStartedAt: state.legStartedAt,
      leg,
      now,
      deltaSeconds,
    });

    const hos = this.hos.applyDelta(phaseToDuty(startPhase), deltaSeconds, {
      driveMinutesRemaining: state.driveMinutesRemaining,
      shiftMinutesRemaining: state.shiftMinutesRemaining,
      breakMinutesRemaining: state.breakMinutesRemaining,
      breakAccumulatorMinutes: state.breakAccumulatorMinutes,
      offDutyAccumulatorMinutes: state.offDutyAccumulatorMinutes,
    });

    let patch: Prisma.FakeEldRuntimeStateUpdateInput = {
      lastTickAt: now,
      driveMinutesRemaining: Math.round(hos.driveMinutesRemaining),
      shiftMinutesRemaining: Math.round(hos.shiftMinutesRemaining),
      breakMinutesRemaining: Math.round(hos.breakMinutesRemaining),
      breakAccumulatorMinutes: Math.round(hos.breakAccumulatorMinutes),
      offDutyAccumulatorMinutes: Math.round(hos.offDutyAccumulatorMinutes),
    };

    if (!sim.legCompleted) {
      patch.currentLat = new Prisma.Decimal(String(sim.currentLat));
      patch.currentLng = new Prisma.Decimal(String(sim.currentLng));
      patch.speedMph = sim.speedMph;
      patch.remainingMiles = new Prisma.Decimal(String(sim.remainingMiles));
      patch.etaAt = sim.etaAt;
    } else {
      const adv = this.advanceLegState(state, scenario);
      patch = {
        ...patch,
        legIndex: adv.legIndex,
        phase: adv.phase,
        currentLat: adv.currentLat,
        currentLng: adv.currentLng,
        targetLat: adv.targetLat,
        targetLng: adv.targetLng,
        speedMph: adv.speedMph,
        remainingMiles: adv.remainingMiles,
        currentCity: adv.currentCity,
        targetLabel: adv.targetLabel,
        legStartedAt: adv.legStartedAt,
        etaAt: adv.etaAt,
        ...(adv.status ? { status: adv.status } : {}),
      };
    }

    await this.emitter.emitDriverLocation({
      companySlug: company.slug,
      driverExternalId: driver.externalRef,
      tripExternalRef: trip?.externalRef ?? null,
      occurredAt: now,
      lat: sim.currentLat,
      lng: sim.currentLng,
      city: state.currentCity,
      stateCode: null,
      speedMph: sim.speedMph,
      remainingMiles: sim.remainingMiles,
      etaMinutes: sim.etaMinutes,
      runtimePhase: startPhase,
      dutyStatus: phaseToDuty(startPhase),
    });

    await this.emitter.emitEldSnapshot({
      companySlug: company.slug,
      driverExternalId: driver.externalRef,
      tripExternalRef: trip?.externalRef ?? null,
      occurredAt: now,
      dutyStatus: phaseToDuty(startPhase),
      driveMinutesRemaining: Math.round(hos.driveMinutesRemaining),
      shiftMinutesRemaining: Math.round(hos.shiftMinutesRemaining),
      breakMinutesRemaining: Math.round(hos.breakMinutesRemaining),
      alertCodes: hos.alertCodes,
      runtimePhase: startPhase,
    });

    await this.tenantPrisma.withCompanyIdTransaction(
      state.companyId,
      async (tx) => {
        await tx.fakeEldRuntimeState.update({
          where: { id: state.id },
          data: patch,
        });
      },
    );
  }
}
