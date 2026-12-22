# azure-hound D2 Diagram Playbook

A tactical guide for working with the `azure-hound-d2-suite` using the D2 CLI.

---

## Prerequisites

```bash
# Verify d2 is installed
d2 --version
# Expected: 0.6.x or higher (tested on 0.7.1)

# Install via Homebrew if missing
brew install d2
```

---

## Suite Overview

The suite contains **18 focused architectural diagrams** rather than one overloaded map. Each diagram isolates a specific concern:

| # | File | Focus |
|---|------|-------|
| 01 | `01_executive_cloudflare_role.d2` | Executive view: Cloudflare as governance/telemetry/execution layer |
| 02 | `02_system_context_ecosystem.d2` | Ecosystem: analysts, Microsoft, Cloudflare, Proofpoint, OSINT, dev agents |
| 03 | `03_control_plane_architecture.d2` | Application architecture: interfaces, API, orchestration, packages, data plane |
| 04 | `04_repo_monorepo_layout.d2` | npm workspaces layout with proposed apps/packages |
| 05 | `05_investigation_lifecycle.d2` | End-to-end investigation lifecycle and state transitions |
| 06 | `06_swarm_agent_task_graph.d2` | Security-agent swarm task graph and synthesis |
| 07 | `07_tool_gateway_policy_enforcement.d2` | Governed tool gateway and policy enforcement |
| 08 | `08_access_auth_pim_flow.d2` | Account profiles, PIM, Conditional Access, backend readiness |
| 09 | `09_provider_integration_map.d2` | Provider layer: Azure, Microsoft Security, Cloudflare, Proofpoint, OSINT |
| 10 | `10_cloudflare_provider_deep_dive.d2` | Cloudflare module: telemetry, governance, execution, approved controls |
| 11 | `11_data_plane_evidence_model.d2` | Data plane, evidence model, storage, raw refs, guardrails |
| 12 | `12_email_investigation_sequence.d2` | Suspicious-email investigation sequence |
| 13 | `13_cloudflare_waf_gateway_sequence.d2` | Cloudflare WAF/Gateway investigation sequence |
| 14 | `14_action_approval_remediation.d2` | Human approval and remediation execution flow |
| 15 | `15_agent_dev_mcp_integration.d2` | Codex, Claude Code, opencode, kimi-cli, MCP, agent-core integration |
| 16 | `16_deployment_topology.d2` | Deployment: local machines, runtime, data, providers, governance |
| 17 | `17_risk_reporting_analytics.d2` | Risk, reporting, analytics, evidence-linked outputs |
| 18 | `18_portal_registry_and_open_command.d2` | Portal registry and controlled portal-launch command |

**Core principle across all diagrams:** Agents may plan, search, correlate, summarize, draft detections, and propose actions, but raw credentials, PIM activation, eDiscovery export, and sensitive response actions remain policy-gated and human-approved.

---

## Quick Start

### 1. Navigate to the suite

```bash
cd <azure-hound-checkout>/azure-hound-d2-suite
```

### 2. Render all diagrams at once

**macOS/Linux:**
```bash
./render_all.sh
```

**Windows PowerShell:**
```powershell
.\render_all.ps1
```

Output goes to `rendered/` with both `.svg` and `.png` for each diagram.

### 3. Render a single diagram

```bash
# SVG (scalable, preferred for docs)
d2 --layout=elk 05_investigation_lifecycle.d2 rendered/05_investigation_lifecycle.svg

# PNG (raster, good for slides)
d2 --layout=elk 05_investigation_lifecycle.d2 rendered/05_investigation_lifecycle.png

# PDF (for printed architecture reviews)
d2 --layout=elk 05_investigation_lifecycle.d2 rendered/05_investigation_lifecycle.pdf
```

---

## CLI Reference

### Essential Flags

| Flag | Purpose | Example |
|------|---------|---------|
| `--layout=elk` | Use ELK layout engine (recommended for architecture diagrams) | `d2 --layout=elk input.d2 out.svg` |
| `--theme=200` | Apply a color theme (0-300) | `d2 --theme=200 input.d2 out.svg` |
| `--dark-theme=200` | Dark mode theme | `d2 --dark-theme=200 input.d2 out.svg` |
| `--pad=20` | Padding around diagram edges | `d2 --pad=40 input.d2 out.svg` |
| `--sketch` | Hand-drawn sketch style | `d2 --sketch input.d2 out.svg` |
| `--watch` | Auto-rebuild on file changes | `d2 --watch input.d2 out.svg` |
| `--bundle` | Inline assets into single file | `d2 --bundle input.d2 out.svg` |

### Layout Engines

```bash
# ELK (Eclipse Layout Kernel) - best for hierarchical architecture diagrams
d2 --layout=elk 03_control_plane_architecture.d2 out.svg

# Dagre - default, good for flowcharts
d2 --layout=dagre 05_investigation_lifecycle.d2 out.svg

# TALA - experimental, good for complex graphs
d2 --layout=tala 06_swarm_agent_task_graph.d2 out.svg
```

### Output Formats

```bash
# SVG (default, recommended)
d2 input.d2 out.svg

# PNG (specify dimensions for crisp output)
d2 --scale=2 input.d2 out.png

# PDF
d2 input.d2 out.pdf

# Interactive HTML (hoverable tooltips if labels are long)
d2 input.d2 out.html
```

---

## Common Workflows

### Iterative Design Loop

When editing a diagram, use watch mode:

```bash
# Terminal 1: Watch and auto-render
d2 --watch --layout=elk 03_control_plane_architecture.d2 rendered/03.svg

# Terminal 2: Edit the .d2 file in your editor
# Each save triggers a re-render
```

### Batch Export for a Presentation

```bash
# Create presentation assets
mkdir -p presentation

for f in *.d2; do
  base="${f%.d2}"
  # High-res PNG for slides
  d2 --layout=elk --scale=2 --pad=30 "$f" "presentation/${base}.png"
  # SVG for web embedding
  d2 --layout=elk --bundle "$f" "presentation/${base}.svg"
done
```

### Theme Experimentation

```bash
# Preview all themes on one diagram
for theme in {0..300..50}; do
  d2 --layout=elk --theme=$theme 01_executive_cloudflare_role.d2 "themes/sample-theme-${theme}.svg"
done

# The suite uses explicit hex colors in styles, so themes mostly affect edges/backgrounds.
# The built-in palette:
#   Blue (#2563EB)   - Interfaces, control plane, API
#   Orange (#EA580C) - Swarm, orchestration, execution
#   Green (#059669)  - Evidence, data plane, audit
#   Purple (#9333EA) - Providers, synthesis, QA
#   Red (#DC2626)    - Approval gates, PIM, access checks
#   Slate (#475569)  - Supporting systems, cross-source calls
```

### Diff Review

Before committing diagram changes, render both versions:

```bash
# Render current branch
d2 --layout=elk 03_control_plane_architecture.d2 before.svg

# Switch to comparison branch, render
d2 --layout=elk 03_control_plane_architecture.d2 after.svg

# Open both in browser tabs or image viewer for visual diff
```

---

## Suite Conventions

### File Naming

- `NN_descriptive_name.d2` - Two-digit prefix preserves ordering
- All lowercase, underscores for spaces
- Number aligns with README and manifest.json

### Diagram Structure

Every diagram follows a consistent pattern:

```d2
direction: down | right          # Flow direction

headline: {                      # Title block
  label: "NN - Title"
  style.fill: "#FFFFFF"
  style.font-size: 24
}

container: {                     # Logical grouping
  label: "Container Name"
  style.fill: "#HEX"             # Semantic color
  style.stroke: "#HEX"
  
  child: "Child node label"      # Simple node
  nested: {                      # Nested structure
    label: "Nested"
  }
}

# Connections with optional labels
container.child -> other.node: "action label"
```

### Color Semantics

| Color | Hex | Meaning |
|-------|-----|---------|
| Blue | `#2563EB` | Control plane, interfaces, API, reports |
| Orange | `#EA580C` | Swarm, agents, orchestration, execution |
| Green | `#059669` | Evidence, audit, guardrails, close states |
| Purple | `#9333EA` | Providers, synthesis, QA, MCP |
| Red | `#DC2626` | Approval gates, PIM, access checks, sensitive ops |
| Slate | `#475569` / `#334155` | Supporting systems, gateways, external sources |
| White | `#FFFFFF` | People, headlines, neutral nodes |

---

## Customization

### Adding a New Diagram

1. Pick the next number (e.g., `19_new_topic.d2`)
2. Copy an existing diagram as template
3. Maintain the headline + container + connections pattern
4. Add entry to `manifest.json`
5. Update README.md
6. Test render: `d2 --layout=elk 19_new_topic.d2 test.svg`

### Modifying Styles

```bash
# Global style override via CLI
d2 --layout=elk --theme=200 mydiagram.d2 out.svg

# Per-node style in the .d2 file:
node: {
  label: "My Node"
  style.fill: "#custom-hex"
  style.stroke: "#custom-hex"
  style.stroke-width: 2
  style.border-radius: 4
  style.font-size: 14
  style.font-color: "#111827"
  style.bold: true
}
```

### Adding Connections

```d2
# Simple connection
a -> b

# Connection with label
a -> b: "triggers"

# Bidirectional
a <-> b: "sync"

# Multi-step
a -> b -> c

# Connection styles
a -> b: {
  style.stroke: "#DC2626"
  style.stroke-width: 2
  style.stroke-dash: 3
}
```

---

## Integration with Docs

### Embed in Markdown

```markdown
## Investigation Lifecycle

![Investigation Lifecycle](azure-hound-d2-suite/rendered/05_investigation_lifecycle.svg)
```

### Embed in HTML

```html
<object type="image/svg+xml" data="05_investigation_lifecycle.svg">
  Your browser does not support SVG
</object>
```

### GitHub/GitLab Rendering

Commit rendered SVGs alongside `.d2` sources. SVGs render natively in:
- GitHub markdown preview
- GitLab wikis
- Notion (embed URL)
- Confluence (image macro)

---

## Troubleshooting

### "d2: command not found"

```bash
# macOS (Homebrew)
brew install d2

# Linux
curl -fsSL https://d2lang.com/install.sh | sh -s --

# Verify PATH
which d2
```

### Large diagrams overflow

```bash
# Increase padding and scale
d2 --layout=elk --pad=50 --scale=1.5 large_diagram.d2 out.svg

# Or use ELK with more compact spacing
d2 --layout=elk --elk-spacing-node-node=10 diagram.d2 out.svg
```

### Text truncation in PNG

```bash
# Increase DPI/scale for readable text
d2 --layout=elk --scale=3 diagram.d2 out.png
```

### Watch mode not detecting changes

```bash
# Use explicit path
d2 --watch ./diagram.d2 ./out.svg

# Or increase poll interval (some filesystems)
d2 --watch --poll=500 diagram.d2 out.svg
```

---

## Makefile Targets

Add to the project Makefile for convenience:

```makefile
D2_DIR := azure-hound-d2-suite
RENDERED := $(D2_DIR)/rendered

.PHONY: diagrams diagrams-clean diagrams-watch

diagrams:
	mkdir -p $(RENDERED)
	for f in $(D2_DIR)/*.d2; do \
		base=$$(basename "$$f" .d2); \
		d2 --layout=elk "$$f" "$(RENDERED)/$${base}.svg"; \
		d2 --layout=elk "$$f" "$(RENDERED)/$${base}.png"; \
	done

diagrams-clean:
	rm -rf $(RENDERED)

diagrams-watch:
	cd $(D2_DIR) && d2 --watch --layout=elk 03_control_plane_architecture.d2 rendered/03.svg
```

---

## One-Command Quick Reference

```bash
# Everything at once
cd azure-hound-d2-suite && ./render_all.sh

# Single diagram, SVG
d2 --layout=elk 05_investigation_lifecycle.d2 out.svg

# Single diagram, high-res PNG
d2 --layout=elk --scale=2 05_investigation_lifecycle.d2 out.png

# Watch mode for iterative editing
d2 --watch --layout=elk 03_control_plane_architecture.d2 out.svg

# Sketch style for early drafts
d2 --layout=elk --sketch 03_control_plane_architecture.d2 draft.svg
```

---

*Playbook version: 1.0*
*Last updated: 2026-05-08*
*d2 CLI version tested: 0.7.1*
