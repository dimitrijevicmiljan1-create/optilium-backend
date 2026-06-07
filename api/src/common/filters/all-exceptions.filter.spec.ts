import { HttpStatus, UnauthorizedException } from "@nestjs/common";
import { ArgumentsHost } from "@nestjs/common/interfaces/features/arguments-host.interface";
import { Prisma } from "@prisma/client";
import { AllExceptionsFilter } from "./all-exceptions.filter";

function mockHost(req: {
  path: string;
  startedAt?: number;
  requestId?: string;
}) {
  const captured: { statusCode?: number; body?: unknown } = {};
  const res = {
    status: (code: number) => {
      captured.statusCode = code;
      return {
        json: (body: unknown) => {
          captured.body = body;
        },
      };
    },
  };
  return {
    req,
    host: {
      switchToHttp: () => ({
        getResponse: () => res,
        getRequest: () => req,
      }),
    } as ArgumentsHost,
    getResult: () => captured,
  };
}

describe("AllExceptionsFilter", () => {
  it("includes requestId in error meta when set on the request", () => {
    const filter = new AllExceptionsFilter();
    const { req, host, getResult } = mockHost({
      path: "/test",
      startedAt: Date.now(),
      requestId: "e2e-correlation-1",
    });
    filter.catch(new Error("boom"), host);
    const out = getResult();
    expect(out.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(
      (out.body as { meta?: { requestId?: string } }).meta?.requestId,
    ).toBe(req.requestId);
  });

  it("joins validation message arrays on HttpException", () => {
    const filter = new AllExceptionsFilter();
    const { host, getResult } = mockHost({ path: "/x" });
    filter.catch(new UnauthorizedException({ message: ["a", "b"] }), host);
    expect(
      (getResult().body as { error: { message: string } }).error.message,
    ).toBe("a; b");
  });

  it("maps Prisma P2034 to 409 Conflict", () => {
    const filter = new AllExceptionsFilter();
    const { host, getResult } = mockHost({ path: "/db" });
    const err = new Prisma.PrismaClientKnownRequestError("tx conflict", {
      code: "P2034",
      clientVersion: "test",
    });
    filter.catch(err, host);
    expect(getResult().statusCode).toBe(HttpStatus.CONFLICT);
    expect(
      (getResult().body as { error: { message: string } }).error.message,
    ).toBe("Conflict");
  });
});
