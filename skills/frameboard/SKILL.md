---
name: frameboard
description: Read, design, validate, and propose formal diagrams on Frameboard via the `frameboard-mcp` stdio server, HTTP API, or canonical `*.frameboard.json` files. Use whenever an AI agent creates or updates Frameboard architecture diagrams, sprint frames, ADR callouts, cloud service maps, connectors, or reviews board comments. Excludes self-approval, locked-frame edits, `.drawio` XML, and general UX/spec methodology (use `astrolab-workflow-ui` or `astrolab-specification` for those).
license: MIT
metadata:
  kind: external-skill
  version: "0.8.0"
  astrolab-compatible: "v1.5.1"
  requires-mcp: frameboard-mcp
---

# Frameboard Agent Skill

Use Frameboard as a **formal, review-gated visual workspace** (`board -> frame -> component`). Agents draft clean, deeply documented typed patches and submit **Visual PR proposals**; humans preview changes on canvas (green add / amber edit / red delete + Tech Depth lint delta), then approve, reject, restore revisions, or merge branches in the UI.

## Choose the Right Interface

| Goal | Interface |
| --- | --- |
| Live local board (read, outline, lint, validate, branch preview, propose) | `frameboard-mcp` (16 stdio HTTP tools) |
| Git-versioned diagram file | `*.frameboard.json` validated via `npm run validate:boards` (add `--strict` to fail on lint warnings) |
| Compact reading context for specs/PRs | `export_board_markdown` (`GET /api/boards/:id/export.md`) |

## Safety Contract (Non-Negotiable)

- **Human-only actions:** Never call or simulate `apply_proposal`, `reject_proposal`, `delete_board`, or `restore_revision`. Always hand the returned `reviewUrl` to the user.
- **Static actor identity:** `FRAMEBOARD_MCP_ACTOR` must be set in the MCP server env (for example `codex`, `claude`, or `agent-arch`).
- **Direct patches off by default:** Never expect `POST /api/boards/:id/patches` to work (`403 DIRECT_PATCH_DISABLED`). Always use `dry_run_patch` followed by `propose_patch`.
- **Respect locked frames:** Check `locked: true` in `get_board_outline` before editing or adding children. Any op targeting a locked frame aborts the entire atomic patch.
- **Safe media only:** `media.src` accepts `https://`, localhost `http://`, or base64 `gif`/`png`/`jpeg`/`webp` up to 1.5 MB. Never pass `svg+xml`, `text/html`, `javascript:`, or external `http://`.

## Recommended 5-Step Workflow

1. **Discover boards:** Call `list_boards` to obtain `boardId`, `version`, and pending proposal count (or `create_board` for a fresh draft).
2. **Read compact outline first:** Call `get_board_outline` instead of `get_board`. Inspect `version`, frame `locked` flags, node IDs, cloud badges, existing edges, and `openComments`. Call `get_comments` if addressing review threads, or `get_frame` / `get_board` only when full node bodies are needed.
3. **Look up exact keys offline:** Call `search_catalog` before authoring `cloudServiceKey`, `icon`, `preset`, or unfamiliar node `data`:
   - `section: "cloud"` + optional `provider` (`gcp`, `aws`, `azure`, `cloudflare`, `k8s`, `ai`) + `query`
   - `section: "symbols"` + optional `symbolCategory` (`logos`, `infra`, `general`, `business`, `marketing`, `fun`)
   - `section: "edgePresets"` for the 8 semantic arrow presets (incl. `er-1-to-n`, `er-m-to-n`), routing options, arrowheads (incl. Crow's Foot), and colors
   - `section: "ops"` for all 11 `PatchOperation` definitions and `nodeDataTemplates`
4. **Dry-run & lint before proposing:** Call `dry_run_patch` with `baseVersion` and `ops` (it now returns `lint.summary` + `lint.issues` automatically), and call `lint_board` to inspect existing layout warnings, architecture smells, `depthScore`, and `specTemplates`. Fix overlaps, clipped children, unlabeled edges, and thin technical specs before submitting.
5. **Submit Visual PR proposal & hand off:** Call `propose_patch` with a concise `summary` (<= 300 chars) and the exact `baseVersion`. Return the `proposalId`, impact summary, lint/depth delta, and `reviewUrl` (`?proposal=<id>` opens Visual PR Mode directly on canvas). Also available: `list_branches` and `preview_merge_branches` (3-way semantic branch conflict preview).

## Multi-Role Depth Lenses (`metadata.lens`)

Frameboard supports 5 deterministic zero-LLM lenses on the same Visual PR + Canonical JSON engine — pick or override the lens via `lint_board({ boardId, lens })` (or `GET /api/boards/:id/lint?lens=...`):

| Lens (`metadata.lens`) | Role | Badge | Focus |
| --- | --- | --- | --- |
| `engineering` *(default)* | CTO | `Tech` | Endpoints/contracts, auth/RBAC, DB indexes/Tx, retries/SLAs, `actor → DB` checks, provenance |
| `executive` | CEO | `Exec` | Objective & KPI, alternatives compared, dependencies, risks, owner & stop/kill criteria |
| `finance` | CFO | `Fin` | Revenue/COGS/Margin unit economics, actuals vs hypotheses, budget/burn cap & sign-off gate |
| `marketing` | CMO | `GTM` | ICP & JTBD, positioning vs alternative, channel CAC & budget cap, funnel metric & stop rule |
| `business` | COO | `Ops` | Customer journey & SLA, bottleneck/capacity limits, pricing/contract boundary & fallback SOP |

Non-engineering lenses automatically suppress `ACTOR_DIRECT_TO_DB` warnings so business/GTM diagrams (e.g., `Buyer -> Ledger`) are scored cleanly on their own role criteria.

## Frame Decomposition, C4 Zoom Levels & System-to-System Best Practices

- **1 Frame = 1 Bounded View, C4 Level, or System-to-System Boundary:** Never mix C4 Context (L1), Container (L2), and Component (L3) internals into one crowded frame. Target `5–11` solid nodes per frame (strict lint cap `<= 16`). Split into separate frames when representing:
  - Distinct system-to-system boundaries or independent ideas/domains
  - Progressive C4 zoom levels (`Context → Container → Component → Deployment/Ops`)
  - End-to-end transaction/failure flows vs. static infrastructure topology
- **Numbered Master Map Pattern (`Frame 00` + `Frame 01..N`)** *(compatible with Astrolab `astrolab-architecture` `master/CONTEXT.md` & `check_frame_map.py`)*:
  - **`Frame 00 · System Overview & Tech Stack`** (`order: 0`): stands on its own — traces main user actions from entrypoints through auth, application, state, external systems, and trust boundaries, with concrete tech/runtime versions beside each role.
  - **`Frame 01..N · Detail Views`** (`order: 1..N`): consecutive zero-based `order` with matching prefix (`01 · Access`, `02 · Execution`, etc.). Give every detail frame one guiding question, a scope/boundary `description`, named connectors, an ADR/failure-mode `callout` (whenever `>= 4` UML services/DBs exist), and source provenance. Assign each feature one primary home and cross-reference secondary effects.
- **How to Express "What's Inside" a Node (v0.6 Hybrid Option C Visual Sub-Canvas Lens):**
  1. **Linked Detail Frame (`targetFrameId` / patch `targetFrameRefOrId`):** On any `uml.*` or `card` node, point `targetFrameRefOrId` to a separate detail frame (e.g., `"f_01"` in the same atomic patch, or `null` to unlink). Frameboard displays a full-width eyebrow plus a footer `▸ Inside (N)` pill + `↗` jump button. Clicking `▸ Inside (N)` opens an **In-Place Visual Sub-Canvas Lens** rendering the real internal nodes + edges over softly dimmed Frame 00 (zero layout shift, zero JSON diff); clicking an internal node inspects its spec inline, and **`Edit Full Frame ↗`** enters full editing (`Alt+←` back). See [references/system-design-blueprints.md](references/system-design-blueprints.md) and `/docs`.
  2. **System Design Blueprints (`search_catalog(section="blueprints")` + `create_board_from_blueprint`):** Start from 8 pre-validated `100%`-depth blueprints (`sys-techstack`, `sys-full-architecture`, `sys-cache-design`, `sys-api-design`, `sys-load-balancer`, `sys-database-design`, `sys-ai-method`, `sys-internal-package`) documented in `/docs?section=playbook` and [references/system-design-blueprints.md](references/system-design-blueprints.md).
  3. **Sub-module chips (`insideItems`):** Add `insideItems: ["JWT Verify", "Rate Limit", "CORS"]` (max 20 items) on `uml.*` or `card` nodes to surface a numbered module grid inside the Lens, `get_board_outline`, and Markdown export.
  4. **Same-level grouping (`section`):** Use `kind: "section"` with `provider`, `subtitle`, and `items: [...]` (`Inside:` chips) for VPCs, subnets, or sub-modules visible on the same frame.
  5. **Component internals (`uml.*` `data.body`):** Keep the node card concise (`title` + short `subtitle`) and place detailed contracts, endpoints, schemas/indexes, retries, and source paths inside `data.body` (checked by core depth lint plus non-blocking `CACHE_MISSING_GUARD`, `DB_MISSING_POOL_OR_BACKUP`, and `AI_AGENT_MISSING_GUARDRAIL` tips).
  6. **Interactive Playable HTML Box (`html.widget`):** Embed runnable UI prototypes, animated sequence steppers (`flow-player`), quorum calculators (`quorum-calc`), decision review cards (`workflow-review`), or custom HTML/CSS/JS widgets strictly sandboxed via `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` + injected CSP (`default-src 'none'`; no parent DOM/cookie/API access). Use `▶ Play` to interact inline or `⤢` to expand.
  7. **Astrolab Formal & Interactive Box Suite (v0.8 — `24` NodeKinds total):**
     - `adr.card`: structured Architecture Decision Record (`adrNumber`, `status`, `context`, `decision`, `consequences[]`, `alternatives[]`, `references[]`, optional `targetFrameId`). Satisfies `MISSING_ADR_OR_FAILURE_NOTE`; lint flags `ADR_ACCEPTED_WITHOUT_ALTERNATIVES` if accepted with no rejected options. Exports Astrolab-template Markdown.
     - `evidence.card`: Decision Whiteboard evidence/metric gate (`claimKind`: `observed_fact` / `hypothesis` / `synthetic_example` / `unknown`, `panelRole`, `numerator`, `denominator`, `period`, `source`, `observedAt`, `reversingAssumption`, `gate`). Satisfies `MISSING_ADR_OR_FAILURE_NOTE`; lint flags `EVIDENCE_MISSING_DENOMINATOR` and `EVIDENCE_MISSING_PROVENANCE`.
     - `er.entity` + Crow's Foot edges (`er-1-to-n`, `er-m-to-n`; arrowheads `er-one`, `er-one-only`, `er-zero-one`, `er-many`, `er-zero-many`): typed table columns with `PK`/`FK`/`UQ`/`IDX`/nullable flags and SQL DDL export. Lint flags `ER_MISSING_PRIMARY_KEY`.
     - `diagram.sequence`: playable participant lifeline stepper (`sync` / `async` / `reply` / `timeout` / `error`, `correlationId`, `latency`, `note`) with Mermaid `sequenceDiagram` export.
     - `diagram.state`: interactive lifecycle state walker (`initial` / `normal` / `terminal` / `error`, outgoing transition chips with `guard`/`recovery`) with Mermaid `stateDiagram-v2` export.
     - `animation.shot`: timed storyboard shot card (`shotCode`, `durationSec`, `fps`, `aspectRatio`, `lookStyle`, `posterSrc` via `/api/media`, `videoSrc` strictly `https://` or localhost `http://`, `cameraCue`, `actionCue`, `audioCue`, `carryOverState`, `status`). Starts muted per Astrolab animation standards.
  - **Self-link / dangling guard:** Never link a node to its own `parentId` or a missing/non-frame ID — `applyPatchOperations` rejects it and `lint_board` flags `BROKEN_DRILLDOWN_TARGET` (warning) with a `clear-broken-drilldown` quick fix.
- **100% Depth Verification Checklist:**
  - Pick the matching role lens (`engineering` / `executive` / `finance` / `marketing` / `business`).
  - Run `dry_run_patch` + `lint_board` aiming for `depthScore: 100`, `warnings: 0`, `recommendations: 0`.
  - For numbered `00..N` master maps, optionally run Astrolab's read-only checker `python3 -IB <astrolab-architecture>/scripts/check_frame_map.py preview.frameboard.json --details N` to confirm consecutive numbering, non-empty frames, and zero frame overlaps.

## Deep Technical Specification & Visual Best Practices

- **Author deep technical specs, not empty boxes:**
  - On every `addFrame`, pass `description` covering: **Scope & Boundary**, **Invariants / SLAs**, **Failure Modes & Recovery**, and **Source Provenance** (`repo@commit · paths`).
  - On every `uml.service`, `uml.database`, and `uml.decision`, fill `data.body` (<= 4,000 chars) with concrete engineering detail: endpoints/contracts, auth & scopes, tables/indexes/Tx isolation, timeouts/retries/idempotency, observability, and file paths.
  - Label every connector with transport/auth/payload/retry semantics (e.g., `HTTPS JSON · JWT`, `ARQ async · retry 3×`).
- **One-level containment:** Always put related components inside a `frame` (`board -> frame -> component`). Never nest frames inside frames.
- **Always label cloud services specifically:** On `uml.*` nodes, set `cloudServiceKey` (e.g., `"gcp:cloud-run"`, `"aws:rds"`, `"cloudflare:workers"`, `"k8s:ingress"`). Avoid bare provider logos without a service name and role.
- **Use semantic arrow presets:** Prefer `preset` on `connect` / `updateEdge` (explicit fields override preset):
  - `rest-api`: blue solid smooth step (`-->`)
  - `async-queue`: violet dashed curved animated (`dot` → `arrow`)
  - `db-storage`: emerald solid smooth step (`filled-diamond` end)
  - `bidirectional`: slate solid two-way (`<-->`)
  - `error-retry`: rose dashed sharp 90° (`open` end)
  - `weak-dep`: slate dotted straight thin (`open` end)
  - `er-1-to-n`: teal solid smooth step (`er-one-only` → `er-zero-many`)
  - `er-m-to-n`: teal solid smooth step (`er-many` → `er-many`)
- **Keep ports logical:** For left-to-right architecture flows, connect `right` → `left` (and `bottom` → `top` for vertical tiers). End architecture patches with `tidyFrame` (`mode: "flow-lr"` for connected graphs, `"grid"` for sticky/card collections).
- **Split cleanly:** Use `insertNodeOnEdge` to place middleware, caches, or queues on an existing connector instead of manually deleting and recreating two edges.
- **Keep labels scannable:** Use concise Thai or English titles, short `subtitle` roles (e.g., `"Managed Postgres"`), `section` for VPC/service groups (with `provider`, `subtitle`, and `items` chips), `callout` (`tone: "info" | "tip" | "warning" | "danger" | "note"`) for ADRs, and `code` for API contracts or health payloads.
- **Limit patch size:** Stay well under `100` ops per proposal (prefer 1 focused frame or 1 coherent change per proposal so human review stays fast).

## Common Errors & Recovery

| Error | Cause | Fix |
| --- | --- | --- |
| `FRAMEBOARD_MCP_ACTOR is not set` | Missing env var in MCP config | Set `FRAMEBOARD_MCP_ACTOR=<agent-name>` |
| `baseVersionMatch: false` / stale proposal | Human edited the board after your read | Re-run `get_board_outline`, rebase `ops`, `dry_run_patch`, re-propose |
| `Parent frame is locked` / locked abort | One op touches a `locked: true` frame | Drop that op or ask the human to unlock the frame |
| `Unknown cloudServiceKey` | Guessed service slug | Call `search_catalog` (`section: "cloud"`) and copy exact `key` |
| `DIRECT_PATCH_DISABLED` | Called direct `/patches` route | Use `propose_patch` (proposals workflow) |

## MCP Server Configuration Example

```json
{
  "mcpServers": {
    "frameboard": {
      "command": "node",
      "args": ["/path/to/frameboard/dist-server/mcp/index.js"],
      "env": {
        "FRAMEBOARD_API_URL": "http://127.0.0.1:8787",
        "FRAMEBOARD_MCP_ACTOR": "codex"
      }
    }
  }
}
```

## Patch Recipes

See [patch-recipes.md](references/patch-recipes.md) for copy-paste JSON examples covering cloud architecture frames, edge presets, `updateEdge`, `insertNodeOnEdge`, ADR callouts, and structured widgets.
