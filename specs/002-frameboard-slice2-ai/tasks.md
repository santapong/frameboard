# Task List — Frameboard Slice 2 + AI Agent Interop

Dependency-ordered tasks across sub-slices `2A` → `2B` → `2C` → `2D`.

> **Status (2026-12-23):** **Slices `2A`, `2B`, `2C`, and `2D` (`T103`–`T123`) implemented & locally verified** (`19/19` unit, `8/8` integration, live `frameboard-mcp` + floating Miro-style rail browser QA). `T102`, `T113`, and Docker build (`T124`) remain open below.

---

## Phase 0 — Review & Close Slice 1 Remaining Gates
- [x] **T101** Resolved `Q5`–`Q8` (direct patch disabled by default via `FRAMEBOARD_ALLOW_DIRECT_PATCH=1`; zero-dependency Grid + Flow-LR layout; keep last 30 snapshots + all `pre-restore`/`pre-apply` proposal snapshots; static `FRAMEBOARD_MCP_ACTOR` env var) and aligned `spec.md`, `contracts/patch-and-mcp.md`, and `plan.md`. *(Owner: Santapong — 2026-12-23)*
- [ ] **T102** Close Slice 1 open checks: interactive Thai IME typing at `50%`/`100%`/`150%` zoom (`T017`), live browser drag-reparent `A → B` keeping connectors (`T011`/`T014`), open actual `.svg` & `.pdf` exports (`T020`), two-tab browser `409` banner check, and Docker build (`T023`) on a host with sufficient PID headroom.

---

## Slice 2A — Left Tool Rail, Quick Sticky UX & Auto-Layout
- [x] **T103** Replaced bottom `.component-dock` with narrow left vertical icon rail (`52px`) + single collapsible drawer (`Frames`, `Templates`, `History`, `AI Proposals`). Confirmed zero overlap with zoomed Frame `01`.
- [x] **T104** Added 5-color Sticky Note quick-picker popover + **`N`** hotkey (IME-guarded) + HTML5 drag-from-drawer directly into unlocked target Frames + non-overlapping click placement. *(Browser QA verified popover + click insert; drag-drop E2E still open.)*
- [x] **T105** `[P]` Implemented `src/shared/layout.ts` (`tidyFrame` `grid` + `flow-lr` with `128px` col gap, locked Q6) + unit tests (cycles, locked frame refusal, `0`/`1` child no-op).
- [x] **T106** Wired **Tidy Frame** into Frame header & Inspector + undoable commit; verified clean wide clearance for `"Login"` and `"spec"` edge labels visually.

---

## Slice 2B — AI Agent Interop (Revisions, Patch API, Markdown Export, Proposals & MCP)
- [x] **T107** Implemented `src/shared/patches.ts` (`PatchOperation[]`, `ref` resolution, dry-run validation, impact summary, Q1/Q4/lock enforcement) + unit tests.
- [x] **T108** `[P]` Implemented `src/shared/markdownExport.ts` (`GET /api/boards/:id/export.md`, optional `?frame=`) + unit test.
- [x] **T109** Extended `src/server/db.ts` with `board_revisions` + `board_proposals`, `BEGIN IMMEDIATE` transactions, and locked Q7 retention (`30` regular + all `pre-apply`/`pre-restore`).
- [x] **T110** Added REST routes (`/export.md`, `/revisions`, `/restore`, `/proposals`, `/apply`, `/reject`, Q5-gated `/patches`) + integration tests (`7/7 PASS`).
- [x] **T111** Built `HistoryDrawer.tsx` + `ProposalDrawer.tsx` following `astrolab-workflow-ui` (verified pending badge `"1"`, `codex` actor, delta summary, `Apply (v1 → v2)`, and `v1 pre-apply` backup in browser).
- [x] **T112** Built `src/mcp/index.ts` (`frameboard-mcp` stdio server, HTTP-only, locked Q8 `FRAMEBOARD_MCP_ACTOR`, **8 allowed tools verified live**; zero forbidden tools).
- [ ] **T113** **PDLC Validation Experiment:** Run 1 real brief through `propose_patch` → Review Drawer → Apply → Tidy vs. manual baseline; record time/friction and decide Go / Revise / Stop before Slice 2C/Tier 3.

---

## Slice 2C — Formal Structured Components (`schemaVersion: 2`)
- [x] **T114** Bumped `schemaVersion: 2` with pure `migrateV1ToV2(doc)` + golden fixture test (also auto-migrated live board `b_83b16a06c4804608` seamlessly on read!).
- [x] **T115** `[P]` Implemented `ChecklistNode.tsx` (add/toggle/reorder/delete + progress badge; verified `2/3 → 3/3` live).
- [x] **T116** `[P]` Implemented `KanbanNode.tsx` (3 columns, move left/right, inline add/edit; verified `Doing → Done` live).
- [x] **T117** `[P]` Implemented `TableNode.tsx` (bounds `<= 20x50` enforced + unit-tested, inline Thai/EN cell edit).
- [x] **T118** `[P]` Implemented `MarkdownDocNode.tsx` + pure React `SafeMarkdown.tsx` (edit/preview toggle, XSS-verified live: `Docs` safe link, `javascript:alert(1)` blocked, `<script>` escaped; minor nested-paren `bad)` cosmetic note).
- [x] **T119** Wired all 4 widgets into `nodeRegistry`, left rail **Components** popover, `patches.ts`, `markdownExport.ts`, and `frameExporter.ts`. *(Visual `.png`/`.svg` export check for the 4 new widgets still open.)*

---

## Slice 2D — Ergonomics & Workshop Facilitation (Slice 3)
- [x] **T120** Added multi-select marquee (`selectionOnDrag`), floating Align/Distribute toolbar (`Left`/`Center`/`Right`/`Top`/`Middle`/`Bottom`/`H`/`V`), and Duplicate (`Ctrl+D`) + unit tests.
- [x] **T121** Added `Ctrl+K` Search Modal (`SearchModal.tsx`) jumping to matching Thai/EN Frames or Nodes (verified live with `"เทียบทางเลือก"`).
- [x] **T122** Added Frame Presentation Mode (`←`/`→`/`Esc`, hides all chrome; verified live `01/02 → 02/02 → Esc`).
- [x] **T123** Added `WorkshopDrawer.tsx` (pinned Comments w/ resolve, async Dot-Voting, server-authoritative UTC Timer `GET/POST /api/boards/:id/timer` + topbar pill). *(Minor follow-up: keep `WorkshopDrawer` on `Timer` sub-tab instead of remounting via `reloadLatest()`.)*
- [ ] **T124** Final Docker Compose ARM64/x86_64 check (pending host Docker PID headroom) + full regression test + release decision.
