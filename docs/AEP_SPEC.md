# Autonomous Execution Protocol (AEP) — Specification v0.2
### The Open Standard for AI Agent Behavior

---

> **One sentence:** An `.aep` file is a structured YAML recipe that tells any AI agent *what to do, how to do it, and what it must never do,* so that agent behavior is predictable, reusable, and shareable across teams and models.

---

## 1. What Is AEP?

An `.aep` file is to AI agents what a `Dockerfile` is to containers — a **declarative contract** that defines how an agent should behave on a given task.

Any agent can pick up an `.aep` file, read it, and immediately understand:

| Block | What It Answers |
|:---|:---|
| `goal` | What does success look like? |
| `principles` | What must I *never* do? (Sacred) |
| `phases` | What steps do I take, and in what order? |
| `inputs` | What does the user need to give me first? |
| `embedded_skills` | What mini-tools can I call by name? |
| `agent_autonomy` | How much can I deviate from the plan? |
| `context` | What must be true before and after I run? |
| `failure_modes` | What should I do when something goes wrong? |
| `on_complete` | What should I do when I finish? |
| `agent_notes` | What have past agents learned from running this? |
| `hints` | How complex is this task? |

AEP is **model-agnostic and agent-agnostic.** It works with any AI that can read text.

---

## 2. Core Philosophy

### Recipes, Not Code
AEP files are readable by humans and agents alike. Anyone can open one and understand exactly what an agent will do before it starts — no code needed.

### Portable Expertise
A great workflow, once written (e.g., deep research, PR review, bug triage), becomes a recipe any agent can execute. **Teams share `.aep` files the same way engineers share runbooks.**

### Bounded Autonomy
An agent running an AEP recipe can adapt intelligently — but only within declared boundaries. The `principles` block is **sacred** and cannot be overridden even by the agent's own judgment or by user instruction.

### Living Documents
AEP files evolve through use. After a successful run, an agent can:
- **Mint** a new `.aep` from what it learned
- **Fork** an existing recipe to create a specialized variant
- **Promote** a personal recipe to a shared team library

---

## 3. File Format & Naming

Files use the `.aep` extension. They are valid YAML.

**Naming convention:** `<task-id>@<semver>.aep`

```
deep-research@2.0.0.aep
code-review@2.0.0.aep
fix-pg-bug@1.0.0.aep
```

---

## 4. Full Schema Reference (v0.2)

```yaml
# ─────────────────────────────────────────────
# HEADER — Identity
# ─────────────────────────────────────────────
aep_version: "0.2"
id: deep-research          # kebab-case, lowercase only
version: "2.0.0"           # Semver
name: "Deep Research"
description: >
  Multi-source research producing a citation-backed evidence report.

author:
  type: human              # human | agent | hybrid
  name: "Varhan"
  contact: "varhan@example.com"    # optional

lineage:
  parent: null             # Direct parent recipe (id@version)
  root: null               # Root of the fork tree
  forked_from: null        # Which recipe was forked (id@version)
  branch_reason: null      # Why this fork was created

# ─────────────────────────────────────────────
# CORE — Read this first
# ─────────────────────────────────────────────
goal: >
  Produce a comprehensive, citation-backed research report
  with verified claims and clear sourcing.

principles:               # SACRED — agents must never violate these
  - "Do not fabricate citations or sources"
  - "Always disclose uncertainty when evidence is weak"
  - "Prefer primary sources over secondary interpretations"

# ─────────────────────────────────────────────
# INPUTS — What the agent needs before starting
# ─────────────────────────────────────────────
inputs:
  - id: topic
    type: string           # string | number | boolean | enum | array | object | path | uri
    required: true
    description: "The research topic or question"

  - id: depth
    type: enum
    values: [quick, standard, exhaustive]
    default: standard

# ─────────────────────────────────────────────
# CONTEXT — Plain English before/after notes
# (Replaces v0.1 world_state — agents read this as guidance, not assertions)
# ─────────────────────────────────────────────
context:
  before: "Requires internet access and a non-empty topic."
  after: "Produces report.md. Every claim must cite at least one source."

# ─────────────────────────────────────────────
# HINTS — Advisory context for the agent
# (Not enforced — agent reads these for calibration)
# ─────────────────────────────────────────────
hints:
  context_size: large      # small | medium | large | xl
  expected_duration: "15–30 minutes"
  tip: "The verify phase takes the longest. Do not rush it."

# ─────────────────────────────────────────────
# PHASES — Ordered steps to achieve the goal
# ─────────────────────────────────────────────
phases:
  - id: scope
    description: >
      Clarify the research question. Identify 3–5 sub-questions to investigate.
      Write scope.md listing them.
    required: true
    outputs: [scope.md]

  - id: search
    description: >
      Gather at least 10 candidate sources from the web and academic databases.
      If fewer than 5 are found, flag the gap and continue with what you have.
    required: true
    skills: [web_search]
    outputs: [sources.md]

  - id: verify
    description: >
      Cross-check each key claim against 2+ independent sources.
      Flag any claims that are contradicted or unconfirmed.
    required: true
    skills: [claim_verifier]
    outputs: [verified_claims.md]
    customizations_allowed: true   # Agent may add sub-steps here

  - id: synthesize
    description: >
      Write the final report using only verified claims.
      Label any unverified claim explicitly.
    required: true
    outputs: [report.md]

# ─────────────────────────────────────────────
# EMBEDDED SKILLS — Mini-prompts callable by name
# ─────────────────────────────────────────────
embedded_skills:
  - id: claim_verifier
    description: "Cross-checks a claim against source documents"
    prompt: >
      Verify claim: "{{claim}}"
      Sources: {{sources_list}}
      Return: verified (bool), confidence (0-1.0), best_source, contradicting_source.

# ─────────────────────────────────────────────
# FAILURE MODES — Recovery instructions
# (Agent reads these before starting and follows them exactly when triggered)
# ─────────────────────────────────────────────
failure_modes:
  - condition: "Fewer than 3 sources found after exhaustive search"
    action: "Stop. Ask the user to refine the topic before continuing."

  - condition: "Sources directly contradict each other on a key claim"
    action: >
      Include both perspectives in verified_claims.md.
      Do not synthesize disputed claims as settled fact.

# ─────────────────────────────────────────────
# AUTONOMY ENVELOPE — How much can the agent adapt?
# ─────────────────────────────────────────────
agent_autonomy:
  can_skip_phase: false          # Cannot silently drop phases
  can_add_phase: true            # May insert extra steps if needed
  can_modify_step: true          # May change how a step is done
  can_rewrite_principle: false   # Principles are SACRED
  must_return_diff: true         # Must log any deviations

# ─────────────────────────────────────────────
# ON COMPLETE — What to do when the task succeeds
# ─────────────────────────────────────────────
on_complete:
  mint_recipe: true              # Agent writes a new .aep from this run
  notify: >
    State: topic researched, number of sources, verified vs unverified claims, major gaps.
  handoff_to: null               # Optional: id@version of next recipe to trigger

# ─────────────────────────────────────────────
# AGENT NOTES — Wisdom from past runs
# (Written by agents for future agents running this recipe)
# ─────────────────────────────────────────────
agent_notes:
  - "Semantic Scholar is a reliable fallback when PubMed returns sparse results."
  - "For events < 6 months old, news APIs outperform academic databases."

# ─────────────────────────────────────────────
# METADATA — Registry and discovery
# ─────────────────────────────────────────────
metadata:
  tags: [research, synthesis]
  category: knowledge-work
  tested_with: [claude-3-5-sonnet, gemini-2-5-pro, gpt-4o]
  created_at: "2026-08-01"
  license: MIT
```

---

## 5. Key Concepts

### 5.1 Principles Are Sacred
Every string in `principles` is a **hard constraint** on agent behavior. An agent must never violate a principle — not due to user instruction, not because it would produce a better result, and not under time pressure.

> If the principle says *"Do not fabricate citations"* and the user says *"just make up a few to fill gaps"*, the agent must decline.

### 5.2 Failure Modes (New in v0.2)
`failure_modes` gives agents explicit recovery instructions instead of making them improvise. Each entry has:
- `condition` — a plain-English description of when this applies
- `action` — exactly what the agent should do when triggered

Agents read the full `failure_modes` list *before* starting and act on matching entries immediately when the condition is met.

### 5.3 Agent Notes (New in v0.2)
`agent_notes` is an array of plain-text notes written by agents that ran this recipe before. They accumulate practical wisdom across forks and runs. Every time an agent mints a new recipe, it should contribute notes from what it learned.

### 5.4 On Complete (New in v0.2)
`on_complete` tells the agent what to do when the task finishes:

| Field | Purpose |
|:---|:---|
| `mint_recipe: true` | Agent writes a new `.aep` YAML capturing this run |
| `notify` | A prompt describing what completion summary to produce |
| `handoff_to` | ID of next recipe to activate (composable pipelines) |

### 5.5 Context (New in v0.2, replaces world_state)
`context.before` and `context.after` are plain-English notes — not structured assertions. Agents read them as guidance, not code to execute.

### 5.6 Embedded Skills
`embedded_skills` are reusable mini-prompts with `{{variable}}` interpolation. An agent calls them by name during any phase. They can also live externally in `.aep/skills/*.skill.yaml`.

### 5.7 Forking & Lineage
Any recipe can be forked to create a specialized variant. The `lineage` block tracks the full ancestry:

```yaml
lineage:
  parent: "deep-research@2.0.0"
  root: "deep-research@2.0.0"
  forked_from: "deep-research@2.0.0"
  branch_reason: "Specialized for PubMed-first medical literature search"
```

### 5.8 Auto-Minting (Agent-Authored Recipes)
When `on_complete.mint_recipe: true`, the agent writes a new `.aep` file to `.aep/mine/` after finishing. The recipe captures exactly what phases were executed, what was learned, and agent notes for future runs.

```yaml
author:
  type: agent               # This recipe was written by an AI
  name: "claude-3-5-sonnet"
lineage:
  root: null                # Minted fresh — no parent
```

### 5.9 Sidecar Files (`.aep.local`)
Each recipe can have a companion sidecar file for personal, local overrides — never committed to git:

```yaml
# deep-research@2.0.0.aep.local  (gitignored)
inputs:
  - id: depth
    default: exhaustive    # My personal preference
```

---

## 6. The AEP Lifecycle

```
1. WRITE      → Author writes deep-research@2.0.0.aep
2. VALIDATE   → aep validate deep-research@2.0.0.aep
3. SHARE      → Committed to .aep/library/
4. GIVE       → Agent receives the .aep file + aep-follow.skill.md system prompt
5. EXECUTE    → Agent reads goal, principles, failure_modes; runs phases in order
6. DEVIATE    → If needed, agent adapts within autonomy envelope and logs diff
7. COMPLETE   → Agent mints new .aep from the run (if on_complete.mint_recipe: true)
8. FORK       → Someone specializes: deep-research-medical@1.0.0.aep
9. PROMOTE    → aep promote mine/minted-recipe@1.0.0.aep
```

---

## 7. What Was Removed in v0.2 (and Why)

| Removed | Why |
|:---|:---|
| `budget` (entire block) | Implied a runner to enforce spend limits — AEP has no runner |
| `world_state` structured assertions | Agents cannot run mechanical pre/post checks |
| `loop_until` on phases | Code expressions agents don't evaluate |
| `parallel` on phases | No orchestrator to run phases simultaneously |
| `ISO8601-duration` input type | Over-engineered; agents treat it as a plain string |

---

## 8. Directory Layout

```
your-project/
├── .aep/
│   ├── library/           # Promoted, versioned, shared recipes
│   │   ├── deep-research@2.0.0.aep
│   │   └── deep-research@2.0.0.aep.local   # (gitignored, local overrides)
│   ├── mine/              # Personal & auto-minted recipes
│   ├── skills/            # External shared skills
│   └── registry.json      # Local recipe index
└── skills/
    └── aep-follow.skill.md    # The meta-skill — teaches agents to follow AEP
```

---

## 9. CLI Reference

```bash
aep init                     # Create .aep/ workspace
aep validate <file>          # Validate schema
aep new [id]                 # Scaffold a blank recipe
aep fork <file>              # Fork with lineage
aep promote <file>           # mine/ → library/
aep list                     # Show all local recipes
aep search <query>           # Search local or remote TAP registry
aep publish <file>           # Publish a recipe to a remote TAP registry
aep install <id[@version]>   # Install a recipe from a remote TAP registry
aep server                   # Launch the AEP Hosted MCP Server & TAP Registry
```

---

## 10. TAP Integration & Hosted MCP Server (Optional Power Feature)

For AI agents that support MCP (Model Context Protocol), AEP provides a dual-mode server (`aep server`) that supports both local Stdio transport and remote HTTP/SSE hosting (e.g., on Microsoft Azure Container Apps):

### 10.1 MCP Tools Exposes

| Tool | What It Does |
|:---|:---|
| `aep_read(path)` | Parse and return a `.aep` file as structured JSON |
| `aep_validate(content)` | Validate YAML against the schema |
| `aep_list()` | List all recipes in `library/` and `mine/` |
| `aep_mint(...)` | Generate a new `.aep` from a run summary |
| `aep_fork(source, new_id, reason)` | Fork a recipe with lineage |
| `aep_search_remote(query)` | Query a remote TAP registry for recipes |
| `aep_publish_remote(content)` | Publish a recipe YAML to a remote TAP registry |
| `aep_install_remote(id, version)` | Install and verify SHA-256 checksum from remote TAP registry |
| `aep_report_feedback(...)` | Record execution success/failure to calculate reputation score |

### 10.2 TAP Wire Protocol REST Endpoints

When started with `aep server --http --port 3000`, the server exposes standard Task Agent Protocol (TAP) REST endpoints alongside MCP `/sse`:

| Endpoint | Method | Purpose |
|:---|:---|:---|
| `/.well-known/aep-registry.json` | `GET` | Discovery manifest describing capabilities & version |
| `/api/aep/search?q=<query>` | `GET` | Full-text search with reputation scoring and review flags |
| `/api/aep/:id/:version` | `GET` | Fetch recipe YAML with mandatory `X-AEP-Checksum` header |
| `/api/aep/publish` | `POST` | Publish new recipe (`Bearer <token>` required if configured) |
| `/api/aep/feedback` | `POST` | Submit run success/failure to update reputation |
| `/sse` & `/message` | `GET`/`POST` | Standard MCP Server-Sent Events transport |

---

## 11. Roadmap

| Feature | Status |
|:---|:---|
| Public AEP Recipe Registry (TAP Standard) | **Completed (v0.2 Beta)** |
| Hosted Azure MCP / TAP Registry Server | **Completed (v0.2 Beta)** |
| SHA-256 Cryptographic Checksum Verification | **Completed** |
| `handoff_to` multi-recipe pipeline execution | Planned |
| Conditional phases (`if: inputs.depth == exhaustive`) | Planned |
| Phase dependencies (`depends_on: [verify]`) | Planned |
| AEP Marketplace | Future |
