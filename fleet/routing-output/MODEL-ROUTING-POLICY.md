# Tiered Model-Routing Policy & Modeled Token Savings

> **Label**: Modeled Token-Routing Scenario (50 developers, 8M input / 2M output tokens per dev/month).

## Tiered Routing Table

| Workload Class | Share | Claude Code Model | Codex CLI Model |
| :--- | ---: | :--- | :--- |
| Linting, triage, log parsing | 55% | `claude-haiku-5-5` ($0.10 / $0.50 per 1M) | `gpt-5.6-luna` ($0.20 / $1.20 per 1M) |
| Standard feature TDD, PR review | 35% | `claude-sonnet-5-5` ($0.80 / $4.00 per 1M) | `gpt-6.2-sol` ($1.50 / $6.00 per 1M) |
| Complex multi-service refactoring, legacy architecture | 10% | `claude-opus-5-5` ($4.00 / $20.00 per 1M) | `gpt-6.2-astra` ($10.00 / $50.00 per 1M) |

## Modeled Monthly Token Cost Comparison

| Harness | All-Frontier Monthly | Tiered Routing Monthly | Modeled Monthly Savings |
| :--- | ---: | ---: | ---: |
| Claude Code | $3,600 | $661.5 | **$2,938.5 (81.6%)** |
| OpenAI Codex CLI | $9,000 | $1,430 | **$7,570 (84.1%)** |
