import { Injectable, NestMiddleware } from "@nestjs/common";
import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";

const HEADER = "x-request-id";
const SAFE_ID = /^[a-zA-Z0-9-]{1,128}$/;

/**
 * Assigns a stable correlation id for logs and API envelopes (no PII).
 * Accepts client `x-request-id` only when it matches a safe pattern; otherwise generates a UUID.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const raw = req.headers[HEADER];
    const candidate =
      typeof raw === "string"
        ? raw.trim()
        : Array.isArray(raw)
          ? raw[0]?.trim()
          : "";
    const requestId =
      candidate && SAFE_ID.test(candidate) ? candidate : randomUUID();
    req.requestId = requestId;
    res.setHeader(HEADER, requestId);
    next();
  }
}
