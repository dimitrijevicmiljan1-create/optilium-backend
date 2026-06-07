import { Controller, Get, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard } from "@nestjs/passport";
import {
  CurrentUser,
  JwtUserPayload,
} from "../../common/decorators/current-user.decorator";
import { TenantGuard } from "../../common/guards/tenant.guard";
import { CompaniesService } from "./companies.service";

@ApiTags("companies")
@ApiBearerAuth("access-token")
@Controller("companies")
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get("me")
  @ApiOperation({
    summary: "Current user company (tenant)",
    description:
      "Company is resolved from the JWT (`companyId`). Tenant context is not taken from the request body.",
  })
  @ApiUnauthorizedResponse({ description: "Missing or invalid JWT" })
  @ApiForbiddenResponse({
    description: "User has no company context (e.g. global SUPER_ADMIN)",
  })
  @ApiOkResponse({
    description: "Company record for the authenticated tenant",
    schema: { type: "object", additionalProperties: true },
  })
  @UseGuards(AuthGuard("jwt"), TenantGuard)
  me(@CurrentUser() user: JwtUserPayload) {
    return this.companies.getMeForUser(user);
  }
}
