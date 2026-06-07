import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { UserStatus } from "@prisma/client";
import { ExtractJwt, Strategy } from "passport-jwt";
import { PrismaService } from "../../../prisma/prisma.service";
import { JwtUserPayload } from "../../../common/decorators/current-user.decorator";

type JwtBody = {
  sub: string;
  userId?: string;
  companyId: string | null;
  role: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>("JWT_ACCESS_SECRET"),
    });
  }

  async validate(payload: JwtBody): Promise<JwtUserPayload> {
    const isSuperAdmin = payload.role === "SUPER_ADMIN";
    if (!payload.companyId && !isSuperAdmin) {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.$transaction(async (tx) => {
      if (payload.companyId) {
        await tx.$executeRawUnsafe(
          `select set_config('optilium.company_id', $1, true)`,
          payload.companyId,
        );
      }
      return await tx.user.findUnique({ where: { id: payload.sub } });
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException();
    }
    return {
      sub: user.id,
      companyId: user.companyId,
      role: user.role,
      email: user.email,
    };
  }
}
