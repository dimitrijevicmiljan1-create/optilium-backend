import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { ActionPriorityController } from "./action-priority.controller";
import { BoardCaseCommandService } from "./services/board-case-command.service";
import { BoardReadService } from "./services/board-read.service";
import { BookFromRecommendationService } from "./services/book-from-recommendation.service";
import { CaseHistoryService } from "./services/case-history.service";
import { CaseInsightService } from "./services/case-insight.service";
import { CasePriorityService } from "./services/case-priority.service";

@Module({
  imports: [DatabaseModule],
  controllers: [ActionPriorityController],
  providers: [
    BoardReadService,
    BookFromRecommendationService,
    BoardCaseCommandService,
    CasePriorityService,
    CaseInsightService,
    CaseHistoryService,
  ],
})
export class ActionPriorityModule {}
