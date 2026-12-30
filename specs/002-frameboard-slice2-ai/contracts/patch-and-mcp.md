# Contracts — Typed Patch API, Proposals, Revisions, Markdown Export & MCP

- **Builds on:** [Slice 1 REST API](../../001-frameboard-slice1/contracts/api.md)
- **Default bind:** `http://127.0.0.1:8787` (loopback only per locked Q2)
- **Authority split:** External AI agents read boards and submit **Proposals** (`pending`). Human owners inspect & **Apply / Reject** Proposals or **Restore** Revisions. No MCP tool may self-approve a Proposal or delete a Board.

---

## 1. Typed Semantic Patch Operations (`PatchOperation[]`)

Max `100` operations per patch/proposal request (keeps diffs reviewable and bounded).

```ts
export type PatchOperation =
  | { op: "addFrame"; ref: string; title: string; position?: { x: number; y: number }; size?: { width: number; height: number }; fill?: string; clipContent?: boolean }
  | { op: "addNode"; ref: string; parentRefOrId?: string; kind: Exclude<NodeKind, "frame">; position?: { x: number; y: number }; size?: { width: number; height: number }; data: Record<string, unknown> }
  | { op: "connect"; ref?: string; sourceRefOrId: string; sourcePort: PortId; targetRefOrId: string; targetPort: PortId; style?: "orthogonal" | "straight"; arrowEnd?: "none" | "arrow" | "diamond"; label?: string; dashed?: boolean }
  | { op: "updateNode"; nodeId: string; dataPatch: Record<string, unknown> }
  | { op: "moveNode"; nodeId: string; position: { x: number; y: number } }
  | { op: "reparentNode"; nodeId: string; newParentId?: string | null }
  | { op: "deleteNode"; nodeId: string }   // Applies locked Q1 detach rule for frames
  | { op: "deleteEdge"; edgeId: string }
  | { op: "tidyFrame"; frameRefOrId: string; mode: "grid" | "flow-lr" };
```

- `ref` lets a single proposal create Frame `ref: "f_new"`, create nodes referencing `parentRefOrId: "f_new"`, connect them, and call `tidyFrame: "f_new"` atomically without knowing server UUIDs in advance!
- **Atomic dry-run validation:** Every patch runs in memory against a cloned `BoardDocument`, enforcing `validateBoardDocument`, lock rules (`isNodeLocked`), and 1-level containment (**Q4**). Any single failing op aborts the entire patch with `400` / `422` / `409`.

---

## 2. REST Endpoints

### `GET /api/boards/:id/export.md?frame=<frameId>`
Returns deterministic Markdown (`text/markdown; charset=utf-8`) for humans and AI agents:
- Board title, `schemaVersion`, `version`, last updated timestamp
- Per Frame (`## 01 · <title>`), nodes grouped cleanly (UML, Cards, Stickies, Slice 2C checklists/kanban/tables/docs)
- Edge list (`- [Actor: ผู้ใช้งาน] --(HTTPS / JSON)--> [Service: กำลังออกแบบระบบ]`)

### `GET /api/boards/:id/revisions`
Lists saved snapshots (`id`, `boardId`, `version`, `source`, `summary`, `frameCount`, `nodeCount`, `createdAt`) newest first.

### `GET /api/boards/:id/revisions/:revId`
Fetches full snapshot document for inspection/diff preview.

### `POST /api/boards/:id/revisions/:revId/restore`
- **Body:** `{ "expectedVersion": 7 }`
- Atomically saves a `pre-restore` snapshot of current `v7`, writes snapshot doc as `v8`, returns `200 { id, version: 8, restoredFromVersion }`.
- Returns `409 VERSION_CONFLICT` if `expectedVersion` is stale.

### `POST /api/boards/:id/proposals`
Creates a **pending** proposal without modifying the live board.
- **Body:** `{ "actor": "codex", "summary": "Draft API auth flow frame", "baseVersion": 4, "ops": [...] }`
- **Dry-run check:** Validates `ops[]` against the board at `baseVersion` (if board is already past `baseVersion`, returns `409` or flags `baseVersion` mismatch cleanly so agent re-reads first).
- **201 Created:** `{ "proposalId": "p_...", "status": "pending", "baseVersion": 4, "impact": { "addedFrames": 1, "addedNodes": 4, "addedEdges": 3, "updatedNodes": 0, "deletedNodes": 0, "affectedFrameIds": [...] }, "reviewUrl": "/boards/:id?proposal=p_..." }`

### `GET /api/boards/:id/proposals?status=pending`
Lists proposals (`pending` | `applied` | `rejected` | `stale`). Computes `stale: proposal.baseVersion !== board.version` dynamically at read time so stale proposals are never mislabeled ready.

### `POST /api/boards/:id/proposals/:proposalId/apply` *(human UI only — NOT exposed in MCP)*
- **Body:** `{ "expectedVersion": 4 }`
- Rejects `409 STALE_PROPOSAL` if `proposal.baseVersion !== expectedVersion` or board `version !== expectedVersion`.
- Rejects `409 PROPOSAL_NOT_PENDING` if already `applied`/`rejected`.
- Inside **one SQLite transaction**: saves `pre-apply` revision snapshot → applies `ops[]` → validates final doc → updates `boards` (`version + 1`) → marks proposal `applied` (`applied_version`, `applied_at`).

### `POST /api/boards/:id/proposals/:proposalId/reject` *(human UI only — NOT exposed in MCP)*
- **Body:** `{ "reason": "Optional note" }`
- Marks proposal `rejected`; live board untouched.

### `POST /api/boards/:id/patches` *(direct patch — locked Q5)*
- Disabled by default (`403 DIRECT_PATCH_DISABLED`) unless `FRAMEBOARD_ALLOW_DIRECT_PATCH=1` is explicitly configured (locked Q5, 2026-12-23).
- When enabled: requires `{ "actor", "summary", "expectedVersion", "ops" }`, saves `board_revisions` pre-patch snapshot, applies atomically, returns `200 { id, version, impact }` or `409`.

---

## 3. Local MCP Server Tool Catalog (`frameboard-mcp`)

Communicates strictly over HTTP to `FRAMEBOARD_API_URL` (default `http://127.0.0.1:8787`). Zero raw SQLite access.

| Tool | Kind | Purpose | Key Guardrails |
| --- | --- | --- | --- |
| `list_boards` | Read | List active boards with IDs, versions, counts | Read-only |
| `get_board` | Read | Return current `BoardDocument` + `version` | Read-only |
| `get_frame` | Read | Return single frame + children + attached edges | Read-only |
| `export_board_markdown` | Read | Return structured Markdown spec (optional `frameId`) | Token-efficient agent context |
| `propose_patch` | Propose | Submit typed `PatchOperation[]` as `pending` proposal | Dry-run validated, `baseVersion` bound, locked-frame safe, does **not** overwrite live board |
| `list_proposals` | Read | Check proposal statuses (`pending`, `applied`, `rejected`, `stale`) | Read-only |
| `get_proposal` | Read | Inspect impact summary & rejection reason | Read-only |
| `create_board` | Create | Create a new blank board for agent drafting | Cannot overwrite existing boards |

**Explicitly excluded from MCP (human-only):** `apply_proposal`, `reject_proposal`, `delete_board`, `restore_revision`.
