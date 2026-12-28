# Enterprise OpenTelemetry, Managed Policy & Transcript Retention Guide

This guide covers deploying non-overridable MDM/admin policies and privacy-preserving OpenTelemetry (OTel) audit logging for **Claude Code (v2.1.277+)** and **OpenAI Codex CLI (v0.176.0+)**.

## 1. Admin Deployment Paths (Non-Overridable)

| Harness | Platform | Target Path | Permissions |
| :--- | :--- | :--- | :--- |
| Claude Code | macOS (MDM / Jamf / Kandji) | `/Library/Application Support/ClaudeCode/managed-settings.json` | `root:wheel` (`0644`) |
| Claude Code | macOS (MCP Allowlist) | `/Library/Application Support/ClaudeCode/managed-mcp.json` | `root:wheel` (`0644`) |
| Claude Code | Linux (Ansible / Chef / Puppet) | `/etc/claude-code/managed-settings.json` | `root:root` (`0644`) |
| Claude Code | Linux (MCP Allowlist) | `/etc/claude-code/managed-mcp.json` | `root:root` (`0644`) |
| Codex CLI | Linux & macOS (Local / MDM) | `/etc/codex/requirements.toml` | `root:root` (`0644`) |

> **Codex Auth Note**: `allowed_login_methods` and `allowed_chatgpt_workspaces` must be deployed locally in `/etc/codex/requirements.toml` or via macOS MDM managed preferences so developers cannot override workspace restrictions.

## 2. Environment Variables & Privacy Controls

Render client-specific configs using `scripts/render-client-policies.mjs`, which embeds these required environment variables:

```bash
# Scrub inherited secrets from child tool subprocesses in Claude Code
export CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1

# Enable structured OpenTelemetry audit logs
export CLAUDE_CODE_ENABLE_TELEMETRY=1
export OTEL_LOGS_EXPORTER=otlp
export OTEL_LOG_TOOL_DETAILS=1
export OTEL_EXPORTER_OTLP_ENDPOINT="https://otel.acme-corp.internal:4318"
```

- **Prompt Privacy**: Codex CLI sets `log_user_prompt = false` under `[otel]` so tool invocations, denials, and latencies are audited without exporting raw prompt text or proprietary source snippets to SIEM/log lakes.
- **Local Transcript Retention**: Claude Code enforces `cleanupPeriodDays` (default `30`, configurable per client compliance policy in `render-client-policies.mjs`) to automatically purge local session transcripts.

## 3. Generating Tailored Client Policies

```bash
node scripts/render-client-policies.mjs \
  --config enterprise/policies/examples/acme-corp.config.json \
  --out-dir dist/policies/acme-corp
```

Verify zero `<...>` placeholders remain and validate rendered JSON/TOML outputs before pushing via MDM or configuration management.
