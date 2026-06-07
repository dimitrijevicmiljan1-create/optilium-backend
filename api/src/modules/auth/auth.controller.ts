import { Body, Controller, Post } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  @ApiOperation({
    summary: "Issue JWT access token",
    description:
      "Returns a Bearer access token with `userId`, `companyId`, and `role` claims for tenant-scoped routes.",
  })
  @ApiUnauthorizedResponse({ description: "Invalid email or password" })
  @ApiOkResponse({
    description: "Access token issued",
    schema: {
      type: "object",
      required: ["accessToken", "tokenType", "expiresIn"],
      properties: {
        accessToken: { type: "string", example: "eyJhbGciOiJIUzI1NiIs..." },
        tokenType: { type: "string", example: "Bearer" },
        expiresIn: { type: "string", example: "7d" },
      },
    },
  })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }
}
