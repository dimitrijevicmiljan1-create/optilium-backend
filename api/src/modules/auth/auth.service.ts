import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { UserStatus } from "@prisma/client";
import * as bcrypt from "bcrypt";
import type { SignOptions } from "jsonwebtoken";
import { PrismaService } from "../../prisma/prisma.service";
import { LoginDto } from "./dto/login.dto";

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const email = dto.email.toLowerCase().trim();
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        company_id: string;
        email: string;
        password_hash: string;
        role: string;
        status: UserStatus;
      }>
    >`select * from public.get_user_for_login(${email})`;
    const user = rows[0];
    if (!user || user.status !== UserStatus.ACTIVE) {
      this.logger.warn("Login failed: unknown user or inactive account");
      throw new UnauthorizedException("Invalid credentials");
    }
    const ok = await bcrypt.compare(dto.password, user.password_hash);
    if (!ok) {
      this.logger.warn(`Login failed: bad password userId=${user.id}`);
      throw new UnauthorizedException("Invalid credentials");
    }

    const expiresInRaw =
      this.config.get<string>("JWT_ACCESS_EXPIRES_IN") ?? "7d";
    const signExpires = expiresInRaw as SignOptions["expiresIn"];
    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        userId: user.id,
        companyId: user.company_id,
        role: user.role,
      },
      { expiresIn: signExpires },
    );

    this.logger.log(
      `Login succeeded userId=${user.id} role=${user.role} companyId=${user.company_id ?? "none"}`,
    );

    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: expiresInRaw,
    };
  }
}
