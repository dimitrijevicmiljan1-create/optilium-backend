import { Module } from "@nestjs/common";
import { MatchingController } from "./matching.controller";
import { DriverAvailabilityProjectionService } from "./projection/driver-availability-projection.service";
import { LoadFeasibilityService } from "./feasibility/load-feasibility.service";
import { RecommendationScoringService } from "./scoring/recommendation-scoring.service";
import { CandidateSelectionService } from "./services/candidate-selection.service";
import { RecommendationPersistenceService } from "./services/recommendation-persistence.service";
import { RecommendationReadService } from "./services/recommendation-read.service";
import { MatchingRuntimeService } from "./runtime/matching-runtime.service";
import { MatchingScheduler } from "./runtime/matching.scheduler";

@Module({
  controllers: [MatchingController],
  providers: [
    DriverAvailabilityProjectionService,
    LoadFeasibilityService,
    RecommendationScoringService,
    CandidateSelectionService,
    RecommendationPersistenceService,
    RecommendationReadService,
    MatchingRuntimeService,
    MatchingScheduler,
  ],
  exports: [RecommendationReadService, MatchingRuntimeService],
})
export class MatchingModule {}
