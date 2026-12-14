import type { NextFunction, Request, Response } from "express";
import type { ApiErrorBody } from "../types.js";

/** An error with an HTTP status and a message that is safe to show to the user. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function notFound(req: Request, _res: Response, next: NextFunction): void {
  next(new HttpError(404, "NOT_FOUND", `No API route matches ${req.method} ${req.path}.`));
}

// Express recognises error handlers by their four parameters.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  let status = 500;
  let body: ApiErrorBody = { error: { code: "INTERNAL_ERROR", message: "Something went wrong on the server. Please try again." } };

  if (err instanceof HttpError) {
    status = err.status;
    body = { error: { code: err.code, message: err.message } };
  } else if (isBodyParserError(err)) {
    status = 400;
    body = { error: { code: "BAD_REQUEST", message: "The request body is not valid JSON." } };
  } else {
    console.error("[server] Unhandled error:", err);
  }
  res.status(status).json(body);
}

function isBodyParserError(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { type?: string }).type === "entity.parse.failed";
}
