import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentUser,
  JwtUserPayload,
} from "../../common/decorators/current-user.decorator";
import { EchoCompanyDto } from "./dto/echo-company.dto";
import { TenantsService } from "./tenants.service";

@ApiTags("tenants")
@ApiBearerAuth("access-token")
@Controller("tenants")
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Post("_e2e/echo-company")
  @ApiOperation({
    summary: "E2E helper: returns companyId from JWT context",
  })
  @UseGuards(AuthGuard("jwt"))
  echoCompany(
    @CurrentUser() user: JwtUserPayload,
    // Body is validated for E2E (forbidNonWhitelisted); response must not echo tenant fields from it.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    @Body() _dto: EchoCompanyDto,
  ) {
    return this.tenants.getEchoCompanyId(user.companyId);
  }
}
