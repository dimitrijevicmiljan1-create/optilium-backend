import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  FakeEldRuntimePhase,
  FakeEldRuntimeStatus,
  Prisma,
} from "@prisma/client";
import { PrismaService } from "../../../prisma/prisma.service";
import { TenantPrismaService } from "../../../common/infrastructure/tenant-prisma.service";
import { DEMO_DRIVER_SCENARIOS } from "../scenarios/demo-driver-scenarios";
import { phaseToDuty, scenarioLegPhaseToEnum } from "../fake-eld-phase.util";
import { haversineMiles } from "./telemetry-math";
import { HosCalculatorService } from "./hos-calculator.service";
import { FakeEldIngestionEmitterService } from "./fake-eld-ingestion-emitter.service";

@Injectable()
export class FakeEldBootstrapService {
  private readonly logger = new Logger(FakeEldBootstrapService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantPrisma: TenantPrismaService,
    private readonly emitter: FakeEldIngestionEmitterService,
    private readonly hos: HosCalculatorService,
  ) {}

  async bootstrap(
    companySlug: string,
    resetExisting: boolean,
  ): Promise<{ created: number; skipped: number }> {
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) {
      throw new NotFoundException("Company not found");
    }

    let created = 0;
    let skipped = 0;
    const newlyCreatedDriverIds = new Set<string>();

    for (const scenario of DEMO_DRIVER_SCENARIOS) {
      if (scenario.companySlug !== companySlug) continue;

      const outcome = await this.tenantPrisma.withCompanyIdTransaction(
        company.id,
        async (tx) => {
          const driver = await tx.driver.findFirst({
            where: { companyId: company.id, email: scenario.driverSeedEmail },
          });
          const trip = await tx.trip.findFirst({
            where: { companyId: company.id, externalRef: scenario.tripSeedRef },
          });
          if (!driver || !trip) {
            this.logger.warn(
              `Bootstrap skip scenario=${scenario.scenarioKey}: driver or trip missing`,
            );
            return "skip" as const;
          }
          if (!driver.externalRef) {
            this.logger.warn(
              `Bootstrap skip scenario=${scenario.scenarioKey}: driver.externalRef not set`,
            );
            return "skip" as const;
          }

          const existing = await tx.fakeEldRuntimeState.findFirst({
            where: { driverId: driver.id },
          });
          if (existing && !resetExisting) {
            return "skip" as const;
          }
          if (existing && resetExisting) {
            await tx.fakeEldRuntimeState.delete({ where: { id: existing.id } });
          }

          const leg0 = scenario.legs[0];
          const phase = scenarioLegPhaseToEnum(leg0.phase);
          const mobile =
            phase === FakeEldRuntimePhase.TO_PICKUP ||
            phase === FakeEldRuntimePhase.TO_DELIVERY;
          const speedMph = mobile ? leg0.avgSpeedMph : 0;
          const remaining = mobile
            ? haversineMiles(
                leg0.startLat,
                leg0.startLng,
                leg0.endLat,
                leg0.endLng,
              )
            : 0;
          let etaAt: Date | null = null;
          let etaMinutes: number | null = null;
          if (mobile && speedMph > 0 && remaining > 0) {
            etaMinutes = Math.ceil((remaining / speedMph) * 60);
            etaAt = new Date(Date.now() + etaMinutes * 60_000);
          }

          await tx.fakeEldRuntimeState.create({
            data: {
              companyId: company.id,
              driverId: driver.id,
              tripId: trip.id,
              scenarioKey: scenario.scenarioKey,
              status: FakeEldRuntimeStatus.BOOTSTRAPPED,
              phase,
              legIndex: 0,
              legStartedAt: new Date(),
              currentLat: new Prisma.Decimal(String(leg0.startLat)),
              currentLng: new Prisma.Decimal(String(leg0.startLng)),
              targetLat: new Prisma.Decimal(String(leg0.endLat)),
              targetLng: new Prisma.Decimal(String(leg0.endLng)),
              currentCity: leg0.startLabel,
              targetLabel: leg0.endLabel,
              speedMph,
              remainingMiles: new Prisma.Decimal(String(remaining)),
              etaAt,
              lastTickAt: new Date(),
              driveMinutesRemaining: scenario.startDriveMinutesRemaining,
              shiftMinutesRemaining: scenario.startShiftMinutesRemaining,
              breakMinutesRemaining: scenario.startBreakMinutesRemaining,
              breakAccumulatorMinutes: 0,
              offDutyAccumulatorMinutes: 0,
            },
          });
          return "created" as const;
        },
      );

      if (outcome === "created") {
        created += 1;
        const d = await this.prisma.driver.findFirst({
          where: { companyId: company.id, email: scenario.driverSeedEmail },
        });
        if (d) newlyCreatedDriverIds.add(d.id);
      } else {
        skipped += 1;
      }
    }

    if (newlyCreatedDriverIds.size > 0) {
      const states = await this.prisma.fakeEldRuntimeState.findMany({
        where: {
          companyId: company.id,
          driverId: { in: [...newlyCreatedDriverIds] },
        },
      });
      for (const st of states) {
        const driver = await this.prisma.driver.findUnique({
          where: { id: st.driverId },
        });
        const trip = st.tripId
          ? await this.prisma.trip.findUnique({ where: { id: st.tripId } })
          : null;
        if (!driver?.externalRef) continue;

        const hos0 = this.hos.applyDelta(phaseToDuty(st.phase), 0, {
          driveMinutesRemaining: st.driveMinutesRemaining,
          shiftMinutesRemaining: st.shiftMinutesRemaining,
          breakMinutesRemaining: st.breakMinutesRemaining,
          breakAccumulatorMinutes: st.breakAccumulatorMinutes,
          offDutyAccumulatorMinutes: st.offDutyAccumulatorMinutes,
        });

        const lat = st.currentLat.toNumber();
        const lng = st.currentLng.toNumber();
        const rem = st.remainingMiles.toNumber();
        let etaMin: number | null = null;
        if (st.speedMph > 0 && rem > 0) {
          etaMin = Math.ceil((rem / st.speedMph) * 60);
        }

        const now = new Date();
        await this.emitter.emitDriverLocation({
          companySlug: company.slug,
          driverExternalId: driver.externalRef,
          tripExternalRef: trip?.externalRef ?? null,
          occurredAt: now,
          lat,
          lng,
          city: st.currentCity,
          stateCode: null,
          speedMph: st.speedMph,
          remainingMiles: rem,
          etaMinutes: etaMin,
          runtimePhase: st.phase,
          dutyStatus: phaseToDuty(st.phase),
        });

        await this.emitter.emitEldSnapshot({
          companySlug: company.slug,
          driverExternalId: driver.externalRef,
          tripExternalRef: trip?.externalRef ?? null,
          occurredAt: now,
          dutyStatus: phaseToDuty(st.phase),
          driveMinutesRemaining: Math.round(hos0.driveMinutesRemaining),
          shiftMinutesRemaining: Math.round(hos0.shiftMinutesRemaining),
          breakMinutesRemaining: Math.round(hos0.breakMinutesRemaining),
          alertCodes: hos0.alertCodes,
          runtimePhase: st.phase,
        });
      }
    }

    return { created, skipped };
  }

  async resetRuntime(
    companySlug: string,
    hardReset: boolean,
  ): Promise<{ created: number; skipped: number }> {
    void hardReset;
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company) {
      throw new NotFoundException("Company not found");
    }
    await this.tenantPrisma.withCompanyIdTransaction(company.id, async (tx) => {
      await tx.fakeEldRuntimeState.deleteMany({
        where: { companyId: company.id },
      });
    });
    return this.bootstrap(companySlug, false);
  }
}
