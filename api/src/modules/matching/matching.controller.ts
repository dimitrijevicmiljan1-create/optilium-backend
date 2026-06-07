import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiSecurity, ApiTags } from "@nestjs/swagger";
import { InternalIngestionGuard } from "../../common/guards/internal-ingestion.guard";
import { PrismaService } from "../../prisma/prisma.service";
import { MatchingRuntimeService } from "./runtime/matching-runtime.service";
import { RecommendationReadService } from "./services/recommendation-read.service";

@ApiTags("internal-matching")
@ApiSecurity("internal-ingestion")
@UseGuards(InternalIngestionGuard)
@Controller("internal/matching")
export class MatchingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly runtime: MatchingRuntimeService,
    private readonly read: RecommendationReadService,
  ) {}

  /**
   * POST /internal/matching/runtime/recompute-all
   * Without ?companySlug → processes ALL companies with active drivers.
   * With ?companySlug=xxx → processes only that company.
   */
  @Post("runtime/recompute-all")
  async recomputeAll(@Query("companySlug") companySlug?: string) {
    return this.runtime.recomputeAll(companySlug);
  }

  /**
   * POST /internal/matching/runtime/recompute-driver/:driverId?companySlug=xxx
   * companySlug is required — no silent fallback.
   */
  @Post("runtime/recompute-driver/:driverId")
  async recomputeDriver(
    @Param("driverId") driverId: string,
    @Query("companySlug") companySlug?: string,
  ) {
    if (!companySlug) {
      throw new BadRequestException("Query parameter companySlug is required");
    }
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company)
      throw new NotFoundException(`Company not found: ${companySlug}`);
    return this.runtime.recomputeDriver(driverId, company.id);
  }

  /** GET /internal/matching/runtime/status */
  @Get("runtime/status")
  status() {
    return this.runtime.getStatus();
  }

  /**
   * GET /internal/matching/drivers/:driverId/recommendations?companySlug=xxx
   * companySlug is required — no silent fallback.
   */
  @Get("drivers/:driverId/recommendations")
  async recommendations(
    @Param("driverId") driverId: string,
    @Query("companySlug") companySlug?: string,
  ) {
    if (!companySlug) {
      throw new BadRequestException("Query parameter companySlug is required");
    }
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company)
      throw new NotFoundException(`Company not found: ${companySlug}`);
    return this.read.getRecommendations(driverId, company.id);
  }

  /**
   * GET /internal/matching/drivers/:driverId/feasibility-debug?companySlug=xxx
   * companySlug is required — no silent fallback.
   */
  @Get("drivers/:driverId/feasibility-debug")
  async feasibilityDebug(
    @Param("driverId") driverId: string,
    @Query("companySlug") companySlug?: string,
  ) {
    if (!companySlug) {
      throw new BadRequestException("Query parameter companySlug is required");
    }
    const company = await this.prisma.company.findUnique({
      where: { slug: companySlug },
    });
    if (!company)
      throw new NotFoundException(`Company not found: ${companySlug}`);
    return this.read.getFeasibilityDebug(driverId, company.id);
  }
}
