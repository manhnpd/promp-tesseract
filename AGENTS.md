# AGENTS.md

This repo follows the [Claude Code Agent Development Kit](https://docs.claude.com/en/docs/claude-code/agent-sdk/overview) — five layers, each with its own scope and contract.

The full per-layer spec lives in `.claude/` (gitignored by design — agent config is per-developer, not per-repo). The README in that directory walks through the architecture and how to use each layer. This file is the committed, version-controlled summary so reviewers can see what the team is using without checking out the developer's local config.

| Layer | Path (local) | Purpose | Committed? |
|---|---|---|---|
| **1 — Memory** | `CLAUDE.md` (root) | Project constitution: architecture rules, naming, repo map, conventions. Always loaded into context. | ✅ committed |
| **2 — Skills** | `.claude/skills/` | On-demand task knowledge via description matching. Auto-invoked when user query matches. | ❌ gitignored (per-developer) |
| **3 — Hooks** | `.claude/hooks/` | Guardrails: PreToolUse (block destructive ops), PostToolUse (remind tests), Stop (session summary). | ❌ gitignored |
| **4 — Subagents** | `.claude/subagents/` | Delegation with custom context windows + permissions. `code-reviewer`, `test-runner`, `explorer`. | ❌ gitignored |
| **5 — Plugins** | `.claude/plugins/` | Distribution packaging (manifest + hook wiring) for marketplace / team install. | ❌ gitignored |

## How a new Claude session uses these

When a Claude Code session starts in this repo:

1. **Layer 1 loads automatically** — `CLAUDE.md` is read at session start. Every architectural rule, naming convention, and route map the agent needs is here.
2. **Layer 2 fires on user intent** — when the user says "tối ưu prompt" / "enhance" / "rewrite", the `promp-enhance` skill auto-loads with its workflow + curl reference.
3. **Layer 3 fires on tool calls** — every `Bash` invocation runs through `pre-commit-quality.sh`. Every Edit on `src/lib/*` runs through `post-edit-coverage.sh`. Session end runs `stop-summary.sh`.
4. **Layer 4 fires on demand** — the main agent can spawn `code-reviewer` (read-only review), `test-runner` (run + report), or `explorer` (fast lookup) instead of starting a fresh subagent each time.
5. **Layer 5 is shipping-only** — the `promp-tesseract/` plugin directory is what gets distributed to other teams via Vercel Marketplace or a github install link.

## What the team maintains in source control

`CLAUDE.md` only. When a new architectural decision is made (new repo boundary, new env var, new framework), update `CLAUDE.md` in the same commit. The Phase A→E work in `docs/decisions/` is the historical record; `CLAUDE.md` is the live source of truth.

Skills / hooks / subagents evolve per-developer — they tune to their own workflow and don't need review. The plugin manifest is the only distributable artifact, and that ships separately.
