import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { CommandCenterController } from "./command-center.controller";
import { DriverDetailsService } from "./services/driver-details.service";
import { DriverListService } from "./services/driver-list.service";
import { EarningsSummaryService } from "./services/earnings-summary.service";
import { EldOverviewService } from "./services/eld-overview.service";
import { RecommendationService } from "./services/recommendation.service";

@Module({
  imports: [DatabaseModule],
  controllers: [CommandCenterController],
  providers: [
    EldOverviewService,
    DriverListService,
    DriverDetailsService,
    RecommendationService,
    EarningsSummaryService,
  ],
})
export class CommandCenterModule {}
