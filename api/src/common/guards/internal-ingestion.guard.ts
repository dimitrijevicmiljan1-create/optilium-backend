import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Request } from "express";

@Injectable()
export class InternalIngestionGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const expected = this.config.getOrThrow<string>("INTERNAL_INGESTION_KEY");
    const provided =
      req.headers["x-internal-key"] ?? req.headers["X-Internal-Key"];
    const key = Array.isArray(provided) ? provided[0] : provided;
    if (!key || key !== expected) {
      throw new UnauthorizedException("Unauthorized");
    }
    return true;
  }
}
