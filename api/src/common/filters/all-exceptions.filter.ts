import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Request, Response } from "express";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  private getHttpExceptionMessage(body: unknown, fallback: string): string {
    if (typeof body === "string") return body;
    if (typeof body === "object" && body !== null && "message" in body) {
      const m = (body as { message: unknown }).message;
      if (Array.isArray(m)) return m.map(String).join("; ");
      return String(m);
    }
    return fallback;
  }

  private mapPrismaKnownErrorToHttp(
    exception: Prisma.PrismaClientKnownRequestError,
  ): { status: number; message: string } | null {
    switch (exception.code) {
      case "P2002":
        return { status: HttpStatus.CONFLICT, message: "Conflict" };
      case "P2025":
        return { status: HttpStatus.NOT_FOUND, message: "Resource not found" };
      case "P2003":
        return { status: HttpStatus.BAD_REQUEST, message: "Invalid reference" };
      case "P2014":
        return {
          status: HttpStatus.BAD_REQUEST,
          message: "Invalid relation",
        };
      case "P2016":
        return {
          status: HttpStatus.BAD_REQUEST,
          message: "Invalid query",
        };
      case "P2034":
        return { status: HttpStatus.CONFLICT, message: "Conflict" };
      default:
        return null;
    }
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const started =
      (req as Request & { startedAt?: number }).startedAt ?? Date.now();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "Internal server error";

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message = this.getHttpExceptionMessage(body, exception.message);
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const mapped = this.mapPrismaKnownErrorToHttp(exception);
      if (mapped) {
        status = mapped.status;
        message = mapped.message;
      } else {
        this.logger.error(
          `Prisma error ${exception.code}: ${exception.message}`,
          JSON.stringify(exception.meta ?? {}),
        );
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      // Do not expose internal error details to clients in production.
      message =
        process.env.NODE_ENV === "production"
          ? "Internal server error"
          : exception.message;
    }

    res.status(status).json({
      success: false,
      data: null,
      error: { message },
      // Use req.path (no query string) to avoid leaking PII / tokens in responses.
      meta: {
        durationMs: Date.now() - started,
        path: req.path,
        ...(req.requestId ? { requestId: req.requestId } : {}),
      },
    });
  }
}
