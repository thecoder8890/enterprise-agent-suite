/**
 * OAuth 2.1 Short-Lived Token Validator, Revocable B2B License Gate,
 * and Cryptographic Tenant Isolation (HKDF-SHA256 + AES-256-GCM).
 *
 * Node.js 20+ / TypeScript (erasable types, zero external dependencies).
 */

import crypto from "node:crypto";

export interface OAuthTokenClaims {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  iat: number;
  nbf?: number;
  scope?: string;
  tenant_id: string;
  jti?: string;
}

export interface LicenseRecord {
  licenseKey: string;
  tenantId: string;
  tier: "team" | "enterprise";
  expiresAtIso: string;
  revoked: boolean;
  allowedScopes: string[];
}

export interface AuthConfig {
  expectedIssuer: string;
  expectedAudience: string;
  signingSecret: string;
  maxTokenLifetimeSeconds?: number;
  masterEncryptionKey: Buffer;
  licenses: Map<string, LicenseRecord>;
}

export interface AuthContext {
  subject: string;
  tenantId: string;
  scopes: string[];
  tier: "team" | "enterprise";
  tokenExpiresAt: number;
}

export class AuthError extends Error {
  code: string;
  statusCode: number;

  constructor(code: string, message: string, statusCode = 401) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

const STATIC_PAT_PREFIXES = [
  "ghp_",
  "gho_",
  "github_pat_",
  "glpat-",
  "pat_",
  "sk-",
  "xoxb-",
  "xoxp-",
  "AKIA",
];

function base64UrlEncode(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(str: string): Buffer {
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

/**
 * Issues a short-lived HS256 OAuth 2.1 JWT for tests and local dev.
 */
export function issueShortLivedToken(claims: OAuthTokenClaims, signingSecret: string): string {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(JSON.stringify(claims));
  const data = `${header}.${payload}`;
  const sig = crypto.createHmac("sha256", signingSecret).update(data).digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

/**
 * Validates OAuth 2.1 short-lived bearer token + per-server audience + revocable B2B license key.
 * Explicitly rejects shared or static long-lived PATs.
 */
export function authenticateRequest(
  authorizationHeader: string | undefined,
  licenseKeyHeader: string | undefined,
  config: AuthConfig,
  requiredScope?: string,
  nowEpochSec: number = Math.floor(Date.now() / 1000)
): AuthContext {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    throw new AuthError("MISSING_BEARER", "Authorization header must provide a Bearer OAuth 2.1 token.");
  }

  const token = authorizationHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new AuthError("EMPTY_BEARER", "Bearer token is empty.");
  }

  for (const prefix of STATIC_PAT_PREFIXES) {
    if (token.startsWith(prefix)) {
      throw new AuthError(
        "STATIC_PAT_REJECTED",
        "Static or shared personal access tokens (PATs) are prohibited; use short-lived OAuth 2.1 tokens."
      );
    }
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AuthError("MALFORMED_JWT", "Bearer token is not a valid 3-segment OAuth 2.1 JWT.");
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; typ?: string };
  let claims: OAuthTokenClaims;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString("utf8"));
    claims = JSON.parse(base64UrlDecode(payloadB64).toString("utf8"));
  } catch {
    throw new AuthError("INVALID_JWT_ENCODING", "Failed to decode JWT header or claims.");
  }

  if (header.alg !== "HS256") {
    throw new AuthError("UNSUPPORTED_ALG", `Unsupported JWT algorithm "${header.alg ?? "none"}".`);
  }

  const expectedSig = crypto
    .createHmac("sha256", config.signingSecret)
    .update(`${headerB64}.${payloadB64}`)
    .digest();
  const actualSig = base64UrlDecode(sigB64);

  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    throw new AuthError("INVALID_SIGNATURE", "OAuth 2.1 token signature verification failed.");
  }

  if (claims.iss !== config.expectedIssuer) {
    throw new AuthError("INVALID_ISSUER", `Token issuer "${claims.iss}" does not match expected issuer.`);
  }

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(config.expectedAudience)) {
    throw new AuthError(
      "WRONG_AUDIENCE",
      `Token audience "${audiences.join(",")}" does not match server audience "${config.expectedAudience}".`,
      403
    );
  }

  if (typeof claims.exp !== "number" || typeof claims.iat !== "number") {
    throw new AuthError("MISSING_TIMESTAMPS", "OAuth 2.1 token must include numeric iat and exp claims.");
  }

  if (nowEpochSec >= claims.exp) {
    throw new AuthError("TOKEN_EXPIRED", "OAuth 2.1 bearer token has expired.");
  }

  if (typeof claims.nbf === "number" && nowEpochSec < claims.nbf) {
    throw new AuthError("TOKEN_NOT_YET_VALID", "OAuth 2.1 bearer token is not yet valid.");
  }

  const maxLifetime = config.maxTokenLifetimeSeconds ?? 3600;
  if (claims.exp - claims.iat > maxLifetime) {
    throw new AuthError(
      "TOKEN_LIFETIME_EXCEEDED",
      `OAuth 2.1 token lifetime (${claims.exp - claims.iat}s) exceeds maximum allowed (${maxLifetime}s).`
    );
  }

  if (!claims.tenant_id || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(claims.tenant_id)) {
    throw new AuthError("INVALID_TENANT", "Token is missing a valid tenant_id claim.");
  }

  // Validate revocable B2B license key bound to the authenticated tenant
  if (!licenseKeyHeader) {
    throw new AuthError("MISSING_LICENSE_KEY", "X-License-Key header is required.", 403);
  }
  const license = config.licenses.get(licenseKeyHeader.trim());
  if (!license) {
    throw new AuthError("INVALID_LICENSE_KEY", "Unknown B2B license key.", 403);
  }
  if (license.revoked) {
    throw new AuthError("LICENSE_REVOKED", "B2B license key has been revoked.", 403);
  }
  if (Date.parse(license.expiresAtIso) <= nowEpochSec * 1000) {
    throw new AuthError("LICENSE_EXPIRED", "B2B license key has expired.", 403);
  }
  if (license.tenantId !== claims.tenant_id) {
    throw new AuthError(
      "TENANT_LICENSE_MISMATCH",
      "License key tenant binding does not match OAuth token tenant_id.",
      403
    );
  }

  const tokenScopes = String(claims.scope || "")
    .split(/\s+/)
    .filter(Boolean);
  const effectiveScopes = tokenScopes.filter((s) => license.allowedScopes.includes(s));

  if (requiredScope && !effectiveScopes.includes(requiredScope)) {
    throw new AuthError(
      "INSUFFICIENT_SCOPE",
      `Required OAuth scope "${requiredScope}" not granted by token and license.`,
      403
    );
  }

  return {
    subject: claims.sub,
    tenantId: claims.tenant_id,
    scopes: effectiveScopes,
    tier: license.tier,
    tokenExpiresAt: claims.exp,
  };
}

/**
 * Cryptographic Tenant Isolation:
 * Derives a unique 256-bit AES key per tenant via HKDF-SHA256.
 */
export function deriveTenantKey(masterKey: Buffer, tenantId: string): Buffer {
  if (masterKey.length < 32) {
    throw new Error("Master encryption key must be at least 32 bytes.");
  }
  const derived = crypto.hkdfSync(
    "sha256",
    masterKey,
    Buffer.from(`eas-tenant-salt:${tenantId}`, "utf8"),
    Buffer.from(`eas-tenant-aes256gcm-v1:${tenantId}`, "utf8"),
    32
  );
  return Buffer.from(derived);
}

export interface TenantCiphertext {
  tenantId: string;
  ivB64: string;
  tagB64: string;
  dataB64: string;
}

export function encryptForTenant(masterKey: Buffer, tenantId: string, plaintext: string): TenantCiphertext {
  const key = deriveTenantKey(masterKey, tenantId);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`tenant:${tenantId}`, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    tenantId,
    ivB64: iv.toString("base64"),
    tagB64: tag.toString("base64"),
    dataB64: encrypted.toString("base64"),
  };
}

export function decryptForTenant(
  masterKey: Buffer,
  requestingTenantId: string,
  payload: TenantCiphertext
): string {
  const key = deriveTenantKey(masterKey, requestingTenantId);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(payload.ivB64, "base64"));
  decipher.setAAD(Buffer.from(`tenant:${requestingTenantId}`, "utf8"));
  decipher.setAuthTag(Buffer.from(payload.tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
