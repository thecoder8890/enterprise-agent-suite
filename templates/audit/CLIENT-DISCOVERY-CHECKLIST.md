# Client Discovery Checklist — 30-Minute Working Call

**Engagement**: Fixed-Price Enterprise Agent Readiness Audit (3–5 Days)  
**Client / Org**: `[Client Name]`  
**Date & Attendees**: `[Date]` — `[VP Eng / Platform Lead / AppSec / CISO Delegate]`

## 1. Engineering Stack & Repository Footprint (5 min)
- [ ] Primary languages & frameworks (e.g., Java/Spring, TypeScript/Node, Python, COBOL/DB2, Terraform):
- [ ] Source control platform (GitHub.com, GHES, GitLab self-managed, Bitbucket):
- [ ] Total active repositories / monorepos in scope for the pilot:
- [ ] CI/CD runners & existing SAST/DAST tools (Semgrep, CodeQL, Snyk, Trivy):
- [ ] Target AI coding harnesses in use or evaluated (Claude Code, OpenAI Codex CLI, both):

## 2. Seat Count, Token Spend & Licensing Baseline (5 min)
- [ ] Active developer seats using AI coding tools today:
- [ ] Current monthly seat + API/token spend per developer vs. **\$150–\$250/dev/mo** enterprise baseline:
- [ ] Procurement tier (Team vs. Enterprise, ZDR / approval-based ZDR requirements):
- [ ] Shadow AI usage (developer-installed MCP servers, personal API keys, local hooks):

## 3. Delivery & PR Review Bottlenecks (10 min)
- [ ] Current PR median cycle time & review backlog pain points:
- [ ] Highest-cost defect or incident class in the last 90 days (security regression, broken deploy, flaky tests, legacy outage):
- [ ] Infrastructure / deployment change risk (Terraform, Kubernetes, GitHub Actions drift):
- [ ] Legacy modernization backlog or testing coverage gaps blocking releases:
- [ ] Candidate pilot team (5–15 engineers) and top 2 workflows to automate first:

## 4. CISO & Platform Security Sign-Off Criteria (10 min)
- [ ] MDM / endpoint policy deployment method (Jamf, Intune, Kandji, Ansible):
- [ ] Mandatory controls required before production rollout:
  - [ ] OS sandboxing enabled & fail-closed (`sandbox.enabled: true`, `failIfUnavailable: true`)
  - [ ] Secret-read blocking (`.env`, `.ssh`, `.aws`, `secrets/**`)
  - [ ] Cryptographic MCP schema-hash pinning (`mcp-tools.lock.json`)
  - [ ] Private plugin marketplace with 40-char commit SHA pinning
  - [ ] CycloneDX AIBOM & OWASP AISVS adversarial probe report
  - [ ] Fork-PR blocking & scrubbed CI environments
- [ ] Audit/compliance frameworks governing sign-off (SOC 2 Type II, ISO 27001, EU AI Act, ISO 42001, NIST AI):
- [ ] Named security approver & target sign-off date:

## Next Steps (End of Call)
1. Grant read-only access (or mirror snapshot) for the 1–3 pilot repositories.
2. Execute `node scripts/audit-repo-agent-posture.mjs --target <repo> --out docs/audit/audit-findings.json`.
3. Schedule executive readout of `docs/audit/READINESS-AUDIT-REPORT.md` on Day 4 or Day 5.
