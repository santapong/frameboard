# Implementation Plan — Frameboard Slice 2 + AI Agent Interop

- **Spec:** [spec.md](spec.md)
- **Contracts:** [contracts/patch-and-mcp.md](contracts/patch-and-mcp.md)
- **Constitution:** [constitution.md](../../.specify/memory/constitution.md)
- **Status:** Baseline ready — `Q5`–`Q8` locked 2026-12-23; awaiting owner review before implementation (no Slice 2 code written yet)

---

## 1. Architecture Overview

```mermaid
flowchart LR
  User["Human Owner (Browser)"] --> Rail["Left Tool Rail + Collapsible Drawer\n(Frames / Sticky / UML / Slice 2C / Proposals / History)"]
  Rail --> Canvas["@xyflow/react Canvas + Auto-Layout"]
  Canvas -->|"REST JSON + expectedVersion"| API["Hono Server (127.0.0.1:8787)"]
  Agent["External AI Agent\n(Antigravity / Codex / Claude / Hermes)"] -->|"stdio MCP"| MCP["frameboard-mcp (HTTP client only)"]
  MCP -->|"GET /export.md, POST /proposals"| API
  API --> Patch["Shared Patch Engine (dry-run + lock + Q4)"]
  Patch --> SQLite[("SQLite WAL:\nboards + board_revisions + board_proposals")]
```

---

## 2. Key Technical Decisions

### A. Left Tool Rail & Collapsible Drawer (Slice 2A)
- Narrow vertical icon rail (`52px`, `#FFFFFF`, crisp `1px` right border): `Select`, `Pan`, `Frame`, `Sticky` (popover w/ 5 tones + **`N`** hotkey), `Shapes/UML`, `Card`, `Components` (Slice 2C), divider, `Frames`, `Templates`, `History`, `AI Proposals` (with amber/blue count badge).
- Only **one** collapsible drawer (`248px`) opens at a time; clicking the active icon collapses it cleanly for maximum canvas width.
- **Drag-to-insert:** Use HTML5 drag (`application/x-frameboard-node`) onto `.canvas-area`, convert screen point via `rf.screenToFlowPosition()`, hit-test unlocked target Frame, and insert directly inside that Frame in **one undoable command**.
- Remove `.component-dock` from bottom center so zoomed Frames never overlap controls.

### B. Deterministic Auto-Layout (`src/shared/layout.ts`, locked Q6)
- Zero-dependency deterministic layout (no `elkjs`):
  - **`grid` mode:** Sort Stickies/Cards in reading order (y-bucket then x), compute column count from Frame aspect ratio, place below `FRAME_HEADER_HEIGHT + 28px` with `24px` gaps, expand Frame bounds gently if needed.
  - **`flow-lr` mode:** Topological layer assignment from `edges[]` (handling cycles cleanly via BFS visited set), column spacing `>= 120px` (prevents pinched connector labels like `"HTTPS / JSON"`!), row spacing `>= 48px`, auto-assign `right→left` or `bottom→top` ports where sensible.

### C. SQLite Schema Additions (Slice 2B)
```sql
CREATE TABLE IF NOT EXISTS board_revisions (
  id             TEXT PRIMARY KEY,
  board_id       TEXT NOT NULL REFERENCES boards(id),
  version        INTEGER NOT NULL,
  source         TEXT NOT NULL,     -- 'manual' | 'pre-apply' | 'pre-restore' | 'patch:<actor>'
  summary        TEXT NOT NULL,
  doc_json       TEXT NOT NULL,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS board_proposals (
  id              TEXT PRIMARY KEY,
  board_id        TEXT NOT NULL REFERENCES boards(id),
  actor           TEXT NOT NULL,
  summary         TEXT NOT NULL,
  base_version    INTEGER NOT NULL,
  ops_json        TEXT NOT NULL,
  impact_json     TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'applied' | 'rejected'
  reject_reason   TEXT,
  applied_version INTEGER,
  created_at      TEXT NOT NULL,
  resolved_at     TEXT
);
```
- Apply + Snapshot + Status transition execute inside **one explicit `BEGIN IMMEDIATE ... COMMIT` transaction** (rollback on any failure!).
- **Retention (locked Q7):** Retain the latest **30** `manual`/`patch` snapshots per board plus **all** `pre-restore` and `pre-apply` proposal snapshots.

### D. Proposal Review Drawer (`astrolab-workflow-ui` Pattern)
- Shows pending count badge in rail, lists proposals newest first.
- Selected proposal header states **actor + baseVersion + exact delta counts + STALE indicator**.
- Shows affected frame names (click to jump/fit frame!) and expandable list of individual ops (plus raw JSON toggle).
- Highlights lock conflicts or `baseVersion !== currentVersion` clearly above disabled **Apply** button.
- Provides distinct actions: **Apply (`v{N} → v{N+1}`)**, **Reject**, and **Download ops JSON**.

### E. `frameboard-mcp` Package (`src/mcp/index.ts`)
- Lightweight stdio MCP server using `@modelcontextprotocol/sdk` (runs cleanly in Node 24, **no** native addons, **no** direct SQLite handle).
- Strict HTTP calls to `FRAMEBOARD_API_URL` (`127.0.0.1:8787` default) with required static `FRAMEBOARD_MCP_ACTOR` label per client config (locked Q8; writes fail if unset).
- Exposes only the 8 safe tools from `contracts/patch-and-mcp.md`.

### F. `schemaVersion: 1 → 2` Migration (Slice 2C)
- Pure `migrateV1ToV2(doc)` converts `schemaVersion: 1` cleanly without touching existing node IDs/positions/edges/Thai text.
- Adds `checklist`, `kanban`, `table`, `doc.markdown` (and Slice 2D `comment.thread`, `votingSession`, `timerState`).
- **Markdown XSS safety:** Use a strict AST renderer (e.g., `react-markdown` with no raw HTML plugin, or explicit safe subset parser) + URL protocol allowlist (`http:`, `https:`, `mailto:`); reject `javascript:` and `data:` links!

### G. Security, Docker & Resource Considerations
- No LLM keys stored in Frameboard (Tier 1+2).
- `frameboard-mcp` talks HTTP only; never mounts or touches `/data/frameboard.db` directly.
- Build/test runs on an executable filesystem (`ext4`/`apfs`) if the checkout mount is `noexec`; Docker verification (`T023`) runs on a host with sufficient container PID headroom.
