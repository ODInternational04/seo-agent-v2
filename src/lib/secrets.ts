import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Reads a 32-byte secret from the environment. In local development, when the
 * variable is missing, one is generated once and kept in ./data so sessions and
 * stored tokens survive restarts. Production must set the variable.
 */
function secret(envName: string): Buffer {
  const fromEnv = process.env[envName];
  if (fromEnv) return crypto.createHash("sha256").update(fromEnv).digest();
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_GENERATED_SECRETS) {
    throw new Error(`${envName} must be set in production`);
  }
  const file = path.join(process.cwd(), "data", `.${envName.toLowerCase()}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  return crypto.createHash("sha256").update(fs.readFileSync(file, "utf8").trim()).digest();
}

export const sessionKey = () => new Uint8Array(secret("SESSION_SECRET"));

/** AES-256-GCM encryption for OAuth tokens at rest. */
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secret("ENCRYPTION_KEY"), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(payload: string): string {
  const [iv, tag, body] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", secret("ENCRYPTION_KEY"), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
