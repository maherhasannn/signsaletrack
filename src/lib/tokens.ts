import { createHash, randomBytes } from "node:crypto";

/** URL-safe random token (default 24 bytes → 32 chars). */
export function newToken(bytes = 24) {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
