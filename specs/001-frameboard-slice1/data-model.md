# Data Model — Frameboard Slice 1 (`schemaVersion: 1`)

## 1. Document Envelope (`BoardDocument`)

Single canonical JSON structure stored per board in SQLite and exported/imported verbatim.

```ts
export type SchemaVersion = 1;

export interface BoardDocument {
  schemaVersion: SchemaVersion;
  id: string;              // UUID v4 or URL-safe ULID
  title: string;           // 1..200 chars
  viewport: {
    x: number;
    y: number;
    zoom: number;          // clamped e.g. 0.1..4.0
  };
  nodes: BoardNode[];
  edges: ConnectorEdge[];
  metadata?: {
    createdFrom?: string;  // e.g. "import" | "blank"
  };
}
```

## 2. Node Types (Slice 1 Discriminated Union)

All nodes share base geometry fields matching `@xyflow/react` conventions. Future slices extend `kind` without breaking `schemaVersion: 1` readers (or bump to `schemaVersion: 2` with explicit migration if existing fields change).

```ts
export type NodeKind =
  | "frame"
  | "uml.service"
  | "uml.decision"
  | "uml.database"
  | "uml.actor"
  | "card"
  | "sticky";

export interface BaseNode {
  id: string;
  kind: NodeKind;
  parentId?: string;       // Must reference a node with kind === "frame" (Slice 1 depth <= 1)
  position: {
    x: number;             // Relative to parent frame if parentId is set; else world space
    y: number;
  };
  size: {
    width: number;         // > 0, finite
    height: number;        // > 0, finite
  };
  zIndex?: number;
  locked?: boolean;
}

export interface FrameNode extends BaseNode {
  kind: "frame";
  parentId?: undefined;    // Locked Q4 (2026-12-23): 1-level containment only in Slice 1
  data: {
    title: string;
    description?: string;
    fill: string;          // Hex token from restrained palette, default "#FFFFFF"
    borderColor: string;   // Default "#CBD5E1"
    clipContent: boolean;  // Default true
    order: number;         // Display order in frame navigator / slide export
  };
}

export interface UmlNode extends BaseNode {
  kind: "uml.service" | "uml.decision" | "uml.database" | "uml.actor";
  data: {
    title: string;
    subtitle?: string;
    accentColor: string;   // Formal accent token
    body?: string;
  };
}

export interface CardNode extends BaseNode {
  kind: "card";
  data: {
    title: string;
    body: string;          // Plain text in Slice 1 (Markdown rich doc deferred to Slice 2)
    status?: "todo" | "in_progress" | "review" | "done" | "note";
    tag?: string;
  };
}

export interface StickyNode extends BaseNode {
  kind: "sticky";
  data: {
    text: string;
    tone: "amber" | "sky" | "emerald" | "rose" | "slate";
  };
}

export type BoardNode = FrameNode | UmlNode | CardNode | StickyNode;
```

### Reserved Future `kind` Names (Not Implemented in Slice 1)
- **Slice 2:** `"checklist"`, `"kanban"`, `"table"`, `"doc.markdown"`
- **Slice 3:** `"comment.thread"`, `"timer.widget"` (plus board-level `votes[]` / `timerState`)

## 3. Connector Edges (`ConnectorEdge`)

```ts
export type PortId = "top" | "right" | "bottom" | "left";

export interface ConnectorEdge {
  id: string;
  source: string;          // Must exist in nodes[] and not be a deleted ID
  sourcePort: PortId;
  target: string;          // Must exist in nodes[]
  targetPort: PortId;
  style: "orthogonal" | "straight";
  arrowEnd: "none" | "arrow" | "diamond";
  label?: string;
  dashed?: boolean;
}
```

## 4. Hierarchy & Coordinate Invariants

1. **Parent validity:** If `node.parentId` is set, the referenced parent MUST exist in `nodes[]`, MUST have `kind === "frame"`, and MUST NOT be the node itself.
2. **Depth limit (Slice 1, locked Q4):** `frame` nodes cannot have `parentId` (max nesting depth = 1).
3. **Array ordering:** When mapping to `@xyflow/react`, `frame` nodes MUST appear before any child nodes referencing them.
4. **Coordinate transform on reparent:**
   - World position of node `n`:
     - If `n.parentId` is undefined: `W(n) = n.position`
     - If `n.parentId === p.id`: `W(n) = { x: p.position.x + n.position.x, y: p.position.y + n.position.y }`
   - Reparenting `n` to `newParent` (`FrameNode | undefined`) preserves visual position:
     - `newLocal = newParent ? { x: W(n).x - newParent.position.x, y: W(n).y - newParent.position.y } : W(n)`
   - Round-trip property: reparenting `root -> A -> B -> root` returns exact original `W(n)` within floating-point tolerance (`<= 0.01 px`).
5. **Lock enforcement:** If `frame.locked === true`, dragging/resizing/deleting the frame, dragging children out of or new nodes into that frame, and mutating child nodes inside it are rejected in the store/UI.
6. **Delete semantics:**
   - **Deleting a non-frame node** removes all edges where `edge.source === node.id || edge.target === node.id` in the same atomic undoable command.
   - **Deleting an unlocked Frame (locked Q1):** detaches all direct child nodes onto the root canvas (`parentId = undefined`, `position = W(child)`) in the same atomic undoable command; child nodes and their attached connectors remain intact. Only edges directly targeting the Frame itself (if any) are removed.
7. **Frame header offset:** Frame header occupies a fixed reserved height (e.g., `40 px`) at the top edge; reparent drop hit-testing accounts for the full outer frame rect, while clipping applies to the frame body container below the header (or full frame bounds with header above body).

## 5. SQLite Persistence Schema (WAL Mode)

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS boards (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  version        INTEGER NOT NULL DEFAULT 1,
  doc_json       TEXT NOT NULL,
  created_at     TEXT NOT NULL, -- ISO-8601 UTC
  updated_at     TEXT NOT NULL, -- ISO-8601 UTC
  deleted_at     TEXT           -- Nullable soft-delete timestamp for recovery
);

CREATE INDEX IF NOT EXISTS idx_boards_updated_at
  ON boards (updated_at DESC)
  WHERE deleted_at IS NULL;
```

### Optimistic Concurrency Update Rule
```sql
UPDATE boards
SET title = :title,
    schema_version = :schemaVersion,
    version = version + 1,
    doc_json = :docJson,
    updated_at = :updatedAt
WHERE id = :id
  AND deleted_at IS NULL
  AND version = :expectedVersion;
```
- `changes === 1` → return `200 OK` with new `version` and `updatedAt`.
- `changes === 0` → check whether board exists & is active:
  - Missing/deleted → `404 Not Found`
  - Exists with different `version` → `409 Conflict` returning `{ error: "VERSION_CONFLICT", serverVersion, serverUpdatedAt }`.

*(Optional lightweight revision snapshots table `board_revisions` is deferred unless needed — keeps Slice 1 SQLite small and simple. JSON export/import provides explicit backup.)*

## 6. Validation Rules (Server + Import Boundary)

- `schemaVersion` must equal `1` (otherwise `422 UNSUPPORTED_SCHEMA_VERSION`).
- All numeric coordinates, sizes, and zoom values must be finite (`Number.isFinite`); `width > 0`, `height > 0`, `zoom` within `[0.1, 4.0]`.
- Duplicate `node.id` or duplicate `edge.id` rejected (`400`).
- Dangling `edge.source`, `edge.target`, or `node.parentId` rejected (`400`).
- Max serialized JSON body size: `5 MiB` default (`413`).
- `title` trimmed length `1..200`.
