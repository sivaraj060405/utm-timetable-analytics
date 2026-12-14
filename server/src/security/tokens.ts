import { createHmac, randomBytes, randomUUID } from "node:crypto";

/** Opaque bearer token handed to the browser. Only its HMAC is stored. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Value written to USER_SESSION.auth_token, so a copied database cannot be used to sign in. */
export function hashToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}

export function newSessionId(): string {
  return randomUUID();
}
