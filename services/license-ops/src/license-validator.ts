/**
 * Signed, Revocable B2B License Token Generator/Validator &
 * Tamper-Evident JSONL Audit Logger (SOC 2 Access-Control Evidence).
 *
 * Node.js 20+ / TypeScript (erasable types, zero external dependencies).
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type LicensePlanId = "team-private-repo" | "enterprise-site-license";
export type MarketplaceTier = "private-team" | "private-enterprise";

export interface LicensePayload {
  licenseId: string;
  orgId: string;
  planId: LicensePlanId;
  seatLimit: number;
  allowedMarketplaceTier: MarketplaceTier;
  mcpAllowedScopes: string[];
  issuedAt: number;
  expiresAt: number;
}

export interface AuditLogEvent {
  timestamp: string;
  eventType:
    | "seat.granted"
    | "seat.updated"
    | "seat.revoked"
    | "license.issued"
    | "license.rotated"
    | "license.revoked"
    | "webhook.rejected";
  orgId: string;
  actor: string;
  idempotencyKey?: string;
  licenseId?: string;
  planId?: string;
  seatLimit?: number;
  githubTargets?: string[];
  detail: string;
}

export interface SignedAuditLogEntry extends AuditLogEvent {
  prev_entry_sha256: string;
  entry_sha256: string;
}

export class LicenseError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "LicenseError";
    this.code = code;
  }
}

function b64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function b64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

/**
 * Generates a signed, revocable B2B license token:
 *   eas_lic_<base64url(payload)>.<base64url(hmac-sha256)>
 */
export function generateLicenseToken(
  params: {
    orgId: string;
    planId: LicensePlanId;
    seatLimit: number;
    allowedMarketplaceTier: MarketplaceTier;
    mcpAllowedScopes: string[];
    ttlSeconds: number;
    licenseId?: string;
    nowEpochSec?: number;
  },
  signingSecret: string
): { token: string; payload: LicensePayload } {
  if (!params.orgId || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(params.orgId)) {
    throw new LicenseError("INVALID_ORG_ID", `Invalid orgId "${params.orgId}".`);
  }
  if (!Number.isInteger(params.seatLimit) || params.seatLimit < 1) {
    throw new LicenseError("INVALID_SEAT_LIMIT", `seatLimit must be an integer >= 1 (got ${params.seatLimit}).`);
  }
  if (!signingSecret || signingSecret.length < 16) {
    throw new LicenseError("WEAK_SECRET", "License signing secret must be at least 16 characters.");
  }

  const now = params.nowEpochSec ?? Math.floor(Date.now() / 1000);
  const payload: LicensePayload = {
    licenseId: params.licenseId || `lic_${crypto.randomBytes(12).toString("hex")}`,
    orgId: params.orgId,
    planId: params.planId,
    seatLimit: params.seatLimit,
    allowedMarketplaceTier: params.allowedMarketplaceTier,
    mcpAllowedScopes: [...params.mcpAllowedScopes].sort(),
    issuedAt: now,
    expiresAt: now + params.ttlSeconds,
  };

  const payloadB64 = b64UrlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", signingSecret).update(payloadB64).digest();
  const token = `eas_lic_${payloadB64}.${b64UrlEncode(sig)}`;
  return { token, payload };
}

/**
 * Verifies a signed license token against HMAC signature, expiration, and revocation set.
 */
export function verifyLicenseToken(
  token: string,
  signingSecret: string,
  revokedLicenseIds: Set<string>,
  nowEpochSec: number = Math.floor(Date.now() / 1000)
): LicensePayload {
  if (!token || !token.startsWith("eas_lic_")) {
    throw new LicenseError("INVALID_PREFIX", "License token must start with eas_lic_.");
  }

  const body = token.slice("eas_lic_".length);
  const dotIdx = body.indexOf(".");
  if (dotIdx === -1) {
    throw new LicenseError("MALFORMED_TOKEN", "License token missing signature delimiter.");
  }

  const payloadB64 = body.slice(0, dotIdx);
  const sigB64 = body.slice(dotIdx + 1);

  const expectedSig = crypto.createHmac("sha256", signingSecret).update(payloadB64).digest();
  const actualSig = b64UrlDecode(sigB64);

  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    throw new LicenseError("INVALID_SIGNATURE", "License token signature verification failed.");
  }

  let payload: LicensePayload;
  try {
    payload = JSON.parse(b64UrlDecode(payloadB64).toString("utf8"));
  } catch {
    throw new LicenseError("CORRUPT_PAYLOAD", "Failed to parse license token payload.");
  }

  if (revokedLicenseIds.has(payload.licenseId)) {
    throw new LicenseError("LICENSE_REVOKED", `License "${payload.licenseId}" has been revoked.`);
  }

  if (nowEpochSec >= payload.expiresAt) {
    throw new LicenseError("LICENSE_EXPIRED", `License "${payload.licenseId}" expired at ${payload.expiresAt}.`);
  }

  return payload;
}

/**
 * Appends a hash-chained immutable JSONL entry for SOC 2 CC6.2 / CC6.3 access-control evidence.
 */
export function appendAuditLog(logPath: string, event: AuditLogEvent): SignedAuditLogEntry {
  const resolved = path.resolve(logPath);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });

  let prevHash = "0".repeat(64);
  if (fs.existsSync(resolved)) {
    const existing = fs.readFileSync(resolved, "utf8").trim();
    if (existing) {
      const lines = existing.split("\n");
      const last = JSON.parse(lines[lines.length - 1]) as Partial<SignedAuditLogEntry>;
      if (typeof last.entry_sha256 === "string" && last.entry_sha256.length === 64) {
        prevHash = last.entry_sha256;
      }
    }
  }

  const baseRecord = { ...event, prev_entry_sha256: prevHash };
  const entrySha256 = crypto
    .createHash("sha256")
    .update(JSON.stringify(baseRecord))
    .digest("hex");

  const signedEntry: SignedAuditLogEntry = {
    ...baseRecord,
    entry_sha256: entrySha256,
  };

  fs.appendFileSync(resolved, JSON.stringify(signedEntry) + "\n", "utf8");
  return signedEntry;
}

/**
 * Verifies the entire hash chain of an immutable JSONL audit log.
 */
export function verifyAuditLogChain(logPath: string): { valid: boolean; entryCount: number } {
  const resolved = path.resolve(logPath);
  if (!fs.existsSync(resolved)) return { valid: true, entryCount: 0 };

  const lines = fs.readFileSync(resolved, "utf8").trim().split("\n").filter(Boolean);
  let expectedPrev = "0".repeat(64);

  for (const line of lines) {
    const parsed = JSON.parse(line) as SignedAuditLogEntry;
    if (parsed.prev_entry_sha256 !== expectedPrev) {
      return { valid: false, entryCount: lines.length };
    }
    const { entry_sha256: actualHash, ...rest } = parsed;
    const recomputed = crypto.createHash("sha256").update(JSON.stringify(rest)).digest("hex");
    if (recomputed !== actualHash) {
      return { valid: false, entryCount: lines.length };
    }
    expectedPrev = actualHash;
  }

  return { valid: true, entryCount: lines.length };
}
