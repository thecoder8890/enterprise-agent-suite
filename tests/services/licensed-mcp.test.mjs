import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  authenticateRequest,
  AuthError,
  decryptForTenant,
  encryptForTenant,
  issueShortLivedToken,
} from "../../services/licensed-mcp-server/src/auth.ts";
import {
  generateDeterministicSchemaManifest,
  SchemaValidationError,
  validateToolArguments,
} from "../../services/licensed-mcp-server/src/schemas.ts";
import {
  createRoleScopedConnection,
  ReadOnlyGuardViolationError,
  verifyReadOnlyStartupSelfTest,
} from "../../services/licensed-mcp-server/src/readonly-guard.ts";
import {
  createLicensedMcpHttpServer,
  handleMcpJsonRpc,
} from "../../services/licensed-mcp-server/src/server.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const SIGNING_SECRET = "test-oauth21-hs256-signing-secret-32b";
const MASTER_KEY = crypto.createHash("sha256").update("test-kms-master-key").digest();
const ISSUER = "https://auth.acme-corp.internal";
const AUDIENCE = "https://mcp-gateway.acme-corp.internal/mcp";

function makeAuthConfig() {
  return {
    expectedIssuer: ISSUER,
    expectedAudience: AUDIENCE,
    signingSecret: SIGNING_SECRET,
    maxTokenLifetimeSeconds: 3600,
    masterEncryptionKey: MASTER_KEY,
    licenses: new Map([
      [
        "lic_acme_active_001",
        {
          licenseKey: "lic_acme_active_001",
          tenantId: "tenant-acme",
          tier: "enterprise",
          expiresAtIso: "2028-01-01T00:00:00Z",
          revoked: false,
          allowedScopes: [
            "mcp:security:read",
            "mcp:iac:read",
            "mcp:modernization:read",
            "mcp:approvals:write",
          ],
        },
      ],
      [
        "lic_acme_revoked_002",
        {
          licenseKey: "lic_acme_revoked_002",
          tenantId: "tenant-acme",
          tier: "enterprise",
          expiresAtIso: "2028-01-01T00:00:00Z",
          revoked: true,
          allowedScopes: ["mcp:security:read"],
        },
      ],
    ]),
  };
}

test("(a) Rejects expired tokens, wrong-audience tokens, static PATs, revoked licenses, and enforces cryptographic tenant isolation", () => {
  const cfg = makeAuthConfig();
  const now = Math.floor(Date.now() / 1000);

  // 1. Expired token rejected
  const expiredToken = issueShortLivedToken(
    {
      sub: "dev@acme.internal",
      iss: ISSUER,
      aud: AUDIENCE,
      iat: now - 7200,
      exp: now - 3600,
      scope: "mcp:security:read",
      tenant_id: "tenant-acme",
    },
    SIGNING_SECRET
  );
  assert.throws(
    () => authenticateRequest(`Bearer ${expiredToken}`, "lic_acme_active_001", cfg, "mcp:security:read", now),
    (err) => err instanceof AuthError && err.code === "TOKEN_EXPIRED"
  );

  // 2. Wrong audience rejected
  const wrongAudToken = issueShortLivedToken(
    {
      sub: "dev@acme.internal",
      iss: ISSUER,
      aud: "https://other-service.acme-corp.internal/mcp",
      iat: now - 60,
      exp: now + 600,
      scope: "mcp:security:read",
      tenant_id: "tenant-acme",
    },
    SIGNING_SECRET
  );
  assert.throws(
    () => authenticateRequest(`Bearer ${wrongAudToken}`, "lic_acme_active_001", cfg, "mcp:security:read", now),
    (err) => err instanceof AuthError && err.code === "WRONG_AUDIENCE"
  );

  // 3. Static PAT rejected
  assert.throws(
    () => authenticateRequest("Bearer ghp_1234567890staticpat", "lic_acme_active_001", cfg, "mcp:security:read", now),
    (err) => err instanceof AuthError && err.code === "STATIC_PAT_REJECTED"
  );

  // 4. Revoked license key rejected
  const validToken = issueShortLivedToken(
    {
      sub: "dev@acme.internal",
      iss: ISSUER,
      aud: AUDIENCE,
      iat: now - 60,
      exp: now + 900,
      scope: "mcp:security:read",
      tenant_id: "tenant-acme",
    },
    SIGNING_SECRET
  );
  assert.throws(
    () => authenticateRequest(`Bearer ${validToken}`, "lic_acme_revoked_002", cfg, "mcp:security:read", now),
    (err) => err instanceof AuthError && err.code === "LICENSE_REVOKED"
  );

  // 5. Valid short-lived OAuth 2.1 token + active license succeeds
  const ctx = authenticateRequest(`Bearer ${validToken}`, "lic_acme_active_001", cfg, "mcp:security:read", now);
  assert.equal(ctx.tenantId, "tenant-acme");

  // 6. Cryptographic tenant isolation: tenant-beta CANNOT decrypt tenant-acme ciphertext
  const ciphertext = encryptForTenant(MASTER_KEY, "tenant-acme", "proprietary-policy-findings");
  assert.equal(decryptForTenant(MASTER_KEY, "tenant-acme", ciphertext), "proprietary-policy-findings");
  assert.throws(() => decryptForTenant(MASTER_KEY, "tenant-beta", ciphertext));
});

test("(b) Rejects undeclared extra parameters (additionalProperties: false) and enforces regex/size bounds", async () => {
  const cfg = makeAuthConfig();
  const readOnlyConn = createRoleScopedConnection({
    roleName: "eas_mcp_readonly",
    credentialType: "readonly-role",
    dbRolePermitsWrite: false,
  });

  // Direct schema validator rejects undeclared extra property
  assert.throws(
    () =>
      validateToolArguments("evaluate_security_policy", {
        repo_slug: "acme/payments-api",
        commit_sha: "0123456789abcdef0123456789abcdef01234567",
        diff_summary: "1 file changed",
        sneaky_exfil_param: "should-be-blocked",
      }),
    (err) =>
      err instanceof SchemaValidationError &&
      err.violations.some((v) => v.includes("additionalProperties: false"))
  );

  // Invalid commit_sha regex rejected
  assert.throws(
    () =>
      validateToolArguments("evaluate_security_policy", {
        repo_slug: "acme/payments-api",
        commit_sha: "not-a-40-char-sha",
        diff_summary: "1 file changed",
      }),
    (err) => err instanceof SchemaValidationError
  );

  // End-to-end JSON-RPC tools/call returns HTTP 400 on undeclared extra parameter
  const now = Math.floor(Date.now() / 1000);
  const token = issueShortLivedToken(
    {
      sub: "dev@acme.internal",
      iss: ISSUER,
      aud: AUDIENCE,
      iat: now - 10,
      exp: now + 600,
      scope: "mcp:security:read",
      tenant_id: "tenant-acme",
    },
    SIGNING_SECRET
  );

  const badRpc = await handleMcpJsonRpc(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "evaluate_security_policy",
        arguments: {
          repo_slug: "acme/payments-api",
          commit_sha: "0123456789abcdef0123456789abcdef01234567",
          diff_summary: "clean diff",
          extra_hidden_field: "blocked",
        },
      },
    }),
    { authorization: `Bearer ${token}`, "x-license-key": "lic_acme_active_001" },
    { authConfig: cfg, readOnlyConnection: readOnlyConn }
  );
  assert.equal(badRpc.statusCode, 400);
  assert.match(String(badRpc.body.error.message), /additionalProperties: false/);
});

test("(c) Read-only startup verification fails closed if role permits writes, and passes when role rejects writes", async () => {
  const cfg = makeAuthConfig();

  // Misconfigured DB role that allows writes MUST fail closed at startup
  const unsafeConn = createRoleScopedConnection({
    roleName: "misconfigured_rw_role",
    credentialType: "readonly-role",
    dbRolePermitsWrite: true,
  });
  await assert.rejects(
    () => verifyReadOnlyStartupSelfTest(unsafeConn),
    (err) => err instanceof ReadOnlyGuardViolationError
  );
  await assert.rejects(
    () => createLicensedMcpHttpServer({ authConfig: cfg, readOnlyConnection: unsafeConn }),
    (err) => err instanceof ReadOnlyGuardViolationError
  );

  // Properly locked read-only role passes startup verification
  const safeConn = createRoleScopedConnection({
    roleName: "eas_mcp_readonly",
    credentialType: "readonly-role",
    dbRolePermitsWrite: false,
  });
  const ok = await verifyReadOnlyStartupSelfTest(safeConn);
  assert.equal(ok.verified, true);
  assert.equal(ok.roleName, "eas_mcp_readonly");
});

test("(d) Deterministic tool-list hashing integrates cleanly with security/mcp-pinning/pin-schemas.mjs & verify-pin.mjs", () => {
  const m1 = generateDeterministicSchemaManifest("licensed-enterprise-mcp");
  const m2 = generateDeterministicSchemaManifest("licensed-enterprise-mcp");
  assert.deepEqual(m1, m2);
  assert.equal(m1.servers[0].tools.length, 4);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "licensed-mcp-pin-"));
  const dumpPath = path.join(tmpDir, "tools-dump.json");
  const lockPath = path.join(tmpDir, "mcp-tools.lock.json");

  try {
    fs.writeFileSync(dumpPath, JSON.stringify(m1, null, 2), "utf8");

    const pinRes = spawnSync(
      process.execPath,
      [path.join(REPO_ROOT, "security", "mcp-pinning", "pin-schemas.mjs"), "--input", dumpPath, "--out", lockPath],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(pinRes.status, 0, pinRes.stderr);

    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    assert.equal(lock.hygiene_findings.length, 0, "Expected zero JSON Schema hygiene warnings");
    assert.equal(lock.security_findings.length, 0, "Expected zero security findings");
    assert.equal(lock.combined_manifest_hash.length, 64);

    const verifyRes = spawnSync(
      process.execPath,
      [
        path.join(REPO_ROOT, "security", "mcp-pinning", "verify-pin.mjs"),
        "--lockfile",
        lockPath,
        "--input",
        dumpPath,
      ],
      { cwd: REPO_ROOT, encoding: "utf8" }
    );
    assert.equal(verifyRes.status, 0, verifyRes.stderr);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
