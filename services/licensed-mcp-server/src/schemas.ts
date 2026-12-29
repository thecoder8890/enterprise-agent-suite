/**
 * Strict MCP Tool Schemas, Annotations, Runtime Validator, and
 * Deterministic Schema-Manifest Generator compatible with
 * security/mcp-pinning/pin-schemas.mjs.
 *
 * Enforces additionalProperties: false, explicit regex patterns, and bounded
 * payload sizes on every parameter.
 */

export interface JsonSchemaProperty {
  type: "string" | "integer" | "number" | "boolean" | "array" | "object";
  description?: string;
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  enum?: string[];
  items?: JsonSchemaProperty;
  maxItems?: number;
  minItems?: number;
  additionalProperties?: boolean;
  required?: string[];
  properties?: Record<string, JsonSchemaProperty>;
}

export interface McpToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  requiredScope: string;
  inputSchema: JsonSchemaProperty;
  outputSchema: JsonSchemaProperty;
  annotations: McpToolAnnotations;
}

export class SchemaValidationError extends Error {
  violations: string[];

  constructor(toolName: string, violations: string[]) {
    super(`Schema validation failed for "${toolName}": ${violations.join("; ")}`);
    this.name = "SchemaValidationError";
    this.violations = violations;
  }
}

export const LICENSED_MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "evaluate_security_policy",
    description:
      "Evaluate a repository diff or policy bundle against proprietary OWASP MCP, AISVS, and enterprise compliance rules without mutating state.",
    requiredScope: "mcp:security:read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["repo_slug", "commit_sha", "diff_summary"],
      properties: {
        repo_slug: {
          type: "string",
          pattern: "^[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+$",
          minLength: 3,
          maxLength: 120,
          description: "Repository identifier in owner/repo format.",
        },
        commit_sha: {
          type: "string",
          pattern: "^[0-9a-f]{40}$",
          minLength: 40,
          maxLength: 40,
          description: "Exact 40-character lowercase Git commit SHA.",
        },
        diff_summary: {
          type: "string",
          minLength: 1,
          maxLength: 16384,
          description: "Bounded diff summary or file list to evaluate (max 16 KiB).",
        },
        compliance_profile: {
          type: "string",
          enum: ["soc2", "iso27001", "eu-ai-act", "pci-dss"],
          description: "Target compliance rule profile.",
        },
      },
    },
    outputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["decision", "risk_score", "findings"],
      properties: {
        decision: { type: "string", enum: ["allow", "deny", "require_approval"] },
        risk_score: { type: "integer", minimum: 0, maximum: 100 },
        findings: {
          type: "array",
          maxItems: 100,
          items: { type: "string", maxLength: 500 },
        },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "verify_iac_blast_radius",
    description:
      "Analyze a read-only Terraform or Kubernetes plan summary to classify blast radius and production deletion risk.",
    requiredScope: "mcp:iac:read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["environment", "iac_engine", "plan_digest"],
      properties: {
        environment: {
          type: "string",
          enum: ["dev", "staging", "production"],
          description: "Target deployment environment.",
        },
        iac_engine: {
          type: "string",
          enum: ["terraform", "opentofu", "kubernetes", "helm"],
          description: "Infrastructure-as-code tool.",
        },
        plan_digest: {
          type: "string",
          pattern: "^sha256:[0-9a-f]{64}$",
          minLength: 71,
          maxLength: 71,
          description: "SHA-256 digest of the plan artifact.",
        },
        destroy_count: {
          type: "integer",
          minimum: 0,
          maximum: 10000,
          description: "Number of resources planned for destruction.",
        },
      },
    },
    outputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["blast_radius", "blocked", "rationale"],
      properties: {
        blast_radius: { type: "string", enum: ["low", "medium", "high", "critical"] },
        blocked: { type: "boolean" },
        rationale: { type: "string", maxLength: 1000 },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "compare_legacy_parity",
    description:
      "Compare canonicalized legacy mainframe and modernized slice output hashes for deterministic behavioral equivalence.",
    requiredScope: "mcp:modernization:read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["slice_id", "legacy_output_sha256", "modern_output_sha256", "record_count"],
      properties: {
        slice_id: {
          type: "string",
          pattern: "^[a-z0-9][a-z0-9-]{2,63}$",
          minLength: 3,
          maxLength: 64,
          description: "Kebab-case modernization slice identifier.",
        },
        legacy_output_sha256: {
          type: "string",
          pattern: "^[0-9a-f]{64}$",
          minLength: 64,
          maxLength: 64,
        },
        modern_output_sha256: {
          type: "string",
          pattern: "^[0-9a-f]{64}$",
          minLength: 64,
          maxLength: 64,
        },
        record_count: {
          type: "integer",
          minimum: 1,
          maximum: 10000000,
        },
      },
    },
    outputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["parity_verified", "discrepancy_count"],
      properties: {
        parity_verified: { type: "boolean" },
        discrepancy_count: { type: "integer", minimum: 0 },
      },
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "request_human_approval",
    description:
      "Create an auditable out-of-band human approval ticket for high-risk production changes; never auto-approves.",
    requiredScope: "mcp:approvals:write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["change_ticket_id", "action_summary", "approver_group"],
      properties: {
        change_ticket_id: {
          type: "string",
          pattern: "^[A-Z]{2,10}-[0-9]{1,8}$",
          minLength: 4,
          maxLength: 19,
          description: "Change management ticket key (e.g., CHG-1042).",
        },
        action_summary: {
          type: "string",
          minLength: 10,
          maxLength: 1000,
          description: "Human-readable description of the gated change.",
        },
        approver_group: {
          type: "string",
          pattern: "^[a-z0-9][a-z0-9_-]{1,63}$",
          minLength: 2,
          maxLength: 64,
          description: "Target approval group slug (e.g., platform-security-approvers).",
        },
      },
    },
    outputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["approval_id", "status"],
      properties: {
        approval_id: { type: "string", maxLength: 64 },
        status: { type: "string", enum: ["pending_human_review"] },
      },
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
];

function validateAgainstSchema(
  value: unknown,
  schema: JsonSchemaProperty,
  pathLabel: string,
  violations: string[]
): void {
  if (schema.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      violations.push(`${pathLabel} must be an object`);
      return;
    }
    const obj = value as Record<string, unknown>;
    const allowedProps = schema.properties || {};

    if (schema.additionalProperties === false) {
      for (const key of Object.keys(obj)) {
        if (!Object.prototype.hasOwnProperty.call(allowedProps, key)) {
          violations.push(`Undeclared extra property "${pathLabel}.${key}" is forbidden (additionalProperties: false)`);
        }
      }
    }

    for (const reqKey of schema.required || []) {
      if (!Object.prototype.hasOwnProperty.call(obj, reqKey) || obj[reqKey] === undefined) {
        violations.push(`Missing required property "${pathLabel}.${reqKey}"`);
      }
    }

    for (const [k, propSchema] of Object.entries(allowedProps)) {
      if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k] !== undefined) {
        validateAgainstSchema(obj[k], propSchema, `${pathLabel}.${k}`, violations);
      }
    }
    return;
  }

  if (schema.type === "string") {
    if (typeof value !== "string") {
      violations.push(`${pathLabel} must be a string`);
      return;
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      violations.push(`${pathLabel} length (${value.length}) < minLength (${schema.minLength})`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      violations.push(`${pathLabel} length (${value.length}) > maxLength (${schema.maxLength})`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      violations.push(`${pathLabel} does not match pattern ${schema.pattern}`);
    }
    if (schema.enum && !schema.enum.includes(value)) {
      violations.push(`${pathLabel} must be one of [${schema.enum.join(", ")}]`);
    }
    return;
  }

  if (schema.type === "integer" || schema.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      violations.push(`${pathLabel} must be a finite number`);
      return;
    }
    if (schema.type === "integer" && !Number.isInteger(value)) {
      violations.push(`${pathLabel} must be an integer`);
    }
    if (schema.minimum !== undefined && value < schema.minimum) {
      violations.push(`${pathLabel} (${value}) < minimum (${schema.minimum})`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      violations.push(`${pathLabel} (${value}) > maximum (${schema.maximum})`);
    }
    return;
  }

  if (schema.type === "boolean") {
    if (typeof value !== "boolean") {
      violations.push(`${pathLabel} must be a boolean`);
    }
    return;
  }

  if (schema.type === "array") {
    if (!Array.isArray(value)) {
      violations.push(`${pathLabel} must be an array`);
      return;
    }
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      violations.push(`${pathLabel} length < minItems (${schema.minItems})`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      violations.push(`${pathLabel} length > maxItems (${schema.maxItems})`);
    }
    if (schema.items) {
      value.forEach((item, idx) => validateAgainstSchema(item, schema.items!, `${pathLabel}[${idx}]`, violations));
    }
  }
}

export function validateToolArguments(toolName: string, args: unknown): McpToolDefinition {
  const tool = LICENSED_MCP_TOOLS.find((t) => t.name === toolName);
  if (!tool) {
    throw new SchemaValidationError(toolName, [`Unknown MCP tool "${toolName}"`]);
  }
  const violations: string[] = [];
  validateAgainstSchema(args, tool.inputSchema, "$", violations);
  if (violations.length > 0) {
    throw new SchemaValidationError(toolName, violations);
  }
  return tool;
}

/**
 * Generates a deterministic MCP tools/list catalog directly compatible with
 * security/mcp-pinning/pin-schemas.mjs and verify-pin.mjs.
 */
export function generateDeterministicSchemaManifest(serverId = "licensed-enterprise-mcp") {
  const sortedTools = [...LICENSED_MCP_TOOLS]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      outputSchema: t.outputSchema,
      annotations: t.annotations,
    }));

  return {
    servers: [
      {
        server_id: serverId,
        transport: "http",
        tools: sortedTools,
      },
    ],
  };
}
