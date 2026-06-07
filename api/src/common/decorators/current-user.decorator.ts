import { createParamDecorator, ExecutionContext } from "@nestjs/common";

export type JwtUserPayload = {
  sub: string;
  companyId: string | null;
  role: string;
  email: string;
};

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtUserPayload => {
    const req = ctx.switchToHttp().getRequest<{ user: JwtUserPayload }>();
    return req.user;
  },
);
