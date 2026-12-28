---
name: predeploy-iac-guardrail
description: Enforce a fail-closed Infrastructure-as-Code workflow that generates declarative Terraform, OpenTofu, Helm, and Kubernetes manifests, restricts local execution to read-only plan/diff/validate commands, blocks direct cloud mutations, and requires a Blast-Radius Pre-Deploy Checklist before opening an IaC PR.
license: MIT
compatibility: claude-code>=2.1.277, codex-cli>=0.176.0
metadata:
  owner: platform-infrastructure
  domain: iac-guardrails
  version: "0.1.0"
  enforcement: "fail-closed"
allowed-tools: Read, Write, Edit, Grep, Glob, Bash
---

# Pre-Deployment Infrastructure Guardrail

Follow this fail-closed Infrastructure-as-Code workflow for all Terraform, OpenTofu, Helm, Kubernetes, cloud CLI, and CI/CD pipeline changes.

## Core Rules

1. **Declarative Authoring Only**: Generate or update declarative Terraform (`.tf`), OpenTofu, Helm charts, and Kubernetes YAML manifests in version control. Never mutate live cloud resources imperatively from a local coding session.
2. **Read-Only Local Commands Only**: Limit local execution to read-only inspection and validation:
   - `terraform fmt -check`, `terraform validate`, `terraform plan`, `terraform show`
   - `tofu fmt -check`, `tofu validate`, `tofu plan`
   - `helm lint`, `helm template`, `helm diff`
   - `kubectl diff`, `kubectl get`, `kubectl describe`
3. **Prohibited Direct Mutations**: Never run `terraform apply`, `terraform destroy`, `tofu apply`, `tofu destroy`, `kubectl apply`, `kubectl delete`, or mutating `aws` / `gcloud` CLI or MCP commands from local sessions. All deployments must execute through governed CI/CD pipelines after PR review.
4. **Protected CI & State Files**: Never edit `.github/workflows/`, `.gitlab-ci.yml`, `terraform.tfstate*`, or `.env*` without explicit human approval outside the automated session.
5. **Policy Precedence**: Repository policy at `.guardrail/policy.json` (modeled on `templates/policy.json`) can only **tighten** local developer settings—never loosen `enforce` mode or remove built-in deny rules.

## Mandatory Blast-Radius Pre-Deploy Checklist

Before opening or approving any IaC pull request, produce and attach this completed checklist:

### 1. Affected Resources & Blast Radius
- Exact plan counts: `create`, `update`, `replace` (destroy + recreate), and `destroy`.
- Explicit list of stateful or high-impact resources touched (databases, KMS keys, IAM policies, VPC/subnets, ingress/DNS, secrets).
- Blast-radius tier: `LOW` (additive/non-prod) | `MEDIUM` (in-place prod update) | `HIGH` (stateful replacement, IAM/network, or destruction).

### 2. State-File Lock & Drift Check
- Confirm remote state backend lock is healthy and not force-unlocked.
- Confirm no local `terraform.tfstate*` files are modified or staged in git.
- Confirm drift check (`terraform plan -refresh-only` or equivalent) shows no unexpected out-of-band changes.

### 3. Rollback Plan
- Exact revert steps (git revert + CI re-apply, Helm rollback revision, or snapshot restore procedure).
- Estimated Recovery Time Objective (RTO) and whether data migration/backward compatibility is preserved.

### 4. Change-Freeze & Human Approval Check
- Verify current UTC timestamp against `.guardrail/policy.json` `freezeWindows`.
- Confirm whether `prodMarkers` or `alwaysHumanPatterns` are triggered; if so, require out-of-band human sign-off (or `APPROVAL_WEBHOOK_URL` broker approval with a 4-hour timeout window for unattended runs) before merge.
