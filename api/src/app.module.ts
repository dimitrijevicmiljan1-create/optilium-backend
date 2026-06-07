import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { basename, join } from "path";
import { RedisStartupProbeService } from "./common/infrastructure/redis-startup-probe.service";
import { TenantContextInterceptor } from "./common/interceptors/tenant-context.interceptor";
import { RequestIdMiddleware } from "./common/middleware/request-id.middleware";
import { RequestTimerMiddleware } from "./common/middleware/request-timer.middleware";
import { validateEnv } from "./config/validate-env";
import { AuthModule } from "./modules/auth/auth.module";
import { CompaniesModule } from "./modules/companies/companies.module";
import { DatabaseModule } from "./modules/database/database.module";
import { HealthModule } from "./modules/health/health.module";
import { FakeEldModule } from "./modules/fake-eld/fake-eld.module";
import { FakeLoadboardModule } from "./modules/fake-loadboard/fake-loadboard.module";
import { IngestionModule } from "./modules/ingestion/ingestion.module";
import { CommandCenterModule } from "./modules/command-center/command-center.module";
import { MatchingModule } from "./modules/matching/matching.module";
import { ActionPriorityModule } from "./modules/action-priority/action-priority.module";
import { TenantsModule } from "./modules/tenants/tenants.module";
import { UsersModule } from "./modules/users/users.module";
import { DemoAutoSeedService } from "./modules/demo/demo-auto-seed.service";

/** Single repo-root `.env` when the app runs with cwd `api/`; cwd `.env` when started from repo root. */
function envFilePath(): string {
  const cwd = process.cwd();
  return basename(cwd) === "api" ? join(cwd, "..", ".env") : join(cwd, ".env");
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: envFilePath(),
    }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    AuthModule,
    UsersModule,
    CompaniesModule,
    TenantsModule,
    HealthModule,
    IngestionModule,
    FakeEldModule,
    FakeLoadboardModule,
    MatchingModule,
    CommandCenterModule,
    ActionPriorityModule,
  ],
  providers: [
    RedisStartupProbeService,
    DemoAutoSeedService,
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantContextInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, RequestTimerMiddleware).forRoutes("*");
  }
}
