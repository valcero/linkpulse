export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super(
      404,
      "NOT_FOUND",
      id ? `${resource} '${id}' not found` : `${resource} not found`
    );
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfter: number) {
    super(429, "RATE_LIMIT_EXCEEDED", "Too many requests", { retryAfter });
  }
}

export class ValidationError extends AppError {
  constructor(errors: Array<{ field: string; message: string }>) {
    super(400, "VALIDATION_ERROR", "Request validation failed", { errors });
  }
}

export class AuthError extends AppError {
  constructor(message = "Invalid or missing API key") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, "CONFLICT", message);
  }
}

export class GoneError extends AppError {
  constructor(message: string) {
    super(410, "GONE", message);
  }
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
  };
}

export function formatError(err: AppError, requestId: string): ErrorResponse {
  return {
    error: {
      code: err.code,
      message: err.message,
      ...(err.details && { details: err.details }),
      requestId,
    },
  };
}
