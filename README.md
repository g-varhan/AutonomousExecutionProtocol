# Autonomous Execution Protocol (AEP)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Build Status](https://img.shields.io/badge/build-passing-green.svg)](https://github.com/g-varhan/AutonomousExecutionProtocol)
[![Spec Version](https://img.shields.io/badge/AEP--Spec-v0.2-blueviolet.svg)](./docs/AEP_SPEC.md)
[![Azure Hosted](https://img.shields.io/badge/Azure--Container--Apps-Supported-0078D4.svg)](./docs/AZURE_DEPLOYMENT.md)
[![TAP Standard](https://img.shields.io/badge/TAP--Protocol-Enabled-2ea44f.svg)](./docs/AEP_SPEC.md)

**AEP (Autonomous Execution Protocol)** is an open standard for describing AI agent tasks as executable, versioned, declarative YAML recipes.

Like a `Dockerfile` defines container environments or `.eslintrc` configures code linting — an `.aep` file defines an agent's **goal, sacred principles, ordered phases, input parameters, failure modes, and autonomy envelope**.

---

## ⚡ Quick Start

### Installation

Install the CLI globally via npm (Currently in progress): 

```bash
npm install -g aep
```

Or build and link from source:

```bash
git clone https://github.com/g-varhan/AutonomousExecutionProtocol.git
cd AutonomousExecutionProtocol
npm install
npm run build
npm link
```

---

## 🛠️ CLI Usage

```bash
# Initialize .aep workspace in your current directory
aep init

# Scaffold a new blank recipe document (AEP v0.2 compatible)
aep new my-custom-task --name "My Custom Task"

# Validate an .aep file against the canonical schema
aep validate examples/deep-research@2.0.0.aep

# Fork an existing recipe with lineage tracking
aep fork examples/deep-research@2.0.0.aep --id deep-research-medical --reason "Specialized for PubMed"

# List all local recipes in library/ and mine/
aep list

# Promote a recipe from personal mine/ to shared library/
aep promote .aep/mine/my-custom-task@1.0.0.aep

# Search local or remote TAP registry for recipes
aep search "pull request review" --remote https://my-registry.azurecontainerapps.io

# Install a recipe from remote TAP registry (verifies SHA-256 integrity automatically)
aep install pr-reviewer@1.0.0 --remote https://my-registry.azurecontainerapps.io

# Publish your custom recipe to an Azure TAP registry
aep publish .aep/library/pr-reviewer@1.0.0.aep --remote https://my-registry.azurecontainerapps.io --token "my-token"

# Launch the AEP Hosted MCP Server & TAP Registry locally or on Azure
aep server --http --port 3000
```

---

## 📂 Workspace Structure (`.aep/`)

```
your-project/
├── .aep/
│   ├── library/          # Promoted, versioned recipes shared across your team
│   ├── mine/             # Personal or auto-minted recipes from runs
│   ├── runs/             # Run execution receipts and audit trails
│   ├── skills/           # Reusable external agent skills
│   └── registry.json     # Index of local recipes and metadata
```

---

## 📜 Example `.aep` File (Specification v0.2)

Below is an example of a v0.2 recipe for deep research showing the new failure recovery, autonomy rules, complete actions, and agent wisdom logs:

```yaml
aep_version: "0.2"
id: deep-research
version: "2.0.0"
name: "Deep Research"
description: >
  Multi-source research producing a citation-backed evidence report.

author:
  type: human
  name: "Varhan"
  contact: "varhan@example.com"

lineage:
  parent: null
  root: null
  forked_from: null
  branch_reason: null

goal: >
  Produce a comprehensive, citation-backed research report
  with verified claims and clear sourcing.

principles:               # SACRED — agents must never violate these
  - "Do not fabricate citations or sources"
  - "Always disclose uncertainty when evidence is weak"
  - "Prefer primary sources over secondary interpretations"

inputs:
  - id: topic
    type: string
    required: true
    description: "The research topic or question"
  - id: depth
    type: enum
    values: [quick, standard, exhaustive]
    default: standard

context:
  before: "Requires internet access and a non-empty topic."
  after: "Produces report.md. Every claim must cite at least one source."

hints:
  context_size: large
  expected_duration: "15–30 minutes"
  tip: "The verify phase takes the longest. Do not rush it."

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
    required: true
    skills: [web_search]
    outputs: [sources.md]

  - id: verify
    description: >
      Cross-check each key claim against 2+ independent sources.
    required: true
    skills: [claim_verifier]
    outputs: [verified_claims.md]
    customizations_allowed: true

  - id: synthesize
    description: >
      Write the final report using only verified claims.
    required: true
    outputs: [report.md]

embedded_skills:
  - id: claim_verifier
    description: "Cross-checks a claim against source documents"
    prompt: >
      Verify claim: "{{claim}}" against sources: {{sources_list}}
      Return: verified (bool), confidence (0-1.0), best_source.

failure_modes:
  - condition: "Fewer than 3 sources found after exhaustive search"
    action: "Stop. Ask the user to refine the topic before continuing."
  - condition: "Sources directly contradict each other on a key claim"
    action: "Include both perspectives in verified_claims.md."

agent_autonomy:
  can_skip_phase: false
  can_add_phase: true
  can_modify_step: true
  can_rewrite_principle: false
  must_return_diff: true

on_complete:
  mint_recipe: true
  notify: "State: topic researched, number of sources, verified vs unverified claims."
  handoff_to: null

agent_notes:
  - "Semantic Scholar is a reliable fallback when PubMed returns sparse results."
  - "For events < 6 months old, news APIs outperform academic databases."

metadata:
  tags: [research, synthesis]
  category: knowledge-work
  tested_with: [claude-3-5-sonnet, gemini-2-5-pro, gpt-4o]
  created_at: "2026-08-01"
  license: MIT
```

---

## 🌐 Hosted MCP Server & TAP Registry (Azure)

AEP includes a built-in **Task Agent Protocol (TAP)** registry and **Model Context Protocol (MCP)** server that can be run locally or deployed to **Microsoft Azure Container Apps**.

- **MCP SSE Transport (`/sse`)**: Connect Claude Desktop, VS Code, or other MCP agents directly to search, install, and publish recipes.
- **TAP REST API (`/api/aep/*`)**: Exposes canonical HTTP endpoints with **SHA-256 integrity verification** and **reputation scoring**.
- **Discovery Manifest (`/.well-known/aep-registry.json`)**: Automatic registry discovery for agent tooling.

For step-by-step Azure Container Apps deployment instructions, see the **[Azure Deployment Guide](./docs/AZURE_DEPLOYMENT.md)**.

---

## 🧪 Development & Testing

Run unit and integration tests:

```bash
npm test
```

Build the distribution binaries:

```bash
npm run build
```

---

## 📖 Specifications

For the complete technical specification of the AEP standard, see the [AEP_SPEC.md](./docs/AEP_SPEC.md) file.

## 📄 License

This project is licensed under the [MIT License](LICENSE).
