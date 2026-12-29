/**
 * Thin-Skill / Thick-MCP Authenticated Commercial Server
 * Node.js 20+ / TypeScript (zero external dependencies)
 *
 * Enforces:
 *   1. Startup fail-closed read-only role verification (readonly-guard.ts)
 *   2. Short-lived OAuth 2.1 bearer token + audience + revocable B2B license validation (auth.ts)
 *   3. Strict JSON Schema validation with additionalProperties: false (schemas.ts)
 *   4. Cryptographic per-tenant encryption isolation (HKDF-SHA256 + AES-256-GCM)
 */

import http from "node:http";
import crypto from "node:crypto";
import {
  authenticateRequest,
  AuthError,
  encryptForTenant,
  type AuthConfig,
} from "./auth.ts";
import {
  generateDeterministicSchemaManifest,
  SchemaValidationError,
  validateToolArguments,
} from "./schemas.ts";
import {
  createRoleScopedConnection,
  verifyReadOnlyStartupSelfTest,
  type RoleScopedConnection,
} from "./readonly-guard.ts";

export interface ServerDeps {
  authConfig: AuthConfig;
  readOnlyConnection: RoleScopedConnection;
  serverId?: string;
}

export async function handleMcpJsonRpc(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  deps: ServerDeps
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
  let req: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    req = JSON.parse(rawBody);
  } catch {
    return {
      statusCode: 400,
      body: { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
    };
  }

  const authHeader = Array.isArray(headers.authorization) ? headers.authorization[0] : headers.authorization;
  const licenseHeader = Array.isArray(headers["x-license-key"])
    ? headers["x-license-key"][0]
    : headers["x-license-key"];

  if (req.method === "initialize") {
    return {
      statusCode: 200,
      body: {
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: {
          protocolVersion: "2025-03-26",
          serverInfo: { name: deps.serverId || "licensed-enterprise-mcp", version: "0.1.0" },
          capabilities: { tools: {} },
        },
      },
    };
  }

  if (req.method === "tools/list") {
    try {
      authenticateRequest(authHeader, licenseHeader, deps.authConfig);
    } catch (err) {
      const ae = err instanceof AuthError ? err : new AuthError("AUTH_FAILED", String(err));
      return {
        statusCode: ae.statusCode,
        body: { jsonrpc: "2.0", id: req.id ?? null, error: { code: -32001, message: ae.message, data: { code: ae.code } } },
      };
    }

    const manifest = generateDeterministicSchemaManifest(deps.serverId || "licensed-enterprise-mcp");
    return {
      statusCode: 200,
      body: {
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: { tools: manifest.servers[0].tools },
      },
    };
  }

  if (req.method === "tools/call") {
    const toolName = String(req.params?.name || "");
    const args = req.params?.arguments ?? {};

    let toolDef;
    try {
      toolDef = validateToolArguments(toolName, args);
    } catch (err) {
      const msg = err instanceof SchemaValidationError ? err.message : String(err);
      return {
        statusCode: 400,
        body: { jsonrpc: "2.0", id: req.id ?? null, error: { code: -32602, message: msg } },
      };
    }

    let authCtx;
    try {
      authCtx = authenticateRequest(authHeader, licenseHeader, deps.authConfig, toolDef.requiredScope);
    } catch (err) {
      const ae = err instanceof AuthError ? err : new AuthError("AUTH_FAILED", String(err));
      return {
        statusCode: ae.statusCode,
        body: { jsonrpc: "2.0", id: req.id ?? null, error: { code: -32001, message: ae.message, data: { code: ae.code } } },
      };
    }

    // Execute read-only tools strictly via the verified read-only connection handle
    if (toolDef.annotations.readOnlyHint) {
      await deps.readOnlyConnection.executeRead(toolDef.name, { tenantId: authCtx.tenantId });
    }

    const encryptedAudit = encryptForTenant(
      deps.authConfig.masterEncryptionKey,
      authCtx.tenantId,
      JSON.stringify({ tool: toolDef.name, subject: authCtx.subject })
    );

    const typedArgs = args as Record<string, unknown>;
    let toolResult: Record<string, unknown>;

    if (toolDef.name === "evaluate_security_policy") {
      toolResult = { decision: "allow", risk_score: 12, findings: [] };
    } else if (toolDef.name === "verify_iac_blast_radius") {
      const destroys = Number(typedArgs.destroy_count ?? 0);
      const isProd = typedArgs.environment === "production";
      toolResult = {
        blast_radius: isProd && destroys > 0 ? "critical" : "low",
        blocked: isProd && destroys > 0,
        rationale: isProd && destroys > 0 ? "Production resource destruction requires out-of-band human approval." : "Safe read-only plan.",
      };
    } else if (toolDef.name === "compare_legacy_parity") {
      const matched = typedArgs.legacy_output_sha256 === typedArgs.modern_output_sha256;
      toolResult = { parity_verified: matched, discrepancy_count: matched ? 0 : 1 };
    } else {
      toolResult = {
        approval_id: `APR-${crypto.randomBytes(6).toString("hex")}`,
        status: "pending_human_review",
      };
    }

    return {
      statusCode: 200,
      body: {
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: {
          content: [{ type: "text", text: JSON.stringify(toolResult) }],
          structuredContent: toolResult,
          _meta: { tenant_id: authCtx.tenantId, encrypted_audit_iv: encryptedAudit.ivB64 },
        },
      },
    };
  }

  return {
    statusCode: 404,
    body: { jsonrpc: "2.0", id: req.id ?? null, error: { code: -32601, message: "Method not found" } },
  };
}

export async function createLicensedMcpHttpServer(deps: ServerDeps): Promise<http.Server> {
  // Mandatory fail-closed startup self-test before binding any port
  await verifyReadOnlyStartupSelfTest(deps.readOnlyConnection);

  return http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", readonly_role: deps.readOnlyConnection.roleName }));
      return;
    }

    if (req.method !== "POST" || req.url !== "/mcp") {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Not found" }));
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const MAX_BODY_BYTES = 65536;

    req.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        res.writeHead(413, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "Payload too large (max 64 KiB)" }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", async () => {
      if (res.writableEnded) return;
      const rawBody = Buffer.concat(chunks).toString("utf8");
      const result = await handleMcpJsonRpc(rawBody, req.headers, deps);
      res.writeHead(result.statusCode, { "content-type": "application/json" });
      res.end(JSON.stringify(result.body));
    });
  });
}

// Standalone entrypoint when invoked directly
if (process.argv[1] && process.argv[1].endsWith("server.ts")) {
  const port = Number(process.env.PORT || 8443);
  const readOnlyConn = createRoleScopedConnection({
    roleName: process.env.MCP_READONLY_ROLE || "eas_mcp_readonly",
    credentialType: "readonly-role",
    dbRolePermitsWrite: false,
  });

  const masterKey = crypto
    .createHash("sha256")
    .update(process.env.MCP_MASTER_KEY || "replace-with-kms-32-byte-secret")
    .digest();

  const authConfig: AuthConfig = {
    expectedIssuer: process.env.OAUTH_ISSUER || "https://auth.client-corp.internal",
    expectedAudience: process.env.OAUTH_AUDIENCE || "https://mcp-gateway.client-corp.internal/mcp",
    signingSecret: process.env.OAUTH_SIGNING_SECRET || "replace-with-jwks-or-kms-secret",
    maxTokenLifetimeSeconds: 3600,
    masterEncryptionKey: masterKey,
    licenses: new Map(),
  };

  createLicensedMcpHttpServer({ authConfig, readOnlyConnection: readOnlyConn })
    .then((srv) => {
      srv.listen(port, "0.0.0.0", () => {
        console.log(`Licensed MCP server listening on 0.0.0.0:${port} (read-only self-test PASSED)`);
      });
    })
    .catch((err) => {
      console.error(`FATAL: ${err.message}`);
      process.exit(2);
    });
}
