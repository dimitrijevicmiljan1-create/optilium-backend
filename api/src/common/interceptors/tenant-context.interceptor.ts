import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from "@nestjs/common";
import { Request } from "express";
import { Observable } from "rxjs";
import { JwtUserPayload } from "../decorators/current-user.decorator";
import { tenantContextStorage } from "../context/tenant-context.storage";

/**
 * Binds verified JWT user to AsyncLocalStorage for the request (PDF: tenant request context).
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: JwtUserPayload }>();
    const user = req.user;
    if (!user) {
      return next.handle();
    }
    return tenantContextStorage.run(
      { userId: user.sub, companyId: user.companyId },
      () => next.handle(),
    );
  }
}
