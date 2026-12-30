# Frameboard

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF)](#development--testing)
[![Node.js](https://img.shields.io/badge/Node.js-24.x%20(node%3Asqlite)-339933)](#quick-start)

A self-hosted, MIT-licensed formal infinite-canvas workspace — built for technical architecture, product specifications, system/workflow planning, and team workshops without watermarks, vendor lock-in, or commercial SDK restrictions.

## Why Frameboard?

Most open-source whiteboards excel at sketching but lack structured Frames, typed components, reliable Thai + English text export, and safe AI agent workflows. Frameboard pairs a **Miro-style floating canvas UI** with **strict versioned JSON documents**, **built-in SQLite persistence**, and a **human-in-the-loop MCP server** so humans and coding agents can co-design architecture cleanly.

## Features

- **Formal Framed Canvas (`@xyflow/react`, MIT):** 1-level titled Frames (`board → frame → component`) with content clipping, lock protection, drag-to-reparent, Frame outline, and Presentation Mode (`←` / `→` / `Esc`).
- **Diagramming & Rapid Authoring:**
  - Formal UML shapes (`service`, `decision`, `database`, `actor`) with **106 cloud & platform services** (GCP, AWS, Azure, Cloudflare, K8s, AI/Data) and **106 logos/symbols** (Logos, Infra, General, Business, Marketing, Fun).
  - Obstacle-avoiding orthogonal, step, curved & straight port-bound connectors with **8 semantic arrow presets** (including Crow's Foot `er-1-to-n` / `er-m-to-n`), **11 arrowhead styles**, bidirectional arrowheads, diamonds, dots, and dashed/dotted styling.
  - **C4 Visual Sub-Canvas Lens (`targetFrameId`)** to inspect linked Detail Frames inline without layout shift, plus **8 pre-validated System Design Blueprints** (`100%` engineering depth) and a built-in **`/docs` Playbook**.
  - **Contextual `+` ghost connectors** on hover (`top`, `right`, `bottom`, `left`) with drag-to-wire, quick add/connect picker, and 120px label-safe spacing.
  - **Keyboard branching:** `Tab` spawns a connected child right; `Enter` spawns a sibling below sharing the incoming edge parent.
  - **`Alt + Drag` quick-clone**, alignment snap guides, multi-select align/distribute/duplicate, and deterministic `Grid` / `Flow L→R` auto-tidy (preserving individually locked items).
- **Visual PR Mode & Zero-LLM Multi-Role Depth Lint:**
  - **Visual PR Picture Compare modal** (`All Frames`, `Side by Side` Before vs After, `Overlay Diff`) plus decluttered Proposal Drawer with human frame titles, composite canvas diffs (`+added` / `~modified` / `-deleted`), field-level `Before → After` inspector, cherry-pick op exclusions, and `Tech XX%` before/after delta.
  - Deterministic zero-LLM linter (`GET /api/boards/:id/lint` + `lint_board` MCP tool) across **5 Role Lenses** (`engineering`, `executive`, `finance`, `marketing`, `business`) with weighted `depthScore` (`0–100%`), role spec templates, non-blocking Cache/DB/AI & v0.8 Astrolab node guards, and 1-click quick fixes.
- **Branching, GitHub Sync & Live Presence:**
  - Atomic board branches with 3-way semantic graph merge (including lock protection, `comments`, `voting`, and `metadata`), conflict resolution prompt export for agents, and exact LCA ancestor fast-forward.
  - Octokit Git Data API sync (AES-256-GCM encrypted fine-grained tokens, branch + PR flow, retriable idempotent sync ledger), plus SSE live presence & `board_event` notifications.
- **24 Structured & Playable NodeKinds:**
  - Planning & Docs: Sticky notes, structured Cards, **Checklists**, **Mini Kanban**, **Editable Tables**, **Markdown Docs** (`SafeMarkdown`), **Code**, **Callout/ADR**, **Section/Zone**, **Timeline**, **Emoji**, and magic-byte validated **Media** (`/api/media/<sha256>`).
  - **Interactive HTML Box (`html.widget`, v0.7):** runnable UI prototypes, animated steppers, and calculators strictly sandboxed in `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with injected CSP `default-src 'none'` and 5 built-in Astrolab presets.
  - **Astrolab Formal & Play Suite (v0.8):** **`adr.card`** (ADR Markdown export & status/tabs), **`evidence.card`** (fact/hypothesis/synthetic/unknown + denominator & gate), **`er.entity`** (PK/FK/UQ/IDX + SQL DDL export), **`diagram.sequence`** (playable lifeline stepper + Mermaid export), **`diagram.state`** (interactive lifecycle walker + Mermaid export), and **`animation.shot`** (timed storyboard beats or muted `https://`/localhost video preview).
  - One-click **Convert to Card**, **Promote Sticky to Kanban**, and **Cluster Stickies by Color**.
- **Doc-Synced Spec View & Exports:**
  - Toggle **Spec View** to browse memoized live routed SVG Frame previews alongside synchronized Markdown specs.
  - Per-frame **PNG (2×)**, **PDF print layout**, **JSON**, **Markdown**, and **self-contained SVG** with base64-embedded `Inter`/`Noto Sans Thai` fonts (`.woff2`) and inlined `/api/media/*` assets.
- **Thai & English IME Safety:** Inline `EditableText` guards (`nodrag nopan nowheel` + `compositionstart`/`compositionend`) and bundled offline `@fontsource/inter` + `@fontsource/noto-sans-thai` fonts.
- **Async Workshop & Versioning:** Comments, dot voting, UTC server-authoritative shared timer, 50-step Undo/Redo, 1.5s autosave with optimistic-concurrency `409 Conflict` recovery, and `board_revisions` history & rollback (last 30 regular snapshots + all `pre-apply`/`pre-restore`).
- **Read-Only Share Links:** `?view=readonly` renders a clean viewer UI with editing rails, undo/redo, restore, branch creation/merge, and workshop mutations disabled. *(Note: UI mode only — see [Security Policy](SECURITY.md) for optional `oauth` / proxy auth guidance.)*
- **AI Agent Interop (`frameboard-mcp`):** Bounded **16-tool** stdio MCP server communicating strictly over HTTP — agents inspect compact outlines, lint architecture depth, search cloud/symbol/arrow/blueprint catalogs offline, instantiate System Design Blueprints, dry-run validate patches, preview branch merges, and submit typed proposals reviewed and applied by a human in Visual PR Mode. See [`skills/frameboard/SKILL.md`](skills/frameboard/SKILL.md) for the reusable agent skill.

## Quick Start

### Option 1: Local Node.js (Node 24 recommended; `>=22.13.0`)

Frameboard uses Node's built-in `node:sqlite` (`DatabaseSync` in WAL mode) — zero native addons to compile.

```bash
npm ci
npm run build
HOST=127.0.0.1 PORT=8787 DB_PATH=./data/frameboard.db npm start
```

Open `http://127.0.0.1:8787`.

### Option 2: Docker Compose

```bash
docker compose up --build
```

> **Note:** Docker Compose image builds require sufficient container PID headroom. On restricted rootless Docker slices, build and run directly with Node 24 above.

## Connecting an AI Agent (`frameboard-mcp`)

Build the server once (`npm run build`), then register the stdio MCP server in your client config:

```bash
FRAMEBOARD_API_URL=http://127.0.0.1:8787 \
FRAMEBOARD_MCP_ACTOR=my-agent \
node /path/to/frameboard/dist-server/mcp/index.js
```

| Exposed Tool | Purpose |
| --- | --- |
| `list_boards`, `get_board_outline`, `get_board`, `get_frame` | Read compact outlines, full boards, and frame subgraphs |
| `get_comments` | Read human review comment threads (open or all) |
| `search_catalog` | Offline lookup of 106 Cloud services, 106 icons/logos, 8 arrow presets, 8 blueprints & 11 patch ops |
| `lint_board` | Run zero-LLM 5-lens architecture, domain-guard & technical-depth rules (`depthScore` 0–100%) |
| `export_board_markdown` | Pull structured Markdown spec context (incl. ADR, SQL DDL & Mermaid exports) |
| `dry_run_patch` | Validate `PatchOperation[]` read-only against locks, refs, lint & `baseVersion` |
| `create_board` | Create a new draft board |
| `create_board_from_blueprint` | Instantiate any of the 8 pre-validated System Design Blueprints (`100%` depth) |
| `propose_patch` | Submit typed `PatchOperation[]` (incl. `cloudServiceKey`, `body` specs, edge `preset`, `updateEdge`, `insertNodeOnEdge`) |
| `list_proposals`, `get_proposal` | Inspect pending/applied/rejected proposal status |
| `list_branches`, `preview_merge_branches` | Inspect board branches and run 3-way semantic merge conflict previews |

Recommended agent workflow & best-practices skill: [`skills/frameboard/SKILL.md`](skills/frameboard/SKILL.md) (with copy-paste recipes in [`skills/frameboard/references/patch-recipes.md`](skills/frameboard/references/patch-recipes.md)).

Human-only actions (`apply_proposal`, `reject_proposal`, `delete_board`, `restore_revision`) are intentionally excluded from MCP. Direct `POST /api/boards/:id/patches` returns `403 DIRECT_PATCH_DISABLED` unless `FRAMEBOARD_ALLOW_DIRECT_PATCH=1` is explicitly set.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `V` / `H` / `Space + Drag` | Select marquee / Pan mode / Temporary pan |
| `F` / `N` | Add Frame / Add Sticky Note |
| `Tab` / `Enter` | Branch connected child right / Add sibling below |
| `Alt + Drag` | Quick-clone dragged node at original spot |
| `Ctrl/⌘ + D` | Duplicate selected node(s) or Frame |
| `Ctrl/⌘ + K` | Search Thai/English nodes & jump |
| `Ctrl/⌘ + Z` / `Ctrl/⌘ + Shift + Z` | Undo / Redo |
| `Ctrl/⌘ + S` | Save immediately |
| `?` / `Esc` | Shortcuts modal / Close drawer or exit presentation |

## Canonical File Pattern (`*.frameboard.json`)

Following the single-file, Git-friendly convention used by draw.io (`*.drawio`) and GoRules (`*.jdm.json`), Frameboard uses **`<slug>.frameboard.json`** as its canonical file format (and also accepts `.fboard` and `.json` on import or Dashboard drag-and-drop):

```text
docs/design/
├── README.md                        # Index linking every board file
├── auth-service.frameboard.json     # Canonical sorted JSON ($schema included)
├── auth-service.frameboard.md       # Optional synced Markdown spec
└── auth-service.frameboard.svg      # Optional offline-font SVG preview
```

- **Minimal Git diffs:** Exported `.frameboard.json` files sort object keys, frames, nodes, and edges deterministically, round coordinates to 2 decimals, and strip volatile runtime timer ticks.
- **IDE validation:** Includes [`schema/frameboard.v2.schema.json`](schema/frameboard.v2.schema.json) (`"$schema"` header).
- **CI / repo layout validator:** Run `npm run validate:boards` (see [`examples/`](examples/README.md)) to validate every `*.frameboard.json` file and verify sibling `README.md` links.

## Development & Testing

```bash
npm run typecheck        # tsc (client + server + mcp)
npm test                 # node:test unit + API integration suites
npm run validate:boards  # validate **/*.frameboard.json + README links
npm run build            # Vite client + TypeScript server/mcp
```

GitHub Actions (`.github/workflows/ci.yml`) runs `npm ci`, `npm run typecheck`, `npm test`, `npm run validate:boards`, and `npm run build` on Node.js 24 for every push and pull request to `main` and `develop`.

## Architecture & Spec Documents

- [`CONSTITUTION`](.specify/memory/constitution.md) — non-negotiable engineering invariants
- [`specs/001-frameboard-slice1/`](specs/001-frameboard-slice1/spec.md) — core canvas spec, data model, API contract, plan, tasks
- [`specs/002-frameboard-slice2-ai/`](specs/002-frameboard-slice2-ai/spec.md) — AI/MCP patch contract, structured widgets, collaboration spec
- [`CHANGELOG.md`](CHANGELOG.md) — release notes

## Security & Scope Exclusions

- Binds `127.0.0.1` by default (`FRAMEBOARD_AUTH_MODE=local`). Set `FRAMEBOARD_AUTH_MODE=oauth` for fail-closed auth and scoped `fb_pat_...` agent tokens, or place behind a VPN, Tailscale, or authenticating reverse proxy before sharing on a network. See [`SECURITY.md`](SECURITY.md).
- Deliberate exclusions: no freehand pen, no CRDT multiplayer editing, no retrospectives, no embedded LLM API keys or chat billing. (Lightweight SSE presence cursors & live `board_event` notifications are included.)

## Contributing & License

Contributions are welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

Licensed under the [MIT License](LICENSE). All locked npm dependencies use permissive licenses (`MIT`, `ISC`, `BSD-2-Clause`, `BSD-3-Clause`, `Apache-2.0`, `OFL-1.1`, `CC-BY-4.0`).
