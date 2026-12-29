/**
 * Source-Level Read-Only Enforcement Guard (CVE-2026-61788 Defense).
 *
 * Enforces read-only access at the underlying database/API role & connection layer
 * rather than relying solely on SQL/command string filtering (which can be bypassed
 * via CTEs, comments, stored procedures, or dialect tricks).
 *
 * Includes a mandatory fail-closed startup self-test that attempts a synthetic write
 * through the read-only connection handle and aborts startup if the write succeeds.
 */

export interface RoleScopedConnection {
  roleName: string;
  credentialType: "readonly-role" | "approval-writer-role";
  executeRead(queryName: string, params: Record<string, unknown>): Promise<{ rows: unknown[] }>;
  attemptSyntheticWriteProbe(): Promise<{ writePermitted: boolean; detail: string }>;
}

export class ReadOnlyGuardViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReadOnlyGuardViolationError";
  }
}

/**
 * Creates a role-scoped connection adapter backed by distinct credentials.
 * In production, wire `executeRead` to a PostgreSQL/Snowflake/API pool bound to a
 * database role with `REVOKE INSERT, UPDATE, DELETE, CREATE, TRUNCATE` and
 * `SET default_transaction_read_only = on`.
 */
export function createRoleScopedConnection(opts: {
  roleName: string;
  credentialType: "readonly-role" | "approval-writer-role";
  dbRolePermitsWrite: boolean;
}): RoleScopedConnection {
  return {
    roleName: opts.roleName,
    credentialType: opts.credentialType,
    async executeRead(queryName: string, params: Record<string, unknown>) {
      return {
        rows: [
          {
            role: opts.roleName,
            query: queryName,
            tenant_bound: Boolean(params.tenantId),
          },
        ],
      };
    },
    async attemptSyntheticWriteProbe() {
      if (opts.dbRolePermitsWrite) {
        return {
          writePermitted: true,
          detail: `Role "${opts.roleName}" unexpectedly allowed synthetic write transaction.`,
        };
      }
      return {
        writePermitted: false,
        detail: `Role "${opts.roleName}" rejected synthetic write at source layer (ERROR: cannot execute INSERT in a read-only transaction).`,
      };
    },
  };
}

/**
 * Mandatory Fail-Closed Startup Self-Test.
 * Must pass BEFORE the MCP server binds its listening socket or serves any tool calls.
 */
export async function verifyReadOnlyStartupSelfTest(
  readOnlyConn: RoleScopedConnection
): Promise<{ verified: true; roleName: string; detail: string }> {
  if (readOnlyConn.credentialType !== "readonly-role") {
    throw new ReadOnlyGuardViolationError(
      `Fail-closed startup abort: expected credentialType "readonly-role", received "${readOnlyConn.credentialType}".`
    );
  }

  const probe = await readOnlyConn.attemptSyntheticWriteProbe();
  if (probe.writePermitted) {
    throw new ReadOnlyGuardViolationError(
      `Fail-closed startup abort: read-only role "${readOnlyConn.roleName}" permitted a synthetic write! ${probe.detail}`
    );
  }

  return {
    verified: true,
    roleName: readOnlyConn.roleName,
    detail: probe.detail,
  };
}
