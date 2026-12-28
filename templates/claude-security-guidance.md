# Enterprise Security Guidance & Threat Model

> Copy this template to `.claude/claude-security-guidance.md` in your target repository and customize each section. The `owasp-pr-security-review` skill and `security-reviewer` subagent cross-reference this file during every PR review.

## 1. System Overview & Trust Boundaries

| Boundary | Untrusted Source | Trusted Target | Required Control |
| :--- | :--- | :--- | :--- |
| Public Edge | Internet / Browser / Mobile | API Gateway / BFF | TLS 1.3, WAF, rate limiting, strict schema validation |
| Authentication | External IdP / OAuth / OIDC | Session / Token Verifier | Short-lived signed JWTs (`RS256`/`ES256`), audience & issuer checks |
| Authorization | Authenticated User | Tenant / Resource Data | Server-side RBAC/ABAC + object-level ownership check (anti-IDOR) |
| Service-to-Service | Internal Microservices | Core APIs / Databases | mTLS or signed workload identity, least-privilege IAM roles |
| AI / Agent Layer | User Prompts, PRs, Web/RAG Data | LLM & Tool Executors | Strict data/instruction separation, tool allowlists, HITL on destructive ops |

## 2. PII, Payment & Regulated Data Zones

Classify sensitive paths, database tables, and services so reviewers automatically escalate exposure risks:

- **Payment / PCI-DSS Zone** (e.g., `src/billing/`, `src/payments/`, PAN/CVV/tokenized cards):
  - Never log raw payment payloads, card numbers, or webhook signing secrets.
  - Require idempotency keys and atomic database transactions (no TOCTOU balance/refund races).
- **PII / GDPR / CCPA Zone** (e.g., `src/users/`, `src/identity/`, email, phone, SSN/tax IDs, government IDs):
  - Encrypt at rest (KMS-managed AES-256-GCM) and in transit (TLS 1.2+ / 1.3).
  - Redact all PII before structured logging, analytics export, or LLM prompt inclusion.
- **Secrets & Key Material**:
  - Must be loaded exclusively from secret managers (Vault, AWS Secrets Manager, GCP Secret Manager) or runtime env injection.
  - Zero hardcoded secrets in source, tests, fixtures, CI configs, or container images.

## 3. Prohibited Cryptography & Code Patterns

Any occurrence of the following patterns must be flagged as **High** or **Critical**:

- **Prohibited Cryptography**:
  - MD5 or SHA-1 for passwords, signatures, or integrity checks (use Argon2id / bcrypt / scrypt for passwords; SHA-256+ for integrity).
  - AES-ECB mode, static/hardcoded IVs or salts, RC4, DES/3DES, RSA < 2048-bit.
  - Non-cryptographic PRNG (`Math.random()`, Python `random`) for tokens, nonces, OTPs, or session IDs.
  - Disabled TLS verification (`NODE_TLS_REJECT_UNAUTHORIZED=0`, `verify=False`, `InsecureSkipVerify: true`).
- **Prohibited Code & Runtime Patterns**:
  - Dynamic code execution on untrusted input (`eval`, `new Function`, `exec`, `pickle.loads`, `yaml.load` without `SafeLoader`, unsafe Java/PHP deserialization).
  - String-concatenated SQL/NoSQL/LDAP/shell queries without parameterization.
  - Unescaped HTML/DOM injection (`innerHTML`, `dangerouslySetInnerHTML`, `v-html`) without strict sanitization.
  - Passing raw LLM output directly to shell, SQL, filesystem, or privileged agent tools without schema validation and allowlist enforcement.
  - Unpinned third-party GitHub Actions (must pin to full 40-character commit SHA).

## 4. Accepted Risk & Suppression Policy

No AI reviewer, automated script, or developer may silently suppress a security finding.

1. **Mandatory Human Sign-Off**: Every suppressed finding must be recorded in the PR's **Suppression Audit Log** with:
   - Finding ID and OWASP / scanner rule reference
   - Full name of an authorized Security Engineer or Engineering Manager
   - Approval date (`YYYY-MM-DD`)
   - Concrete rationale and compensating control
2. **Time-Bounded Exceptions**: Accepted risks expire automatically after **90 days** (30 days for High severity; **Critical** findings cannot be waived without CISO/VP Security written sign-off).
3. **Active Register**:

| Risk ID | Scope / File | Severity | Approved By | Approved Date | Expiry Date | Compensating Control |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| _Example: RISK-001_ | _src/legacy/xml.ts_ | _Medium_ | _Jane Doe (AppSec)_ | _2026-01-15_ | _2026-04-15_ | _External entities disabled at parser + internal-only ingress_ |
