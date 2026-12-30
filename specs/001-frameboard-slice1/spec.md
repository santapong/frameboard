# Feature Specification: Frameboard Slice 1 (Alpha Foundation)

- **Feature Branch:** `001-frameboard-slice1` (proposed; repository not initialized yet)
- **Created:** 2026-12-23
- **Status:** Baseline Ready — `Q1`–`Q4` resolved 2026-12-23; awaiting owner review before implementation
- **Owner:** Santapong
- **Roadmap context:**
  - **Slice 1 (this spec):** Separate titled Frames, formal Flowchart/UML nodes + port-bound connectors, Sticky/Structured Cards, Thai/English IME zoom safety, async persistence + `409` conflict guard, JSON backup/import, per-frame PNG/SVG/PDF export, Docker SQLite self-hosting.
  - **Slice 2 (deferred):** Checklists / Kanban boards, editable Tables, Rich Markdown Docs/Notes.
  - **Slice 3 (deferred):** Comments, async Voting, shared server-timestamp Workshop Timer, multi-user permissions.

---

## PDLC Framing & Validation Gate

- **User & job:** Personal or internal team member designing technical architecture, product specs, system/workflow plans, and running workshops/sprint planning (excluding retrospectives) where stock open-source whiteboards feel too informal and lack structured frames/components.
- **Comparator:** Current workflow (self-hosted Excalidraw or manual diagram tools).
- **Riskiest assumptions to test in Slice 1:**
  1. `@xyflow/react` `parentId` frames with custom clipping/reparenting feel formal and dependable without connector loss.
  2. Thai + English IME typing works cleanly inside zoomed (`50%`, `100%`, `150%`) DOM nodes.
  3. Per-frame PNG/SVG/PDF export renders crisp Thai diacritics, borders, and SVG connectors without requiring a heavy server browser by default.
  4. Async optimistic concurrency (`409 Conflict`) prevents accidental overwrite during multi-tab/async edits.
- **Control (no-effect) case:** Recreate one simple 1-frame, 5-node architecture diagram that already works fine in Excalidraw to verify Frameboard does not regress basic creation speed, selection, or readability.
- **Stop / pivot rule:** If Slice 1 fails Thai IME composition at zoom, loses connectors on frame reparenting, or produces broken Thai export across both client and fallback methods, pause before adding Slice 2 components and re-evaluate the rendering/export engine.

---

## User Scenarios & Testing

### US1 (P1) — Separate Titled Frames & Reparenting
Users need formal, visually distinct frames (artboards/slides) that group and clip components independently.

- **Acceptance Criteria:**
  1. **Given** an open board, **when** the user creates a Frame, **then** it renders with a visible title header, crisp border, clean background fill, resize handles, and unique ID.
  2. **Given** nodes placed inside Frame A, **when** the user drags or resizes Frame A, **then** all child nodes move relative to Frame A while keeping their visual spacing intact.
  3. **Given** a child node inside Frame A, **when** the user drags it so its center crosses into Frame B (or onto the root canvas), **then** its `parentId` updates atomically, its world position does **not** jump, and any attached connectors remain connected to the same source/target ports.
  4. **Given** a Frame with `clipContent: true`, **when** a child extends past the frame boundary, **then** the overflowing region is visually clipped (toggleable to unclipped for editing) and excluded from that frame's export.
  5. **Given** a Frame with `locked: true`, **when** the user tries to drag, resize, delete, or reparent nodes into/out of it, **then** the UI blocks the mutation and shows a locked indicator until explicitly unlocked.
  6. **Given** multiple Frames on one board, **when** the user clicks a Frame in the frame navigator sidebar (or navigates via `#board=<id>&frame=<frameId>`), **then** the viewport smoothly centers and fits that Frame.

### US2 (P1) — Formal Flowchart / UML Nodes & Port-Bound Connectors
Users need clean diagramming primitives with connectors that stay anchored during edits.

- **Acceptance Criteria:**
  1. **Given** the component toolbar, **when** the user inserts a node of type `service`, `decision`, `database`, or `actor`, **then** it renders with formal typography, consistent border radius/stroke, editable title/subtitle, and 4 explicit connection ports (`top`, `right`, `bottom`, `left`).
  2. **Given** two nodes (in the same frame or different frames), **when** the user connects port `right` of Node 1 to port `left` of Node 2, **then** an orthogonal (`smoothstep`) or straight connector renders with optional directional arrowhead and editable inline label.
  3. **Given** a connector between Node 1 (in Frame A) and Node 2 (in Frame B), **when** Frame A moves, Node 1 resizes, or Node 1 reparents to Frame C, **then** the connector stays attached to the exact ports and re-routes cleanly without detaching.
  4. **Given** a connector whose target or source node is deleted, **when** the deletion executes, **then** the dangling connector is removed cleanly inside the same undo step.

### US3 (P1) — Structured Cards / Sticky Notes & Reliable Thai + English IME
Users need lightweight text cards for specs and sprint workshops with dependable bilingual input.

- **Acceptance Criteria:**
  1. **Given** a board, **when** the user adds a `card` (titled structured note with optional status/tag pill) or `sticky` (color-coded concise note), **then** it can live inside a Frame or on the root canvas and supports inline editing.
  2. **Given** a board zoomed to **`50%`, `100%`, and `150%`**, **when** a user enters edit mode on a Frame title, UML node, Card, or Sticky Note and types Thai combining text (e.g., `กำลังออกแบบระบบ`, `ผู้ใช้งาน`, `ตั้งค่าเครือข่าย`) mixed with English identifiers (e.g., `API v2 / auth_token`), **then**:
     - Typing never triggers canvas pan, zoom, drag, or node-delete shortcuts (`Backspace`, `Delete`, `Space`).
     - IME composition candidates do not prematurely commit or duplicate characters.
     - Vowels and tone marks render cleanly without vertical clipping or baseline drift.
  3. **Given** an edited node, **when** the user presses `Escape` or clicks outside, **then** edit mode exits cleanly and commits a single undoable history entry.

### US4 (P1) — Async Persistence, Share Link & Conflict Guard
Users need reliable save/reload and safe async collaboration without real-time cursors.

- **Acceptance Criteria:**
  1. **Given** the board dashboard, **when** the user creates a new board, **then** the server persists it with `schemaVersion: 1` and `version: 1` and opens `/boards/<id>`.
  2. **Given** edits on `/boards/<id>`, **when** the user clicks Save (or autosave triggers after debounce), **then** the client sends `PUT /api/boards/:id` with `expectedVersion`; on success the server increments `version` atomically and returns the new `version` and `updatedAt`.
  3. **Given** Tab A and Tab B both load `version: 1`, and Tab A saves `version: 2`, **when** Tab B attempts to save with `expectedVersion: 1`, **then** the server returns **`409 Conflict`** with the server's current `version` and `updatedAt`, **without** overwriting Tab A's changes, and Tab B displays a clear conflict banner offering *Reload latest*, *Download my copy (JSON)*, or *Save as new board*.
  4. **Given** a shared URL `/boards/<id>` (or `/boards/<id>?frame=<frameId>`), **when** another user opens it, **then** they see the latest saved state and can edit in place subject to the same `version` guard.
  5. **Given** `Ctrl+Z` / `Ctrl+Shift+Z` (`Cmd` on macOS), **when** pressed outside a text input, **then** client undo/redo reverts/reapplies the last structural edit (move, reparent, resize, add, delete, property change) across at least 50 steps.

### US5 (P1) — Per-Frame Export (PNG, SVG, PDF) & JSON Backup
Users need formal, shareable exports per frame and lossless board backups.

- **Acceptance Criteria:**
  1. **Given** a Frame containing a title header, Thai + English text, UML nodes, a Card, and internal connectors, **when** the user exports that Frame as **PNG**, **SVG**, or **PDF**, **then** the exported file shows only that Frame (header + clipped contents), crisp fonts/Thai diacritics, intact borders, and rendered connectors at clean resolution (`>= 2x` for PNG).
  2. **Given** a board exported via **Export JSON**, **when** re-imported via **Import JSON** as a new board, **then** all frames, parent-child links, positions, nodes, connectors, and text round-trip identically.
  3. **Given** a malformed JSON file or a JSON file with an unsupported `schemaVersion` (e.g., `schemaVersion: 99`), **when** imported, **then** the server returns `400` or `422` with a clear error message and leaves existing boards untouched.

### US6 (P2) — Docker Self-Hosting & Recovery
Users need a single, reproducible container setup runnable locally or on ARM64 hardware (e.g., Raspberry Pi).

- **Acceptance Criteria:**
  1. **Given** a clean machine with Docker, **when** running `docker compose up --build`, **then** one container starts, passes `GET /healthz`, serves both the built SPA and `/api/*`, and persists SQLite data (WAL mode) to a named volume.
  2. **Given** a saved board, **when** the container is restarted (`docker compose restart`), **then** the board reopens with identical `version`, frames, nodes, connectors, and Thai text.
  3. **Given** an offline environment after image build, **when** loading the app in a browser, **then** `Inter` and `Noto Sans Thai` fonts load from local container assets (no external Google Fonts CDN dependency).

---

## Functional & Non-Functional Requirements

- **FR-001:** Support `schemaVersion: 1` immutable/versioned JSON document structure per [data-model.md](data-model.md).
- **FR-002:** Enforce `parentId` hierarchy rules: only `frame` nodes may act as parents in Slice 1 (no arbitrary nested frame-in-frame depth > 1 unless clarified; prevents recursive layout/export bugs in v1).
- **FR-003:** World-to-local coordinate conversion MUST be exact during reparenting (tested via unit tests with non-zero offsets).
- **FR-004:** Connectors render above frames and below active drag previews; cross-frame edges remain visible even when `clipContent: true` is enabled on source or target frames (only nodes inside the frame clip visually, not connectors crossing out of the frame boundary).
- **FR-005:** All keyboard shortcuts check whether focus is inside an editable element or IME composition is active before firing.
- **FR-006:** Server-side payload validation rejects unknown `kind` values, dangling `source`/`target` edge IDs, non-finite numbers (`NaN`/`Infinity`), and payloads exceeding a configurable max size (default `5 MiB` per board in Slice 1).
- **NFR-001 (Performance):** Smooth pan/zoom and drag on boards with up to `300` nodes across `10` frames on a standard laptop browser (measured visually / frame timing check during verification).
- **NFR-002 (Fonts & Assets):** Self-hosted `Inter` and `Noto Sans Thai` fonts bundled in the build; zero mandatory outbound network calls at runtime.
- **NFR-003 (Security baseline):** Parameterized SQL queries only; escape/sanitize any SVG/HTML text rendered during export; serve strict JSON content types; bind Docker port to `127.0.0.1` by default in example Compose unless user configures reverse proxy (e.g., Tailscale/nginx).

---

## Explicit Out of Scope (Non-Goals for Slice 1)

- Freehand pen / sketchy drawing strokes
- Real-time multiplayer cursors, live presence, or CRDT (`Yjs`) sync
- Retrospective templates
- Slice 2 components: Checklists/Kanban, editable Tables, Rich Markdown Docs
- Slice 3 components: Comments, Voting, Shared Workshop Timer
- Nested frames inside frames (depth > 1)
- Enterprise SSO, SAML/SCIM, audit logs, SaaS multi-tenancy, billing
- Image uploads / binary asset storage (deferred to Slice 2+ to keep SQLite JSON clean)
- Public cloud deployment config (Cloudflare/Vercel)

---

## Resolved Decisions (formerly Open Clarifications — `T001`, 2026-12-23)

1. **`Q1` — Deleting a non-empty Frame:** **Detach** child nodes onto the root canvas preserving their exact world positions inside one undoable command (zero accidental child loss; attached connectors stay intact).
2. **`Q2` — Auth & network exposure for Docker self-host:** **No built-in app login in Slice 1**; bind Docker port to `127.0.0.1` by default for local use or placement behind a reverse proxy / Tailscale + OAuth proxy.
3. **`Q3` — Per-frame PDF/PNG export fallback on Pi ARM64:** If Stage 1 client-side export fails Thai diacritics or connector fidelity in `T020`, implement an **optional `export-chromium` Playwright/Chromium Docker Compose profile** (disabled by default on RAM-constrained ARM64 Pi).
4. **`Q4` — Nested frames (frame inside frame):** **1-level Frame containment only** (`board → frame → component`) in Slice 1; `frame` nodes may not set `parentId`.

---

## Success Criteria

- **SC-001:** All 6 acceptance tests in US1–US6 pass on the built Docker image (with US6 verified after `docker compose restart`).
- **SC-002:** Unit tests pass for coordinate conversion/reparenting, cycle/depth rejection, dangling edge cleanup, schema validation (`400`/`422`), and optimistic concurrency (`409`).
- **SC-003:** Visual inspection of screenshots confirms Thai combining marks and English text remain legible and unclipped during editing at `50%`, `100%`, and `150%` zoom.
- **SC-004:** Visual inspection of exported **PNG, SVG, and PDF** files for a mixed Thai/English Frame confirms intact frame header, clipping, connectors, and Thai diacritics.
- **SC-005:** Two-tab concurrent edit negative test returns `409 Conflict` and preserves the earlier saved version losslessly.
- **SC-006:** Zero runtime errors or external CDN font requests in browser console when run offline inside Docker.
- **SC-007:** PDLC comparison note completed against the control 1-frame 5-node diagram task (record observed clarity/time/friction and explicit go / revise / stop decision before starting Slice 2).
