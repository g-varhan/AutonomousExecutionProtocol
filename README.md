# Autonomous Execution Protocol (AEP)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**AEP (Autonomous Execution Protocol)** is an open standard for describing AI agent tasks as executable, versioned, declarative YAML documents.

Like a `Dockerfile` defines container environments or `.eslintrc` configures code linting — a `.aep` file defines an agent's **goal, phases, sacred principles, inputs, embedded skills, and autonomy envelope**.

---

## ⚡ Quick Start

### Installation

```bash
npm install -g aep
```

or build from source:

```bash
git clone https://github.com/aep-protocol/aep.git
cd aep
npm install
npm run build
npm link
```

---

## 🛠️ CLI Usage

```bash
# Initialize .aep workspace in your current directory
aep init

# Scaffold a new blank recipe document
aep new my-custom-task --name "My Custom Task"

# Validate an .aep file against the canonical schema
aep validate examples/deep-research@1.0.0.aep

# Fork an existing recipe with lineage tracking
aep fork examples/deep-research@1.0.0.aep --id deep-research-medical --reason "Specialized for PubMed"

# List all local recipes in library/ and mine/
aep list

# Promote a recipe from personal mine/ to shared library/
aep promote .aep/mine/my-custom-task@1.0.0.aep
```

---

## 📂 Workspace Structure (`.aep/`)

```
your-project/
├── .aep/
│   ├── library/          # Promoted, semver'd recipes shared across your team
│   ├── mine/             # Personal or auto-minted recipes
│   ├── runs/             # Run execution receipts and audit trails
│   ├── skills/           # Reusable external agent skills
│   └── registry.json     # Index of local recipes and metadata
```

---

## 📜 Example `.aep` File

```yaml
aep_version: "0.1"
id: deep-research
version: "1.0.0"
name: "Deep Research & Verification"
description: "Multi-source research workflow that searches, verifies claims, and synthesizes a report."

author:
  type: human
  name: "Varhan"

goal: "Produce a comprehensive, citation-backed research report on the given topic."

principles:
  - "Do not fabricate citations or sources"
  - "Always disclose uncertainty when evidence is weak"
  - "Prefer primary sources over secondary interpretations"

inputs:
  - id: topic
    type: string
    required: true
    description: "The research topic or question to investigate"

phases:
  - id: search
    description: "Gather candidate sources"
    required: true
    skills: [web_search, arxiv_search]
    outputs: [sources.md]

  - id: verify
    description: "Cross-check facts against primary sources"
    required: true
    skills: [claim_verifier]
    outputs: [verified_claims.md]

  - id: synthesize
    description: "Write the final structured report"
    required: true
    outputs: [report.md]

embedded_skills:
  - id: claim_verifier
    description: "Cross-checks a factual claim against source documents"
    prompt: "Verify claim: {{claim}} against sources: {{sources_list}}"

agent_autonomy:
  can_skip_phase: false
  can_add_phase: true
  can_modify_step: true
  can_rewrite_principle: false
  must_return_diff: true
```

---

## 🧪 Running Tests

```bash
npm test
```

---

## 📖 Specifications

For the complete technical specification of the AEP standard, see [AEP_SPEC.md](./docs/AEP_SPEC.md) (or in project documentation).

## 📄 License

[MIT License](LICENSE)
