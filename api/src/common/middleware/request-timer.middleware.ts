import { Injectable, Logger, NestMiddleware } from "@nestjs/common";
import { Request, Response, NextFunction } from "express";

/**
 * Records request start time and logs one line per finished request (PDF Korak 12 — request logging).
 * Path is logged without query string to avoid leaking PII from URL parameters.
 */
@Injectable()
export class RequestTimerMiddleware implements NestMiddleware {
  private readonly logger = new Logger(RequestTimerMiddleware.name);

  use(
    req: Request & { startedAt?: number },
    res: Response,
    next: NextFunction,
  ) {
    const startedAt = Date.now();
    req.startedAt = startedAt;

    res.on("finish", () => {
      const durationMs = Date.now() - startedAt;
      const rawUrl = req.originalUrl ?? req.url ?? "";
      const pathOnly = rawUrl.split("?")[0] ?? rawUrl;
      const rid = req.requestId ? ` rid=${req.requestId}` : "";
      this.logger.log(
        `${req.method} ${pathOnly} ${res.statusCode} ${durationMs}ms${rid}`,
      );
    });

    next();
  }
}
