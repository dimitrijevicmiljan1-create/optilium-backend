import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Request } from "express";
import { JwtUserPayload } from "../decorators/current-user.decorator";

/**
 * Ensures company context exists on the JWT for tenant-scoped routes (PDF §7–8).
 */
@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: JwtUserPayload }>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException();
    }
    if (user.companyId == null || user.companyId === "") {
      throw new ForbiddenException(
        "Company context required for this resource",
      );
    }
    return true;
  }
}
