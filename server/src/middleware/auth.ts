import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { AuthContext, AuthService } from "../services/authService.js";
import type { Role } from "../types.js";
import { HttpError } from "./errors.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      bearerToken?: string;
    }
  }
}

/** Protected routes: needs "Authorization: Bearer <token>" for an Active, unexpired USER_SESSION. */
export function requireAuth(auth: AuthService): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? "";
    const match = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header.trim());
    if (!match) return next(new HttpError(401, "UNAUTHENTICATED", "Please sign in to continue."));
    req.auth = await auth.authenticate(match[1]);
    req.bearerToken = match[1];
    next();
  };
}

/** Role-based access. Must come after requireAuth. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const role = req.auth?.user.role;
    if (!role) return next(new HttpError(401, "UNAUTHENTICATED", "Please sign in to continue."));
    if (!roles.includes(role)) {
      return next(new HttpError(403, "FORBIDDEN", "Your role does not have access to this information."));
    }
    next();
  };
}

/** The authenticated context; only call inside routes protected by requireAuth. */
export function authOf(req: Request): AuthContext {
  if (!req.auth) throw new HttpError(401, "UNAUTHENTICATED", "Please sign in to continue.");
  return req.auth;
}
