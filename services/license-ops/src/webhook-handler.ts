/**
 * Merchant-of-Record (Polar) Subscription Webhook Handler & Automated
 * Private-Repo / MCP License Provisioning Engine.
 *
 * Handles:
 *   - subscription.created
 *   - subscription.updated
 *   - subscription.revoked
 *   - order.refunded
 *
 * Enforces:
 *   - HMAC-SHA256 webhook signature verification (constant-time)
 *   - Strict idempotency key deduplication
 *   - Automated GitHub read-only collaborator/team grant & revocation
 *   - Automated MCP license token issuance, rotation, and revocation
 *   - Immutable hash-chained JSONL SOC 2 audit logging
 */

import crypto from "node:crypto";
import {
  appendAuditLog,
  generateLicenseToken,
  type LicensePayload,
  type LicensePlanId,
  type MarketplaceTier,
} from "./license-validator.ts";

export type WebhookEventType =
  | "subscription.created"
  | "subscription.updated"
  | "subscription.revoked"
  | "order.refunded";

export interface PlanEntitlement {
  planId: LicensePlanId;
  monthlyUsdPerSeat: number;
  allowedMarketplaceTier: MarketplaceTier;
  defaultTtlSeconds: number;
  mcpAllowedScopes: string[];
}

export const PLAN_ENTITLEMENTS: Record<LicensePlanId, PlanEntitlement> = {
  "team-private-repo": {
    planId: "team-private-repo",
    monthlyUsdPerSeat: 19,
    allowedMarketplaceTier: "private-team",
    defaultTtlSeconds: 35 * 24 * 60 * 60, // 35-day rolling window refreshed on billing cycle
    mcpAllowedScopes: ["mcp:security:read", "mcp:iac:read", "mcp:modernization:read"],
  },
  "enterprise-site-license": {
    planId: "enterprise-site-license",
    monthlyUsdPerSeat: 0, // Custom contract / site license
    allowedMarketplaceTier: "private-enterprise",
    defaultTtlSeconds: 365 * 24 * 60 * 60,
    mcpAllowedScopes: [
      "mcp:security:read",
      "mcp:iac:read",
      "mcp:modernization:read",
      "mcp:approvals:write",
    ],
  },
};

export interface MorWebhookEvent {
  id: string;
  type: WebhookEventType;
  data: {
    subscriptionId: string;
    orgId: string;
    planId: LicensePlanId;
    seats: number;
    githubUsernames: string[];
  };
}

export interface GitHubProvisioningClient {
  grantReadOnlyAccess(repoSlug: string, githubUsername: string): Promise<void>;
  revokeAccess(repoSlug: string, githubUsername: string): Promise<void>;
}

export interface McpLicenseStore {
  activeByOrg: Map<string, { token: string; payload: LicensePayload }>;
  revokedIds: Set<string>;
}

export interface WebhookHandlerConfig {
  webhookSecret: string;
  licenseSigningSecret: string;
  privateMarketplaceRepo: string; // e.g., "enterprise-agent-suite/marketplace-enterprise"
  auditLogPath: string;
  processedIdempotencyKeys: Set<string>;
  githubClient: GitHubProvisioningClient;
  mcpStore: McpLicenseStore;
}

export interface WebhookResult {
  statusCode: number;
  status: "processed" | "duplicate_ignored" | "rejected";
  action?: string;
  orgId?: string;
  licenseId?: string;
  token?: string;
  error?: string;
}

/**
 * Computes HMAC-SHA256 webhook signature (Polar / Standard Webhooks style).
 */
export function signWebhookPayload(rawBody: string, secret: string): string {
  return `sha256=${crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}

/**
 * Verifies HMAC-SHA256 webhook signature using constant-time comparison.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string
): boolean {
  if (!signatureHeader || !secret) return false;
  const providedHex = signatureHeader.startsWith("sha256=")
    ? signatureHeader.slice("sha256=".length)
    : signatureHeader;
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");

  const providedBuf = Buffer.from(providedHex, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Default GitHub REST API client enforcing strictly read-only (`permission: "pull"`) access.
 */
export function createGitHubRestClient(githubToken: string): GitHubProvisioningClient {
  const apiBase = "https://api.github.com";
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
  };

  return {
    async grantReadOnlyAccess(repoSlug: string, githubUsername: string) {
      const res = await fetch(`${apiBase}/repos/${repoSlug}/collaborators/${encodeURIComponent(githubUsername)}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ permission: "pull" }),
      });
      if (!res.ok) {
        throw new Error(`GitHub grant failed for ${githubUsername}: HTTP ${res.status}`);
      }
    },
    async revokeAccess(repoSlug: string, githubUsername: string) {
      const res = await fetch(`${apiBase}/repos/${repoSlug}/collaborators/${encodeURIComponent(githubUsername)}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok && res.status !== 404) {
        throw new Error(`GitHub revoke failed for ${githubUsername}: HTTP ${res.status}`);
      }
    },
  };
}

/**
 * Processes a Merchant-of-Record webhook event with signature validation,
 * idempotency deduplication, GitHub access provisioning/revocation,
 * MCP license key rotation/revocation, and immutable SOC 2 JSONL logging.
 */
export async function handleMorWebhook(
  rawBody: string,
  headers: { signature?: string; idempotencyKey?: string },
  config: WebhookHandlerConfig
): Promise<WebhookResult> {
  const nowIso = new Date().toISOString();

  if (!verifyWebhookSignature(rawBody, headers.signature, config.webhookSecret)) {
    appendAuditLog(config.auditLogPath, {
      timestamp: nowIso,
      eventType: "webhook.rejected",
      orgId: "unknown",
      actor: "mor-webhook",
      idempotencyKey: headers.idempotencyKey,
      detail: "Rejected webhook due to invalid or missing HMAC-SHA256 signature.",
    });
    return { statusCode: 401, status: "rejected", error: "Invalid webhook signature" };
  }

  let event: MorWebhookEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return { statusCode: 400, status: "rejected", error: "Malformed webhook JSON" };
  }

  const idempotencyKey = headers.idempotencyKey || event.id;
  if (!idempotencyKey) {
    return { statusCode: 400, status: "rejected", error: "Missing idempotency key or event.id" };
  }

  if (config.processedIdempotencyKeys.has(idempotencyKey)) {
    return {
      statusCode: 200,
      status: "duplicate_ignored",
      action: "idempotent_replay",
      orgId: event.data?.orgId,
    };
  }

  const { orgId, planId, seats, githubUsernames = [] } = event.data;
  const entitlement = PLAN_ENTITLEMENTS[planId];
  if (!entitlement) {
    return { statusCode: 400, status: "rejected", error: `Unknown planId: ${planId}` };
  }

  if (event.type === "subscription.created" || event.type === "subscription.updated") {
    const isUpdate = event.type === "subscription.updated";
    const prior = config.mcpStore.activeByOrg.get(orgId);
    if (prior) {
      // Rotate: revoke superseded license ID before issuing replacement
      config.mcpStore.revokedIds.add(prior.payload.licenseId);
    }

    for (const user of githubUsernames) {
      await config.githubClient.grantReadOnlyAccess(config.privateMarketplaceRepo, user);
    }

    const issued = generateLicenseToken(
      {
        orgId,
        planId,
        seatLimit: Math.max(1, Number(seats || 1)),
        allowedMarketplaceTier: entitlement.allowedMarketplaceTier,
        mcpAllowedScopes: entitlement.mcpAllowedScopes,
        ttlSeconds: entitlement.defaultTtlSeconds,
      },
      config.licenseSigningSecret
    );

    config.mcpStore.activeByOrg.set(orgId, issued);
    config.processedIdempotencyKeys.add(idempotencyKey);

    appendAuditLog(config.auditLogPath, {
      timestamp: nowIso,
      eventType: isUpdate ? "seat.updated" : "seat.granted",
      orgId,
      actor: "mor-webhook",
      idempotencyKey,
      licenseId: issued.payload.licenseId,
      planId,
      seatLimit: issued.payload.seatLimit,
      githubTargets: githubUsernames,
      detail: `${isUpdate ? "Updated" : "Granted"} read-only access to ${config.privateMarketplaceRepo} and ${
        isUpdate ? "rotated" : "issued"
      } MCP license token.`,
    });

    return {
      statusCode: 200,
      status: "processed",
      action: isUpdate ? "seat_updated_and_key_rotated" : "seat_granted",
      orgId,
      licenseId: issued.payload.licenseId,
      token: issued.token,
    };
  }

  if (event.type === "subscription.revoked" || event.type === "order.refunded") {
    for (const user of githubUsernames) {
      await config.githubClient.revokeAccess(config.privateMarketplaceRepo, user);
    }

    const prior = config.mcpStore.activeByOrg.get(orgId);
    let revokedLicenseId: string | undefined;
    if (prior) {
      revokedLicenseId = prior.payload.licenseId;
      config.mcpStore.revokedIds.add(revokedLicenseId);
      config.mcpStore.activeByOrg.delete(orgId);
    }

    config.processedIdempotencyKeys.add(idempotencyKey);

    appendAuditLog(config.auditLogPath, {
      timestamp: nowIso,
      eventType: "seat.revoked",
      orgId,
      actor: "mor-webhook",
      idempotencyKey,
      licenseId: revokedLicenseId,
      planId,
      githubTargets: githubUsernames,
      detail: `Revoked GitHub access to ${config.privateMarketplaceRepo} and revoked MCP license due to ${event.type}.`,
    });

    return {
      statusCode: 200,
      status: "processed",
      action: "seat_and_license_revoked",
      orgId,
      licenseId: revokedLicenseId,
    };
  }

  return { statusCode: 400, status: "rejected", error: `Unsupported event type: ${event.type}` };
}
