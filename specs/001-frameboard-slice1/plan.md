# Implementation Plan — Frameboard Slice 1

- **Spec:** [spec.md](spec.md)
- **Data Model:** [data-model.md](data-model.md)
- **API Contracts:** [contracts/api.md](contracts/api.md)
- **Constitution:** [constitution.md](../../.specify/memory/constitution.md)
- **Status:** Baseline ready — `Q1`–`Q4` locked 2026-12-23; awaiting owner review before implementation

---

## 1. Summary & Architecture

Build a single-repo, self-hosted TypeScript web app (`frameboard`) combining:
- **Frontend:** React + TypeScript + Vite + `@xyflow/react` (MIT) + self-hosted `Inter` and `Noto Sans Thai` fonts (`@fontsource` or bundled `.woff2` assets so Docker runs offline).
- **Backend:** Lightweight Node.js HTTP server (`Hono` + `@hono/node-server`) serving both `/api/*` and the compiled Vite SPA from one container, backed by **SQLite in WAL mode**.
  - *Runtime verification (`T002`):* Check host & ARM64 Docker Node.js version first — prefer `node:sqlite` if Node LTS ships it stably in our pinned image, or `better-sqlite3` if prebuilt ARM64 + x86_64 binaries install cleanly without extra native build issues. Record the chosen driver and exact pinned image digest/version before `T006`.
- **Validation:** Shared `zod` (or equivalent strict validator) schema module used by both client import and server `PUT`/`import` endpoints so client and server never drift.

```mermaid
flowchart LR
  Browser["Browser (React + @xyflow/react + Thai/EN Fonts)"] -->|"REST JSON /api/* (expectedVersion)"| Server["Hono Node Server (SPA + API)"]
  Server -->|"WAL mode, parameterized SQL"| SQLite["SQLite (/data/frameboard.db)"]
  Browser -->|"Stage 1 export (client)"| Export["PNG / SVG / PDF / JSON"]
  Server -.->|"Stage 2 fallback ONLY if Q3+spike fails"| Chromium["Optional Playwright Profile (off on Pi)"]
```

---

## 2. Proposed Repository Layout (when implementation is authorized)

```text
frameboard/
  .specify/memory/constitution.md
  specs/001-frameboard-slice1/      # spec, plan, data-model, contracts, tasks, checklists
  src/
    shared/
      schema.ts                     # BoardDocument types + validation (shared client/server)
      coordinates.ts                # Pure world<->local reparent math + frame hit-testing
      commands.ts                   # Pure graph ops (reparent, delete w/ edge cleanup, lock check)
    client/
      components/
        canvas/                     # BoardCanvas (@xyflow/react wrapper, drag-reparent hooks)
        nodes/
          FrameNode.tsx             # Header, clip toggle, lock toggle, resize handle
          UmlNode.tsx               # service / decision / database / actor + 4 ports
          CardNode.tsx              # Structured card w/ status pill & tag
          StickyNode.tsx            # Formal restrained-tone sticky note
        edges/
          ConnectorEdge.tsx         # Orthogonal smoothstep / straight + label + arrow
        chrome/                     # Toolbar, Frame Navigator sidebar, Properties panel, Conflict banner
      ime/
        EditableText.tsx            # nodrag/nopan/nowheel + compositionstart/end guard
      export/
        frameExporter.ts            # Per-frame PNG/SVG/PDF export pipeline
      store/
        boardStore.ts               # Immutable doc + 50-step undo/redo + autosave + 409 state
      styles/                       # Design tokens (formal light canvas, Noto Sans Thai + Inter)
    server/
      index.ts                      # Hono app, static SPA serving, /healthz, 5 MiB limit
      db.ts                         # SQLite WAL init, parameterized CRUD, atomic CAS update
      routes/boards.ts              # REST handlers matching contracts/api.md
  tests/
    unit/                           # coordinates, commands, schema validation, optimistic lock
    integration/                    # HTTP API tests (200/201/400/404/409/413/422)
    e2e/                            # Playwright smoke: frame reparent, Thai IME zoom, 409 tab test, export
  Dockerfile                        # Multi-stage node alpine/slim (ARM64 + x86_64)
  docker-compose.yml                # Single service, named SQLite volume, 127.0.0.1 bind
```

*(Note: No separate `apps/` + `packages/` monorepo tooling in Slice 1 — keep a single `package.json` with clean `src/shared`, `src/client`, `src/server` folders per YAGNI.)*

---

## 3. Hard Engineering Decisions & Design Details

### A. Visual Language (Formal, Not Sketchy)
- Canvas background: soft cool gray (`#F8FAFC`) with subtle `#CBD5E1` dot grid.
- Frames: pure white (`#FFFFFF`) or subtle tint cards, `1px` crisp `#CBD5E1` border (`#2563EB` when selected), `40px` titled header bar with frame index, lock icon, clip icon, and per-frame export button.
- UML/Flowchart nodes: clean `8px` radius cards (`decision` diamond with clean SVG stroke + readable inner label, `database` cylinder icon header, `actor` structured card), consistent `Inter` + `Noto Sans Thai` typography, restrained slate/blue/emerald/amber/rose accent tokens.
- Avoid hand-drawn jitter, bright highlighter clutter, or heavy drop shadows.

### B. Frame Containment, Clipping & Reparenting
- `@xyflow/react` receives `frames` sorted **before** child nodes in `nodes[]`.
- On **drag start**, snapshot child node's world position and check whether its parent frame (or target frame) is locked.
- On **drag stop**, compute node center in world coordinates → find topmost intersecting unlocked `FrameNode` (excluding itself and avoiding depth > 1):
  - If target parent changed (e.g., `A -> B`, `A -> root`, `root -> A`), run pure `reparentNode(doc, nodeId, newParentId)` which recomputes `newLocal = W(n) - W(newParent)` atomically inside **one** undoable command.
  - Because `ConnectorEdge` references `node.id` + `portId` (not parent frame), cross-frame connectors stay attached automatically.
- **Visual clipping (`clipContent: true`):** Apply `overflow: hidden` only on the Frame's **body content layer**, NOT on the React Flow SVG edge layer — so cross-frame connectors remain fully visible while overflowing nodes inside a frame clip cleanly! *(Verify exact z-index / SVG rendering behavior empirically in `T010` + `T013` because React Flow renders edges inside a separate SVG layer relative to parent-child DOM nodes!)*

### C. Thai + English IME Safety (`EditableText.tsx`)
- Every inline editor sits inside a wrapper with React Flow classes `nodrag nopan nowheel`.
- Maintain an `isComposingRef` toggled by `onCompositionStart` / `onCompositionEnd`.
- Suppress `Escape`/`Enter`/`Backspace`/`Delete`/`Space` shortcut propagation while `isComposingRef.current === true` or focus is inside `<input>`/`<textarea>`/`contenteditable`.
- Apply explicit `line-height: 1.5` and vertical padding for Thai upper/lower vowels and tone marks (`ั ิ ี ึ ื ุ ู ่ ้ ๊ ๋`) to avoid descender/ascender clipping inside zoomed transforms.
- Test interactively in a real browser at `50%`, `100%`, and `150%` zoom (`T017`).

### D. Per-Frame Export Pipeline (Two-Stage Gate)
- **Stage 1 (Slice 1 default — lightweight, zero server Chromium):**
  - **SVG export:** Clone/render frame header, clipped node shapes, text, and edges into a clean standalone SVG embedding local font declarations (`Noto Sans Thai` + `Inter`).
  - **PNG export:** Render frame subtree at `devicePixelRatio >= 2` (using `html-to-image` / Canvas draw after `document.fonts.ready`), cropped strictly to frame outer bounds (including header!).
  - **PDF export:** Generate a clean print layout sized to the frame's exact aspect ratio (`@page { size: <w>px <h>px; margin: 0 }`) containing the selected frame only (or multi-page deck: one frame per page).
- **Mandatory Visual Gate (`T020`):** Open actual exported `.png`, `.svg`, and `.pdf` files and inspect Thai combining marks, border crispness, clipping, and connector arrows.
- **Stage 2 Fallback (locked Q3 — only if Stage 1 fails visual check):** Optional Docker Compose profile `export-chromium` running Playwright to screenshot/print the frame route; disabled by default on Raspberry Pi / low-RAM hosts.

### E. Undo/Redo & Autosave Interaction
- Maintain a bounded 50-step client history (`past[]`, `present`, `future[]`) of immutable `BoardDocument` snapshots (ignoring transient drag pixels — commit one snapshot on `dragStop`, `resizeEnd`, or edit `blur`/`Escape`).
- Autosave debounces `1.5s` after mutations (disabled while `isComposing === true` or during active drag).
- Save sends `expectedVersion`; on `409 Conflict`, pause autosave immediately and surface the conflict banner so user edits are never dropped.

### F. Slice 2 & 3 Future Extension Points (YAGNI-minimal)
- New component types plug into `nodeRegistry` (a simple `Record<NodeKind, { Component, defaultSize, defaultData, label }>`) and `schema.ts` discriminated union.
- No premature plugin loader, event bus, or CRDT adapter layer in Slice 1.

---

## 4. Resource, Testing & Deployment Guardrails

- **Host capacity check before heavy phases:** Before installing Playwright/Chromium or running Docker builds locally, check host free RAM/disk; run one heavy phase at a time.
- **ARM64 Pi compatibility:** Pin a multi-arch `node:22-slim` (or LTS verified in `T002`) image; verify `docker compose config` and inspect image size & RSS during local test before proposing any Pi deployment. *(Actual Pi deployment is NOT authorized by this plan.)*
- **Backup & rollback:** SQLite WAL volume at `/data/frameboard.db`; JSON export provides board-level portable backup; soft-delete column (`deleted_at`) protects against accidental board deletion. Pre-migration backup rule: copy DB file before any future `schemaVersion` bump.
