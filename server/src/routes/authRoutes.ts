import { Router } from "express";
import { authOf, requireAuth } from "../middleware/auth.js";
import { HttpError } from "../middleware/errors.js";
import type { LoginAttemptLimiter } from "../middleware/rateLimit.js";
import type { AuthService } from "../services/authService.js";
import { parseLoginBody } from "../utils/validation.js";

export function authRoutes(auth: AuthService, limiter: LoginAttemptLimiter): Router {
  const router = Router();

  // UC01: POST /api/auth/login  { utmId, password, rememberMe? } (role comes from USER.role)
  router.post("/login", async (req, res) => {
    const body = parseLoginBody(req.body);
    const ip = req.ip ?? "unknown";
    if (limiter.isBlocked(ip, body.utmId)) {
      throw new HttpError(429, "TOO_MANY_ATTEMPTS", "Too many failed sign-in attempts. Please wait 15 minutes and try again.");
    }
    try {
      const result = await auth.login(body);
      limiter.reset(ip, body.utmId);
      res.status(201).json({ data: result });
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) limiter.recordFailure(ip, body.utmId);
      throw err;
    }
  });

  // UC09: POST /api/auth/logout marks USER_SESSION.session_status = 'Expired'.
  router.post("/logout", requireAuth(auth), async (req, res) => {
    await auth.logout(authOf(req));
    res.status(204).end();
  });

  // Current user, used by the client to restore a session after a reload.
  router.get("/me", requireAuth(auth), (req, res) => {
    const ctx = authOf(req);
    res.json({ data: { user: ctx.user, sessionId: ctx.sessionId, expiresAt: ctx.expiresAt } });
  });

  return router;
}
