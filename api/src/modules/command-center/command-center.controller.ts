import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Request } from "express";
import {
  CurrentUser,
  JwtUserPayload,
} from "../../common/decorators/current-user.decorator";
import { DriverListQueryDto } from "./dto/driver-list-query.dto";
import { DriverDetailsService } from "./services/driver-details.service";
import { DriverListService } from "./services/driver-list.service";
import { EldOverviewService } from "./services/eld-overview.service";
import { RecommendationService } from "./services/recommendation.service";

@ApiTags("command-center")
@ApiBearerAuth("access-token")
@UseGuards(AuthGuard("jwt"))
@Controller("command-center")
export class CommandCenterController {
  constructor(
    private readonly eldOverviewService: EldOverviewService,
    private readonly driverListService: DriverListService,
    private readonly driverDetailsService: DriverDetailsService,
    private readonly recommendations: RecommendationService,
  ) {}

  @Get("eld-overview")
  @ApiOperation({ summary: "Fleet ELD overview — status cards and alerts" })
  eldOverview(@CurrentUser() user: JwtUserPayload) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.eldOverviewService.getOverview(user.companyId);
  }

  @Get("drivers")
  @ApiOperation({ summary: "Driver list with search and pagination" })
  async driverList(
    @CurrentUser() user: JwtUserPayload,
    @Query() query: DriverListQueryDto,
    @Req() req: Request & { requestId?: string; startedAt?: number },
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    // Keep controller payload-only; the global ResponseEnvelopeInterceptor wraps responses.
    // (Prevents accidental double-enveloping on this endpoint.)
    req.startedAt ??= Date.now();
    return await this.driverListService.list(user.companyId, query);
  }

  @Get("drivers/:id")
  @ApiOperation({ summary: "Driver details modal payload" })
  driverDetails(
    @CurrentUser() user: JwtUserPayload,
    @Param("id") driverId: string,
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.driverDetailsService.getDetails(driverId, user.companyId);
  }

  @Get("drivers/:id/recommendations")
  @ApiOperation({ summary: "SMART and HOT recommendations for a driver" })
  async driverRecommendations(
    @CurrentUser() user: JwtUserPayload,
    @Param("id") driverId: string,
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    const [smart, hot] = await Promise.all([
      this.recommendations.getForDriver(driverId, user.companyId, "SMART"),
      this.recommendations.getForDriver(driverId, user.companyId, "HOT"),
    ]);
    return { smart, hot };
  }
}
