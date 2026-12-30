# Task List — Frameboard Slice 1

Dependency-ordered implementation & verification tasks. `[P]` marks tasks that can run in parallel once their prerequisite phase finishes.

> **Status (2026-12-23):** Slice 1 code implemented & locally verified (`node:sqlite` on Node `v24.22.2`); Docker image build (`T022`–`T023`), interactive Thai IME at zoom (`T017`), SVG/PDF visual inspection, drag-reparent E2E, and PDLC Alpha review (`T024`) remain open/pending as marked below.

---

## Phase 0 — Clarifications & Bootstrap

- [x] **T001** Resolve `Q1`–`Q4` in [spec.md](spec.md#resolved-decisions-formerly-open-clarifications--t001-2026-12-23) (Q1 detach children on frame delete, Q2 no built-in login / `127.0.0.1` bind, Q3 optional `export-chromium` Compose profile fallback, Q4 1-level frame containment only) and align `data-model.md`, `contracts/api.md`, `plan.md`, and `checklists/requirements.md`. *(Owner: Santapong — completed 2026-12-23)*
- [x] **T002** Inspected Node `v24.22.2` / Docker `29.10.2` / `node:sqlite` (`DatabaseSync` built-in — zero native addons for ARM64/x86_64); initialized `git` on `main`; created `package.json`, `tsconfig*.json`, `vite.config.ts`, `.gitignore`. *(Note: builds/tests run on an executable ext4 staging directory when the working mount is `noexec`.)*
- [x] **T003** Bundled self-hosted `Inter` and `Noto Sans Thai` via `@fontsource` + formal light CSS tokens (`#F8FAFC` canvas, dot grid, restrained accents). Verified **0 external CDN requests** in browser QA.

---

## Phase 1 — Foundational Schema, Pure Graph Math & Persistence API

- [x] **T004** Implemented `src/shared/schema.ts` with `BoardDocument` (`schemaVersion: 1`), `FrameNode`, `UmlNode`, `CardNode`, `StickyNode`, `ConnectorEdge`, and strict validator enforcing finite coords, 1-level `parentId` (locked Q4), duplicate IDs, dangling edges/parents, and `5 MiB` budget.
- [x] **T005** `[P]` Implemented `src/shared/coordinates.ts` and `src/shared/commands.ts` (world↔local math, frame hit-testing, `reparentNode`, `deleteNode` w/ Q1 detach-to-root, dangling edge cleanup, frame lock enforcement).
- [x] **T006** Implemented `src/server/db.ts` (`node:sqlite` WAL mode, parameterized CRUD, atomic CAS `409 VERSION_CONFLICT`, soft delete).
- [x] **T007** Implemented `src/server/index.ts` and `src/server/routes/boards.ts` matching `contracts/api.md` + static SPA serving + `127.0.0.1` default bind (locked Q2).
- [x] **T008** Ran unit (`7/7 PASS`) + API integration (`4/4 PASS`) tests covering round-trip coords, lock blocking, Q1 frame detach, dangling edges, `409` stale write preservation, `400`, `422`, `413`, `404`.

---

## Phase 2 — US1: Separate Titled Frames, Clipping & Reparenting

- [x] **T009** Built `BoardCanvas.tsx` (`@xyflow/react` wrapper, frames-before-children sort, dot grid, minimap, controls, dock, guarded shortcuts).
- [x] **T010** Built `FrameNode.tsx` (`40px` header, resize, lock/clip toggles, export menu) + drag-stop reparent hook + computed per-child `clip-path` + Frame Navigator + `?frame=<id>` focus (fixed Inspector overlap on sidebar focus).
- [ ] **T011** *(Unit tests done; interactive browser drag-reparent `A → B` E2E test still pending.)*

---

## Phase 3 — US2: Formal Flowchart / UML Nodes & Port-Bound Connectors

- [x] **T012** `[P]` Built `UmlNode.tsx` (`uml.service`, `uml.decision`, `uml.database`, `uml.actor`) with 4 handles (`top`, `right`, `bottom`, `left`), inline editing, accent tokens, resize.
- [x] **T013** Built `ConnectorEdge.tsx` (orthogonal/straight, arrow/diamond markers, dashed toggle, editable label; fixed `.react-flow__edgelabel-renderer` `z-index: 25` so labels paint crisply above frames).
- [ ] **T014** *(Unit test verified; live browser drag Node 1 from `Frame A` to `Frame C` connector check still pending.)*

---

## Phase 4 — US3: Structured Cards, Sticky Notes & Thai + English IME Gate

- [x] **T015** `[P]` Built `EditableText.tsx` (`nodrag nopan nowheel`, `compositionstart`/`compositionend` guard, `line-height: 1.5`).
- [x] **T016** Built `CardNode.tsx` and `StickyNode.tsx` wired into `nodeRegistry` and component dock.
- [ ] **T017** *(Partially verified: Thai rendering + inline edit `"กำลังออกแบบระบบ v2"` + reload persistence verified visually with 0 clipped marks; interactive live IME composition keystrokes at `50%`, `100%`, and `150%` zoom still pending manual verification.)*

---

## Phase 5 — US4 & US5: Persistence UI, Undo/Redo, JSON Backup & Per-Frame Export

- [x] **T018** Built `useBoardStore.ts` (50-step undo/redo, `1.5s` debounced autosave paused during drag/IME, manual Save, `409 Conflict` banner with *Reload latest*, *Download my copy JSON*, *Save as new board*).
- [x] **T019** Built `Dashboard.tsx` (`/`) with blank board create, Thai/English sample board button, JSON Export/Import UI, and clear error banners.
- [ ] **T020** Implemented `frameExporter.ts` (**PNG 2x** via offscreen `html-to-image` + standalone **SVG** + print-CSS **PDF**). **PNG visually verified (`frameboard-api-sqlite.png`, 96,309 bytes): crisp Thai diacritics, frame header, borders, diamond, arrowheads!** *(Sample board spacing widened afterward to give `"HTTPS / JSON"` & `"OK → v2"` clean clearance; SVG disk inspection & PDF print popup check still pending.)*
- [ ] **T021** *(Conditional — NOT triggered for PNG because Stage 1 passed Thai visual check; keep optional Q3 `export-chromium` Compose profile deferred unless SVG/PDF fails.)*

---

## Phase 6 — US6: Docker Packaging, Verification & PDLC Alpha Gate

- [x] **T022** Created multi-stage `Dockerfile` (`node:24-slim`), `.dockerignore`, and `docker-compose.yml` (named SQLite volume, `127.0.0.1:8787:8787` bind per Q2, `512m`/`128` PID limits, `/healthz` healthcheck).
- [ ] **T023** *(Blocked in initial dev environment due to host rootless Docker PID headroom limit. Re-run `docker compose up --build` + restart persistence + two-tab browser `409` click-through on a host with sufficient PID headroom.)*
- [ ] **T024** **PDLC Alpha Review Gate:** Recreate the control 1-frame 5-node architecture diagram alongside Excalidraw; record observed editing friction, export quality, Thai IME results, and Docker image size/RAM; decide **Go to Slice 2 (Kanban/Table/RichDoc)**, **Revise**, or **Stop**. *(Depends: T023)*
