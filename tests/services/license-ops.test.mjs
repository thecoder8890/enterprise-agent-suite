import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  LicenseError,
  verifyAuditLogChain,
  verifyLicenseToken,
} from "../../services/license-ops/src/license-validator.ts";
import {
  handleMorWebhook,
  signWebhookPayload,
} from "../../services/license-ops/src/webhook-handler.ts";

const WEBHOOK_SECRET = "polar-whsec-test-secret-key-2026";
const LICENSE_SECRET = "eas-license-hmac-signing-secret-2026";

function makeTestHarness(auditLogPath) {
  const githubCalls = [];
  const githubClient = {
    async grantReadOnlyAccess(repo, user) {
      githubCalls.push({ op: "grant_pull", repo, user });
    },
    async revokeAccess(repo, user) {
      githubCalls.push({ op: "revoke", repo, user });
    },
  };

  const config = {
    webhookSecret: WEBHOOK_SECRET,
    licenseSigningSecret: LICENSE_SECRET,
    privateMarketplaceRepo: "enterprise-agent-suite/marketplace-enterprise",
    auditLogPath,
    processedIdempotencyKeys: new Set(),
    githubClient,
    mcpStore: {
      activeByOrg: new Map(),
      revokedIds: new Set(),
    },
  };

  return { config, githubCalls };
}

test("1. Rejects webhooks with missing or tampered HMAC-SHA256 signature (HTTP 401)", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "license-ops-test-"));
  const auditPath = path.join(tmpDir, "soc2-audit.jsonl");
  try {
    const { config, githubCalls } = makeTestHarness(auditPath);
    const body = JSON.stringify({
      id: "evt_bad_sig_01",
      type: "subscription.created",
      data: {
        subscriptionId: "sub_01",
        orgId: "acme-corp",
        planId: "team-private-repo",
        seats: 10,
        githubUsernames: ["alice"],
      },
    });

    const badRes = await handleMorWebhook(
      body,
      { signature: "sha256=deadbeef", idempotencyKey: "evt_bad_sig_01" },
      config
    );
    assert.equal(badRes.statusCode, 401);
    assert.equal(badRes.status, "rejected");
    assert.equal(githubCalls.length, 0);
    assert.equal(verifyAuditLogChain(auditPath).valid, true);
    assert.equal(verifyAuditLogChain(auditPath).entryCount, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("2. Grants read-only seat access, rotates on update, revokes on cancellation/refund, and enforces duplicate idempotency", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "license-ops-test-"));
  const auditPath = path.join(tmpDir, "soc2-audit.jsonl");
  try {
    const { config, githubCalls } = makeTestHarness(auditPath);

    // (a) subscription.created -> grants read-only GitHub access + issues signed license token
    const createBody = JSON.stringify({
      id: "evt_sub_created_01",
      type: "subscription.created",
      data: {
        subscriptionId: "sub_acme_01",
        orgId: "acme-corp",
        planId: "team-private-repo",
        seats: 15,
        githubUsernames: ["alice", "bob"],
      },
    });
    const createSig = signWebhookPayload(createBody, WEBHOOK_SECRET);
    const createRes = await handleMorWebhook(
      createBody,
      { signature: createSig, idempotencyKey: "evt_sub_created_01" },
      config
    );

    assert.equal(createRes.statusCode, 200);
    assert.equal(createRes.status, "processed");
    assert.equal(createRes.action, "seat_granted");
    assert.ok(createRes.token.startsWith("eas_lic_"));
    assert.equal(githubCalls.length, 2);
    assert.deepEqual(githubCalls[0], {
      op: "grant_pull",
      repo: "enterprise-agent-suite/marketplace-enterprise",
      user: "alice",
    });

    const verified1 = verifyLicenseToken(createRes.token, LICENSE_SECRET, config.mcpStore.revokedIds);
    assert.equal(verified1.orgId, "acme-corp");
    assert.equal(verified1.seatLimit, 15);
    assert.equal(verified1.allowedMarketplaceTier, "private-team");

    // (b) Duplicate webhook replay -> idempotent no-op (no duplicate GitHub API calls or key rotation)
    const dupRes = await handleMorWebhook(
      createBody,
      { signature: createSig, idempotencyKey: "evt_sub_created_01" },
      config
    );
    assert.equal(dupRes.statusCode, 200);
    assert.equal(dupRes.status, "duplicate_ignored");
    assert.equal(githubCalls.length, 2, "Duplicate webhook must NOT trigger additional GitHub calls");

    // (c) subscription.updated -> rotates license key (revoking old ID) & updates seat cap
    const updateBody = JSON.stringify({
      id: "evt_sub_updated_02",
      type: "subscription.updated",
      data: {
        subscriptionId: "sub_acme_01",
        orgId: "acme-corp",
        planId: "enterprise-site-license",
        seats: 50,
        githubUsernames: ["alice", "bob", "carol"],
      },
    });
    const updateRes = await handleMorWebhook(
      updateBody,
      { signature: signWebhookPayload(updateBody, WEBHOOK_SECRET), idempotencyKey: "evt_sub_updated_02" },
      config
    );
    assert.equal(updateRes.statusCode, 200);
    assert.equal(updateRes.action, "seat_updated_and_key_rotated");
    assert.notEqual(updateRes.licenseId, createRes.licenseId);

    // Old rotated token is now revoked
    assert.throws(
      () => verifyLicenseToken(createRes.token, LICENSE_SECRET, config.mcpStore.revokedIds),
      (err) => err instanceof LicenseError && err.code === "LICENSE_REVOKED"
    );

    const verified2 = verifyLicenseToken(updateRes.token, LICENSE_SECRET, config.mcpStore.revokedIds);
    assert.equal(verified2.seatLimit, 50);
    assert.equal(verified2.allowedMarketplaceTier, "private-enterprise");

    // (d) subscription.revoked -> revokes GitHub access and revokes active MCP license token
    const revokeBody = JSON.stringify({
      id: "evt_sub_revoked_03",
      type: "subscription.revoked",
      data: {
        subscriptionId: "sub_acme_01",
        orgId: "acme-corp",
        planId: "enterprise-site-license",
        seats: 50,
        githubUsernames: ["alice", "bob", "carol"],
      },
    });
    const revokeRes = await handleMorWebhook(
      revokeBody,
      { signature: signWebhookPayload(revokeBody, WEBHOOK_SECRET), idempotencyKey: "evt_sub_revoked_03" },
      config
    );
    assert.equal(revokeRes.statusCode, 200);
    assert.equal(revokeRes.action, "seat_and_license_revoked");
    assert.equal(githubCalls.filter((c) => c.op === "revoke").length, 3);

    assert.throws(
      () => verifyLicenseToken(updateRes.token, LICENSE_SECRET, config.mcpStore.revokedIds),
      (err) => err instanceof LicenseError && err.code === "LICENSE_REVOKED"
    );

    // (e) Verify tamper-evident SOC 2 JSONL audit log chain
    const chain = verifyAuditLogChain(auditPath);
    assert.equal(chain.valid, true);
    assert.equal(chain.entryCount, 3);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
