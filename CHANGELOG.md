# Changelog

All notable changes to Frameboard are documented in this file. Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.8.0] - 2026-12-30

### Added
- **Astrolab Formal & Interactive Box Suite (`18 → 24` NodeKinds):**
  - `adr.card`: structured Architecture Decision Record matching Astrolab `adr-template.md` (status cycling pill, `Summary`/`Impact`/`Options` tabs, `.md` export, optional `targetFrameId` drill-down, expand modal).
  - `evidence.card`: Decision Whiteboard evidence & metric gate separating `observed_fact`, `hypothesis`, `synthetic_example`, and `unknown`, with `numerator / denominator`, missing-denominator warning, `reversingAssumption`, provenance footer, and `Pending`/`Continue`/`Stop`/`Defer`/`Revise` gates.
  - `er.entity` + Crow's Foot ER edge notation: typed columns with `PK`/`FK`/`UQ`/`IDX`/nullable flags, inline `+ Add column`, `Copy SQL DDL`, 5 new arrowheads (`er-one`, `er-one-only`, `er-zero-one`, `er-many`, `er-zero-many`), and 2 presets (`er-1-to-n`, `er-m-to-n`).
  - `diagram.sequence` & `diagram.state`: playable SVG lifeline stepper and interactive lifecycle state walker sharing `DiagramStepperBar.tsx`, playable in `?view=readonly`, with Mermaid `sequenceDiagram` / `stateDiagram-v2` export.
  - `animation.shot`: timed storyboard shot card with `durationSec`/`fps`/`aspectRatio`, muted-first video preview (`isSafeVideoSrc`: `https://` or loopback `http://127.0.0.1|localhost` only) or beat timer, `/api/media` poster upload, `CAM`/`ACT`/`SFX` cues, and `NEXT →` carry-over continuity state.
- Pure formatters (`src/shared/astrolabFormatters.ts`), 4 non-blocking Astrolab lint tips (`ADR_ACCEPTED_WITHOUT_ALTERNATIVES`, `EVIDENCE_MISSING_DENOMINATOR`, `EVIDENCE_MISSING_PROVENANCE`, `ER_MISSING_PRIMARY_KEY`), SVG/PNG/PDF export parity, `/docs` Chapter `06`, and unit suite `tests/unit/astrolabNodes.test.ts` (`84/84` unit, `19/19` integration, `4/4` boards valid).
- Updated `package.json`, `package-lock.json`, `frameboard-mcp`, `schema/frameboard.v2.schema.json`, `README.md`, `SECURITY.md`, `skills/frameboard/SKILL.md`, and CI branches (`main`, `develop`).

## [0.7.0] - 2026-12-30

### Added
- **Interactive Playable HTML Box (`html.widget`):** self-contained HTML/CSS/JS widgets strictly sandboxed via `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">` with injected CSP `default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;` (no `allow-same-origin`, parent DOM, cookie, or API access).
- 5 built-in Astrolab presets (`flow-player`, `quorum-calc`, `workflow-review`, `ui-prototype`, `blank`), pointer-event gating (`Play`/`Pause`/`Replay`), inline `</> Code` editor, `Expand` modal, and static SVG/DOM exports.

## [0.6.1] - 2026-12-30

### Added
- **Visual PR Picture Compare Modal (`VisualPrCompareModal.tsx`):** `All Frames`, `Side by Side` Before vs After, and `Overlay Diff` views with diff-highlighted `VisualSubCanvas`.
- Decluttered `ProposalDrawer.tsx` showing human frame titles instead of raw `frame_*` IDs, color-coded pills, live SVG thumbnails, and collapsed raw op details.

## [0.6.0] - 2026-12-30

### Added
- **Hybrid Option C Visual Sub-Canvas Lens:** clicking `▸ Inside (N)` floats the linked Detail Frame diagram (nodes + edges) inline over dimmed Frame 00 with zero layout shift or JSON diff.
- **8 System Design Blueprints (`100%` engineering depth)** and **`/docs` Playbook** with DravenIQ Catalog Hybrid layout.
- Upgraded `frameboard-mcp` to **16 bounded tools** (added `create_board_from_blueprint` and `search_catalog` `section: "blueprints"`).
- Added non-blocking engineering domain lint guards (`CACHE_MISSING_GUARD`, `DB_MISSING_POOL_OR_BACKUP`, `AI_AGENT_MISSING_GUARDRAIL`).

## [0.5.0] - 2026-12-29

### Added
- **5 Multi-Role Depth Lenses (`metadata.lens`):** `engineering` (CTO), `executive` (CEO), `finance` (CFO), `marketing` (CMO), and `business` (COO) with role-specific spec templates and non-engineering `actor → DB` suppression.
- **C4 Hierarchy Drill-Down (`targetFrameId` / `targetFrameRefOrId`)** and `insideItems` module chips across `uml.*` and `card` nodes, with `BROKEN_DRILLDOWN_TARGET` lint guard.

## [0.4.0] - 2026-12-28

### Added
- **Visual PR Mode & Zero-LLM Depth Lint:**
  - `src/shared/boardLint.ts`: 10 deterministic zero-LLM rules, weighted `depthScore` (`0–100%`), `TECHNICAL_SPEC_TEMPLATES`, and 1-click quick fixes.
  - `src/shared/proposalDiff.ts`: composite visual diff preview (`+added` / `~modified` / `-deleted`), field-level `Before → After` inspector, cherry-pick op exclusions, and `lintBefore → lintAfter` delta.
  - Added `GET /api/boards/:id/lint`, structured `lint` in `POST /api/boards/:id/patches/validate`, SSE `proposal.created`/`proposal.resolved` `board_event` updates, and 15th MCP tool `lint_board`.
  - Added `LintPopover`, `Tech XX%` menubar pill, `N AI PR` badge, `SPEC` UML badge, `40px` frame header description pill, and Inspector `Insert Template` actions.
- **Technical Debt Resolution Sprint (TD-1 – TD-6):**
  - **Exports & Spec View parity:** routed SVG/PNG edges via `routeObstacleAvoidingEdge`, per-color/head marker registry (fixing bidirectional PNG markers), `zIndex`-sorted children, full `section` provider/subtitle/`Inside:` chips, base64-inlined `/api/media/*` in SVG/PDF, image decode await in PNG, PDF `<base>` tag, non-sticky empty font CSS cache, and `useMemo` in `SpecDocView`.
  - **Atomic Branch Merge & 3-Way Hygiene:** `db.mergeBranchAtomic` single `BEGIN IMMEDIATE` transaction (exactly 1 `pre-apply` snapshot, 0 on conflict, optional version checks, exact LCA ancestor fast-forward), lock-protected node/frame conflict guards, and 3-way merging of `comments`, `voting.votesByVoter`, and `metadata` (`tags`/`group`).
  - **GitHub Sync Hardening:** `baseBranch`/`filePath` validation, `clearToken: true`, atomic `in_progress` sync reservation with retry-after-failure, strict `404`-only `createRef` fallback, partial `commitSha` retention on PR failure, and deterministic UI idempotency keys.
  - **Lock Enforcement & Routing Speed:** lock checks on `addEdge`, `updateEdge`, `deleteEdge`, `reverseEdge`, `insertNodeOnEdge`, `clusterStickiesByColor`, and `tidyFrame`; bbox pre-filtering + branch-and-bound pruning in `pickLabelPoint`.
  - **Frontend UX Debt:** `/api/media` upload wiring in `fileToMediaPayload`, `EditableText` `Escape` cancel + `size={1}` + `min-width: 0`, `TableNode` header `flexShrink: 0`, `GhostBranchButtons` `pointercancel`/`blur`/unmount cleanup, and `readOnly` hardening across `DrawioMenubar`, `BranchModal`, `HistoryDrawer`, `WorkshopDrawer`, and `BoardCanvas`.
  - **Docs & Version Alignment:** synced `package.json`, `frameboard-mcp`, `README.md`, `SECURITY.md`, and `CHANGELOG.md` to `0.4.0` and 15 MCP tools.

## [0.3.0] - 2026-12-25

### Added
- **106 Cloud Services & 106 Logos/Symbols**, 6 arrow presets, smart `+` drag-to-wire ghost connectors, `Section/Zone` grouping chips, `Code`, `Callout/ADR`, `Timeline`, `Emoji`, and magic-byte validated `/api/media`.
- **Platform Hardening & Git/Branching:** compact draw.io-style 2-tier menubar, optional `FRAMEBOARD_AUTH_MODE=oauth`, scoped `fb_pat_...` agent tokens, AES-256-GCM encrypted GitHub Sync via Octokit Git Data API, board branching with 3-way semantic merge, SSE presence cursors, and obstacle-avoiding A* orthogonal edge router.

## [0.2.0] - 2026-12-23

### Added
- **Features #1–#6 (Productivity, Docs & Sharing)**
  - **#1 Contextual `+` Ghost Connectors:** Hover any UML, Card, or Sticky node to spawn connected nodes on `top`, `right`, `bottom`, or `left` with 120px label-safe spacing.
  - **#2 Rapid Keyboard Branching:** `Tab` branches a connected child node right; `Enter` spawns a sibling below sharing the incoming parent edge.
  - **#3 Sticky-to-Kanban Promotion & Bulk Clustering:** Promote any Sticky Note directly into a Mini Kanban column (preserving tone tag and removing dangling edges); cluster all stickies inside a Frame by color tone.
  - **#4 Cloud / Infra Icon Pack:** Optional `icon` badge (`docker`, `k8s`, `nginx`, `gateway`, `cloud`, `server`, `worker`, `queue`, `postgres`, `sqlite`, `redis`, `shield`, `cpu`, `webhook`, `globe`) on UML nodes with Inspector picker and SVG/PNG label export.
  - **#5 Read-Only Share Links & Self-Contained SVG Export:** `?view=readonly` hides editing rails/mutations and displays a `Read-only snapshot` badge; SVG exports base64-embed offline `Inter` and `Noto Sans Thai` `.woff2` subsets.
  - **#6 Doc-Synced Spec View & `Alt + Drag` Clone:** Toggle `Spec View` to review live SVG Frame previews alongside synchronized Markdown specs; hold `Alt` while dragging any non-frame node to leave an exact clone at the original position.
- **Floating Miro-Style UI & UX Polish:** Full-bleed canvas with 48px floating left tool rail, collapsed-by-default floating panels, frosted `Search ⌘K` and `Present` controls, zoom pill with MiniMap toggle and `?` shortcuts modal, alignment snap guides, multi-select align/distribute/duplicate, and zero-flash Workshop Timer syncing.
- **Slice 2C & 2D Structured Widgets & Collaboration:** `Checklist`, `Mini Kanban`, `Editable Table`, `Markdown Doc` (`SafeMarkdown`), `schemaVersion: 1 → 2` lossless migration, comments, dot voting, and UTC server-authoritative shared timer.
- **Slice 2B AI Agent Interop (`frameboard-mcp`):** Bounded 8-tool stdio MCP server (HTTP-only), typed `PatchOperation[]`, Q5-gated direct patch endpoint, Proposal Review Drawer, and `board_revisions` history with Q7 retention and rollback.
- **Open-Source Release Pack:** Added MIT `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, GitHub Actions CI workflow, issue templates, and PR template.

### Verified
- `npm run typecheck` (client + server + mcp) passed with 0 errors.
- `npm test` passed: 24/24 unit tests, 8/8 API integration tests.
- `npm run build` passed (`vite build` + `tsc -p tsconfig.server.json`).
- npm dependency license audit: 266 locked packages, 0 flagged (MIT / ISC / BSD / Apache-2.0 / OFL-1.1 / CC-BY-4.0).

## [0.1.0] - 2026-12-23

### Added
- **Slice 1 Core Canvas:** `@xyflow/react` (MIT) infinite canvas, 1-level titled Frames (`clipContent`, `lock`), formal UML shapes (`service`, `decision`, `database`, `actor`), orthogonal/straight port-bound connectors, Sticky Notes, Structured Cards, Thai/English IME-safe inline editing, offline `@fontsource` Inter & Noto Sans Thai fonts, 50-step Undo/Redo, 1.5s autosave with `409 Conflict` handling, per-frame PNG (2×)/SVG/PDF export, REST API with Node 24 built-in `node:sqlite` (WAL mode), and Dockerfile / Compose config.
