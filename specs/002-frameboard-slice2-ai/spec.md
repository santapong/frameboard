# Feature Specification: Frameboard Slice 2 + AI Agent Interop

- **Feature Branch:** `002-frameboard-slice2-ai` (proposed; no code written yet)
- **Created:** 2026-12-23
- **Status:** Baseline Ready — `Q5`–`Q8` resolved 2026-12-23; awaiting owner review before implementation
- **Owner:** Santapong
- **Builds on:** [001-frameboard-slice1](../001-frameboard-slice1/spec.md) (Slice 1 core implemented & locally verified)

---

## Sub-Slice Delivery Strategy (YAGNI Vertical Slicing)

Because Slice 2 covers six complementary product improvements, it ships in **four independently testable vertical sub-slices** rather than one large release:

1. **Slice 2A — Left Tool Rail, Quick Sticky UX & Auto-Layout** *(fixes Slice 1 bottom-dock overlap + prepares clean layout for AI edits)*
2. **Slice 2B — AI Agent Interop (Tier 1 + 2: Revisions, Typed Patch API, Markdown Export, MCP Server & Proposal Review Drawer)**
3. **Slice 2C — Formal Structured Components** *(Checklist, Mini Kanban, Editable Table, Rich Markdown Card + `schemaVersion: 1 → 2` migration)*
4. **Slice 2D — Ergonomics & Workshop Facilitation (Slice 3)** *(Marquee/Align/Distribute, `Ctrl+D`, `Ctrl+K`, Presentation Mode, Comments, Async Voting, Shared Server-Timestamp Timer)*

---

## PDLC Framing & Validation Gate

- **Observed friction from Slice 1 QA (2026-12-23):**
  1. The floating bottom dock overlapped the lower border of zoomed Frame `01`.
  2. Creating components dropped them at viewport center instead of directly into a chosen frame.
  3. Close node spacing pinched connector label pills (`"HTTPS / JSON"`, `"OK → v2"`).
- **Riskiest assumption:** Having an AI agent draft structured frames, stickies, and UML diagrams via MCP + Proposal Review saves time over drawing manually — *only* if auto-layout prevents messy piles and human review stays effortless.
- **Smallest validation experiment (run after Slice 2A + 2B):**
  - Give an agent one real feature brief or meeting note → agent calls `propose_patch` to create 1 Frame + stickies/cards/UML + connectors → review in Proposal Drawer → Apply → tidy → measure total time & manual corrections vs. **control case** (authoring the same brief manually in Frameboard).
- **Stop / pivot rule:** If manual correction of AI-generated node positions takes longer than authoring from scratch, pause further AI features and strengthen the **Auto-Layout (`tidyFrame`)** engine before proceeding to Slice 2C/2D.

---

## User Scenarios & Acceptance Criteria

### US7 (P1 · Slice 2A) — Miro-Style Left Tool Rail & Quick Sticky UX
1. **Given** an open board, **when** viewing the workspace, **then** the bottom floating dock is removed and replaced by a narrow **left vertical icon rail** (`~52px`) containing: `Select`, `Hand/Pan`, `Frame`, `Sticky` (5-color quick popover + **`N`** hotkey), `UML/Shapes` popover (`Service`, `Decision`, `Database`, `Actor`), `Card`, `Components` (Slice 2C), `Frames` drawer toggle, `Templates` drawer toggle, and `AI Proposals` drawer toggle (showing pending count badge).
2. **Given** a user drags a Sticky Note or Component from the left drawer onto the canvas over an unlocked Frame, **when** dropped, **then** the node inserts directly inside that Frame at the drop point (preserving local coordinates) and highlights the target frame while dragging.
3. **Given** focus is outside any editable text field / IME composition, **when** the user presses **`N`**, **then** the tool switches to quick-Sticky placement (or inserts a Sticky at pointer/viewport center with the last-used tone) and enters Thai/English edit mode safely.
4. **Given** a user zooms into Frame `01`, **when** the left drawer is collapsed, **then** the bottom edge of Frame `01` is completely unobstructed.

### US8 (P1 · Slice 2A) — One-Click Auto-Layout ("Tidy Frame")
1. **Given** an unlocked Frame containing Sticky Notes / Cards (or UML nodes + connectors), **when** the user clicks **Tidy Frame** (selecting `Grid` for notes/cards or `Flow (L→R)` for connected diagrams), **then** child nodes are repositioned cleanly inside the Frame with deterministic padding (`>= 40px` margin, `>= 100px` horizontal gap when connector labels exist so label pills never pinch adjacent text), resizing the Frame outward if needed in **one undoable command**.
2. **Given** a locked Frame, **when** **Tidy Frame** is triggered on it, **then** the action is blocked with a clear locked-frame notice.
3. **Negative case:** Calling `tidyFrame` on a Frame with `0` or `1` child makes no destructive shift and leaves connectors intact.

### US9 (P1 · Slice 2B) — Local Version History (`board_revisions`) & Rollback
1. **Given** a board saved over multiple edits or prior to applying an AI proposal, **when** the user opens **History**, **then** they see timestamped snapshots (`version`, `source`: `manual` | `proposal:<id>` | `patch:<actor>` | `pre-restore`, node/frame counts).
2. **Given** a chosen historical snapshot, **when** the user clicks **Restore as new version**, **then** the server saves a `pre-restore` snapshot of the current head, writes the restored document as `version + 1` atomically (requiring matching `expectedVersion`, else `409`), and never erases history.

### US10 (P1 · Slice 2B) — AI Agent Read/Write API, Markdown Export & Proposal Review Drawer
**Workflow UI decision sentence:** *"When an AI agent proposes edits to a board, the board owner needs to decide whether to Apply, Reject, or Download the proposal using a version-bound before/after summary (affected frames, added/updated/deleted items, and any lock or version conflicts)."*

1. **Markdown Spec Export:** `GET /api/boards/:id/export.md` (and `?frame=<frameId>`) returns deterministic, human/agent-readable Markdown listing frames, nodes, status/tags, Thai/English text, and connector relations (`[Service A] --(HTTPS / JSON)--> [Service B]`) with zero pixel noise.
2. **Proposal Creation (default safe agent path):** An external agent calls `propose_patch` (via MCP or `POST /api/boards/:id/proposals`) with `actor`, `summary`, `baseVersion`, and typed semantic `ops[]` per [patch-and-mcp.md](contracts/patch-and-mcp.md). The live board document is **not mutated**; a `pending` proposal row appears with a live badge on the left rail.
3. **Review Drawer (Workflow UI invariants):**
   - Names the object & consequence first: e.g., `"Proposal p_01 (codex · base v4): +1 Frame, +4 Stickies, +2 Connectors, 0 Deletes"` — never a vague "Apply AI changes" label.
   - Groups comparable before/after impact (affected frame names, target items, lock violations, and expandable raw JSON ops).
   - **Revision-bound authority:** If the live board is now at `v5` while proposal targets `baseVersion: 4`, **Apply** is **blocked as `STALE`** (explicit notice showing `base v4` vs `current v5`); user must reject or ask the agent to re-propose against `v5` (optional rebase preview only if explicitly added later).
   - Clicking **Apply** runs inside **one SQLite transaction**: validates all ops against current unlocked frames → records a `board_revisions` pre-apply snapshot → increments `version` → marks proposal `applied` → displays outcome inline.
   - Clicking **Reject** records optional reason and marks proposal `rejected`; live board stays untouched.
4. **Negative cases:**
   - Proposal touching a locked frame shows a clear validation error and blocks **Apply**.
   - Invalid op (unknown `kind`, dangling `source`/`target`, nested frame violating Q4, oversized ops batch) returns `400`/`422`/`413` and stores no corrupt state.
   - Direct `POST /api/boards/:id/patches` is rejected (`403`) when disabled by config or returns `409` on stale `expectedVersion`.

### US11 (P1 · Slice 2B) — Bounded Local MCP Server (`frameboard-mcp`)
1. **Given** an authorized local MCP client (Antigravity, Codex, Claude, or Hermes), **when** connected to `frameboard-mcp` pointing at the running loopback Frameboard HTTP API (`http://127.0.0.1:8787` / configurable URL), **then** it exposes **only** typed API-backed tools (zero direct SQLite file writes, zero arbitrary shell execution, zero outbound LLM calls).
2. **Given** an agent calls `propose_patch` against a board, **then** it receives `{ proposalId, status: "pending", baseVersion, summary, reviewUrl }` — and cannot self-approve a proposal (`apply_proposal` is **not** exposed to MCP agents!).

### US12 (P2 · Slice 2C) — Formal Structured Components (`schemaVersion: 2`)
1. **Checklist (`checklist`):** Add/toggle/reorder/delete Thai/English action items with completion counter (`3/5 done`).
2. **Mini Kanban (`kanban`):** 3–4 configurable columns (`To Do`, `Doing`, `Review`, `Done`), add/edit cards, move items left/right between columns cleanly inside the node without dragging the outer canvas (`nodrag`).
3. **Editable Table (`table`):** Configurable rows/columns (`<= 20 cols x 50 rows` Slice 2C bound), inline cell editing with Thai IME safety, header row styling.
4. **Rich Markdown Card (`doc.markdown`):** Edit/Preview toggle, **sanitized** Markdown rendering (headings, lists, code blocks, links — **strict XSS check** rejecting `<script>`, `javascript:`, inline event handlers!).
5. **Backward compatibility:** Opening or importing a `schemaVersion: 1` board auto-migrates cleanly in-memory to `schemaVersion: 2` via `migrateV1ToV2(doc)` with zero lost nodes/edges/Thai text (golden fixture unit test required!).

### US13 (P2 · Slice 2D / Slice 3) — Ergonomics & Workshop Facilitation
1. **Ergonomics:** Multi-select marquee (`Shift` + click or box-select), Align (`Left`, `Center`, `Right`, `Top`, `Middle`, `Bottom`), Distribute (`H` / `V`), Duplicate (`Ctrl+D`), Board Search (`Ctrl+K` jumping to matching Thai/EN frame or node), Frame Presentation Mode (`←` / `→` / `Esc` hiding editing chrome).
2. **Comments (`comment.thread`):** Pinned comments on a Frame or Node with author label, timestamp, and resolve toggle.
3. **Async Dot-Voting:** Board-level `votingSession` (`maxVotesPerPerson`, `active`, anonymous or named counts) persisted atomically with `version` guard.
4. **Shared Workshop Timer:** Server-stored `endsAt` ISO UTC timestamp (`pausedRemainingMs`, `running`) so all reloading/polling clients stay aligned within `<= 2s` without WebSockets.

---

## Explicit Out of Scope
- Built-in LLM provider / API key storage / chat billing inside Frameboard (Tier 3 deferred until Tier 1+2 PDLC test succeeds!)
- Real-time multiplayer cursors / CRDT (`Yjs`)
- Retrospective-specific templates
- Autonomous MCP self-approval (`apply_proposal` / `delete_board` stay human-only!)
- Image binary uploads & SaaS enterprise auth/SSO
- Direct raw SQLite access for external agents

---

## Resolved Decisions (formerly Open Clarifications — `T101`, 2026-12-23)

1. **`Q5` — Direct Agent Write Mode:** `POST /api/boards/:id/patches` is **disabled by default** (`403 DIRECT_PATCH_DISABLED`); only `propose_patch` → human Accept/Reject is active unless `FRAMEBOARD_ALLOW_DIRECT_PATCH=1` is explicitly set.
2. **`Q6` — `tidyFrame` Layout Engine:** Use a **zero-dependency deterministic Grid + simple layered Flow-LR** algorithm (`src/shared/layout.ts`, no `elkjs` dependency).
3. **`Q7` — `board_revisions` Retention:** Keep the **last 30 snapshots per board plus all `pre-restore` and `pre-apply` proposal snapshots** (prune older `manual`/`patch` rows inside save/apply cleanup).
4. **`Q8` — MCP Actor Attribution:** Read actor identity from static env var **`FRAMEBOARD_MCP_ACTOR`** per MCP client config (e.g., `codex`, `hermes`, `antigravity`); fallback refuses writes if unset.

---

## Success Criteria
- **SC-201 (Slice 2A):** Zero bottom-dock overlap on zoomed Frame `01`; drag-from-sidebar drops directly into target Frame; `tidyFrame` resolves `"HTTPS / JSON"` and `"OK → v2"` pinching visually.
- **SC-202 (Slice 2B):** Agent submits `propose_patch` via MCP → proposal badge appears → reviewing in Drawer shows exact counts/diff → **stale `baseVersion` test blocks Apply** → valid Apply creates `board_revisions` snapshot + updates board atomically → Rollback restores pre-apply bytes cleanly.
- **SC-203 (Slice 2B security):** `frameboard-mcp` does **not** expose `apply_proposal` or `delete_board`; direct patch respects `Q5`; invalid ops fail `400`/`422`/`413`.
- **SC-204 (Slice 2C):** All 4 new components (`checklist`, `kanban`, `table`, `doc.markdown`) survive save/reload, Thai IME edit, `schemaVersion: 1 → 2` migration fixture test, and Markdown XSS negative test (`<script>`/`javascript:`/`onerror=` stripped/escaped).
- **SC-205 (Slice 2D):** Multi-select align/distribute, `Ctrl+D`, `Ctrl+K`, Presentation Mode, Comments, async Voting, and server-timestamp Timer verified locally.
- **SC-206 (PDLC Gate):** Timed test of 1 real brief via AI Proposal vs. manual authoring recorded in `README.md` before authorizing Tier 3 in-app AI features.
