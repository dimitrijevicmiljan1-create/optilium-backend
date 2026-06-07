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
import { UsersService } from "./users.service";

@ApiTags("users")
@ApiBearerAuth("access-token")
@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get("me")
  @ApiOperation({
    summary: "Current user (from JWT)",
    description:
      "Profile is loaded for the authenticated user; tenant-scoped fields use JWT `companyId`.",
  })
  @ApiUnauthorizedResponse({ description: "Missing or invalid JWT" })
  @ApiForbiddenResponse({
    description: "User has no company context (e.g. global SUPER_ADMIN)",
  })
  @ApiOkResponse({
    description: "Current user profile",
    schema: { type: "object", additionalProperties: true },
  })
  @UseGuards(AuthGuard("jwt"), TenantGuard)
  me(@CurrentUser() user: JwtUserPayload) {
    return this.users.getMe(user);
  }
}
