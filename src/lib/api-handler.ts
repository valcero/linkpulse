import { NextRequest, NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError, formatError } from "./errors";
import { generateRequestId } from "./id";
import { createRequestLogger } from "./logger";
import { apiLimiter } from "./rate-limiter";
import { prisma } from "./db";
import { AuthError, RateLimitError } from "./errors";

interface HandlerContext {
  params: Record<string, string>;
  requestId: string;
  apiKeyId: string;
  log: ReturnType<typeof createRequestLogger>;
}

type RouteHandler = (
  req: NextRequest,
  ctx: HandlerContext
) => Promise<NextResponse>;

interface ApiHandlerOptions {
  requireAuth?: boolean;
  rateLimit?: boolean;
}

/**
 * Wraps route handlers with cross-cutting concerns:
 *  - Request ID generation + structured logging
 *  - API key authentication
 *  - Rate limiting (per API key)
 *  - Standardized error responses
 *  - Request timing headers
 */
export function apiHandler(
  handler: RouteHandler,
  options: ApiHandlerOptions = {}
) {
  const { requireAuth = true, rateLimit = true } = options;

  return async (
    req: NextRequest,
    { params }: { params: Record<string, string> }
  ) => {
    const requestId = generateRequestId();
    const log = createRequestLogger(requestId);
    const start = performance.now();

    log.info({ method: req.method, url: req.url }, "request.start");

    try {
      let apiKeyId = "anonymous";

      if (requireAuth) {
        const apiKeyHeader = req.headers.get("x-api-key");
        if (!apiKeyHeader) throw new AuthError();

        const apiKeyRecord = await prisma.apiKey.findUnique({
          where: { key: apiKeyHeader },
          select: { id: true, revokedAt: true },
        });

        if (!apiKeyRecord) throw new AuthError();
        if (apiKeyRecord.revokedAt) throw new AuthError("API key has been revoked");

        apiKeyId = apiKeyRecord.id;
      }

      if (rateLimit) {
        const result = apiLimiter.consume(apiKeyId);
        if (!result.allowed) {
          throw new RateLimitError(result.resetMs);
        }
      }

      const response = await handler(req, {
        params,
        requestId,
        apiKeyId,
        log,
      });

      response.headers.set("x-request-id", requestId);
      response.headers.set(
        "x-response-time",
        `${Math.round(performance.now() - start)}ms`
      );

      if (rateLimit) {
        const { remaining, resetMs } = apiLimiter.consume(apiKeyId);
        response.headers.set("x-ratelimit-remaining", String(remaining));
        response.headers.set("x-ratelimit-reset", String(resetMs));
      }

      log.info(
        { status: response.status, durationMs: Math.round(performance.now() - start) },
        "request.complete"
      );

      return response;
    } catch (err) {
      const durationMs = Math.round(performance.now() - start);

      if (err instanceof AppError) {
        log.warn({ err, durationMs }, "request.clientError");
        const response = NextResponse.json(
          formatError(err, requestId),
          { status: err.statusCode }
        );
        response.headers.set("x-request-id", requestId);
        if (err instanceof RateLimitError && err.details) {
          response.headers.set(
            "retry-after",
            String(Math.ceil(Number(err.details.retryAfter) / 1000))
          );
        }
        return response;
      }

      if (err instanceof ZodError) {
        log.warn({ err, durationMs }, "request.validationError");
        const validationErr = new AppError(400, "VALIDATION_ERROR", "Invalid request", {
          errors: err.errors.map((e) => ({
            field: e.path.join("."),
            message: e.message,
          })),
        });
        return NextResponse.json(formatError(validationErr, requestId), {
          status: 400,
        });
      }

      log.error({ err, durationMs }, "request.serverError");
      const serverErr = new AppError(500, "INTERNAL_ERROR", "An unexpected error occurred");
      return NextResponse.json(formatError(serverErr, requestId), {
        status: 500,
      });
    }
  };
}
