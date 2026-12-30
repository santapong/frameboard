import {
  getWorldPosition,
  indexNodes,
  sortFramesFirst,
  worldToLocalPosition,
} from "./coordinates.js";
import type {
  BoardDocument,
  BoardNode,
  CalloutNode,
  CardStatus,
  ChecklistNode,
  ConnectorEdge,
  FrameNode,
  KanbanNode,
  PortId,
  Position,
  Size,
  StickyTone,
  TableNode,
  UmlNode,
} from "./schema.js";
import {
  FRAME_HEADER_HEIGHT,
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
} from "./schema.js";

export type CommandResult =
  | { ok: true; doc: BoardDocument; changed: boolean }
  | { ok: false; reason: string };

export function isNodeLocked(
  node: BoardNode,
  nodesById: ReadonlyMap<string, BoardNode>,
): boolean {
  if (node.locked) return true;
  if (node.parentId) {
    const parent = nodesById.get(node.parentId);
    if (parent?.locked) return true;
  }
  return false;
}

export function addNode(doc: BoardDocument, node: BoardNode): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  if (nodesById.has(node.id)) {
    return { ok: false, reason: `Node "${node.id}" already exists.` };
  }
  if (node.parentId !== undefined) {
    if (node.kind === "frame") {
      return { ok: false, reason: "Nested frames are disabled in Slice 1." };
    }
    const parent = nodesById.get(node.parentId);
    if (!parent || parent.kind !== "frame") {
      return { ok: false, reason: `Invalid parent frame "${node.parentId}".` };
    }
    if (parent.locked) {
      return { ok: false, reason: `Frame "${parent.data.title}" is locked.` };
    }
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: sortFramesFirst([...doc.nodes, node]),
    },
  };
}

export function reparentNode(
  doc: BoardDocument,
  nodeId: string,
  newParentId: string | undefined,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node) {
    return { ok: false, reason: `Node "${nodeId}" not found.` };
  }
  if (node.kind === "frame" && newParentId !== undefined) {
    return { ok: false, reason: "Nested frames are disabled in Slice 1." };
  }
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Cannot reparent a locked node or child of a locked frame." };
  }

  let newParent: FrameNode | undefined;
  if (newParentId !== undefined) {
    const candidate = nodesById.get(newParentId);
    if (!candidate || candidate.kind !== "frame") {
      return { ok: false, reason: `Target parent "${newParentId}" is not a frame.` };
    }
    if (candidate.locked) {
      return { ok: false, reason: `Target frame "${candidate.data.title}" is locked.` };
    }
    newParent = candidate;
  }

  if (node.parentId === newParentId) {
    return { ok: true, changed: false, doc };
  }

  const worldPos = getWorldPosition(node, nodesById);
  const nextLocal = worldToLocalPosition(worldPos, newParent);

  const nextNodes = doc.nodes.map((n) => {
    if (n.id !== nodeId) return n;
    const { parentId: _oldParent, ...rest } = n;
    return newParentId
      ? ({ ...rest, parentId: newParentId, position: nextLocal } as BoardNode)
      : ({ ...rest, position: nextLocal } as BoardNode);
  });

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: sortFramesFirst(nextNodes),
    },
  };
}

export function moveNode(
  doc: BoardDocument,
  nodeId: string,
  nextLocalPosition: Position,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node) return { ok: false, reason: `Node "${nodeId}" not found.` };
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Cannot move a locked node or child of a locked frame." };
  }
  if (
    node.position.x === nextLocalPosition.x &&
    node.position.y === nextLocalPosition.y
  ) {
    return { ok: true, changed: false, doc };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === nodeId ? ({ ...n, position: { ...nextLocalPosition } } as BoardNode) : n,
      ),
    },
  };
}

export function resizeNode(
  doc: BoardDocument,
  nodeId: string,
  nextSize: Size,
  nextLocalPosition?: Position,
): CommandResult {
  if (
    !Number.isFinite(nextSize.width) ||
    !Number.isFinite(nextSize.height) ||
    nextSize.width <= 0 ||
    nextSize.height <= 0
  ) {
    return { ok: false, reason: "Size must be positive finite numbers." };
  }
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node) return { ok: false, reason: `Node "${nodeId}" not found.` };
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Cannot resize a locked node or child of a locked frame." };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === nodeId
          ? ({
              ...n,
              size: { width: nextSize.width, height: nextSize.height },
              position: nextLocalPosition ? { ...nextLocalPosition } : n.position,
            } as BoardNode)
          : n,
      ),
    },
  };
}

/**
 * Toggle lock state explicitly (allowed even when currently locked so users can unlock).
 */
export function setNodeLocked(
  doc: BoardDocument,
  nodeId: string,
  locked: boolean,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node) return { ok: false, reason: `Node "${nodeId}" not found.` };
  if (Boolean(node.locked) === locked) {
    return { ok: true, changed: false, doc };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === nodeId ? ({ ...n, locked } as BoardNode) : n,
      ),
    },
  };
}

export function updateNodeData(
  doc: BoardDocument,
  nodeId: string,
  updater: (node: BoardNode) => BoardNode,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node) return { ok: false, reason: `Node "${nodeId}" not found.` };
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Cannot edit a locked node or child of a locked frame." };
  }
  const updated = updater(node);
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) => (n.id === nodeId ? updated : n)),
    },
  };
}

/**
 * Delete semantics (locked Q1, 2026-12-23):
 * - Deleting an unlocked Frame detaches all direct child nodes onto the root canvas
 *   preserving their exact world positions and keeping child connectors intact.
 * - Deleting a non-frame node removes all edges targeting or sourced from it.
 */
export function deleteNode(doc: BoardDocument, nodeId: string): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const target = nodesById.get(nodeId);
  if (!target) return { ok: false, reason: `Node "${nodeId}" not found.` };
  if (isNodeLocked(target, nodesById)) {
    return { ok: false, reason: "Cannot delete a locked node or child of a locked frame." };
  }

  let nextNodes: BoardNode[];
  if (target.kind === "frame") {
    nextNodes = doc.nodes
      .filter((n) => n.id !== nodeId)
      .map((n) => {
        let updated: BoardNode = n;
        if (n.parentId === nodeId) {
          const worldPos = getWorldPosition(n, nodesById);
          const { parentId: _oldParent, ...rest } = n;
          updated = { ...rest, position: worldPos } as BoardNode;
        }
        // Clear dangling drill-down link on unlocked uml.* / card nodes targeting the deleted frame.
        if (
          (updated.kind.startsWith("uml.") || updated.kind === "card") &&
          !isNodeLocked(n, nodesById) &&
          (updated.data as { targetFrameId?: string }).targetFrameId === nodeId
        ) {
          const { targetFrameId: _oldTarget, ...restData } = updated.data as Record<string, unknown>;
          updated = { ...updated, data: restData } as BoardNode;
        }
        return updated;
      });
  } else {
    nextNodes = doc.nodes.filter((n) => n.id !== nodeId);
  }

  const nextEdges = doc.edges.filter(
    (e) => e.source !== nodeId && e.target !== nodeId,
  );

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: sortFramesFirst(nextNodes),
      edges: nextEdges,
    },
  };
}

export function addEdge(doc: BoardDocument, edge: ConnectorEdge): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const src = nodesById.get(edge.source);
  const dst = nodesById.get(edge.target);
  if (!src || !dst) {
    return { ok: false, reason: "Connector endpoints must reference existing nodes." };
  }
  if (isNodeLocked(src, nodesById) || isNodeLocked(dst, nodesById)) {
    return { ok: false, reason: "Cannot connect a locked node or child of a locked frame." };
  }
  if (doc.edges.some((e) => e.id === edge.id)) {
    return { ok: false, reason: `Edge "${edge.id}" already exists.` };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      edges: [...doc.edges, edge],
    },
  };
}

export function deleteEdge(doc: BoardDocument, edgeId: string): CommandResult {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, reason: `Edge "${edgeId}" not found.` };
  const nodesById = indexNodes(doc.nodes);
  const src = nodesById.get(edge.source);
  const dst = nodesById.get(edge.target);
  if (
    (src && isNodeLocked(src, nodesById)) ||
    (dst && isNodeLocked(dst, nodesById))
  ) {
    return { ok: false, reason: "Cannot delete connector attached to a locked node or frame." };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      edges: doc.edges.filter((e) => e.id !== edgeId),
    },
  };
}

export function updateEdge(
  doc: BoardDocument,
  edgeId: string,
  patch: Partial<Omit<ConnectorEdge, "id" | "source" | "target">>,
): CommandResult {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, reason: `Edge "${edgeId}" not found.` };
  const nodesById = indexNodes(doc.nodes);
  const src = nodesById.get(edge.source);
  const dst = nodesById.get(edge.target);
  if (
    (src && isNodeLocked(src, nodesById)) ||
    (dst && isNodeLocked(dst, nodesById))
  ) {
    return { ok: false, reason: "Cannot edit connector attached to a locked node or frame." };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      edges: doc.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
    },
  };
}

export type AlignAxis = "left" | "center-h" | "right" | "top" | "middle-v" | "bottom";

/**
 * Aligns 2+ unlocked nodes sharing the same world coordinate frame.
 */
export function alignNodes(
  doc: BoardDocument,
  nodeIds: readonly string[],
  axis: AlignAxis,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const targets = nodeIds
    .map((id) => nodesById.get(id))
    .filter((n): n is BoardNode => Boolean(n) && !isNodeLocked(n!, nodesById));
  if (targets.length < 2) {
    return { ok: true, changed: false, doc };
  }

  const worldRects = targets.map((n) => {
    const wp = getWorldPosition(n, nodesById);
    return { node: n, x: wp.x, y: wp.y, w: n.size.width, h: n.size.height };
  });

  const minX = Math.min(...worldRects.map((r) => r.x));
  const maxX = Math.max(...worldRects.map((r) => r.x + r.w));
  const midX = (minX + maxX) / 2;
  const minY = Math.min(...worldRects.map((r) => r.y));
  const maxY = Math.max(...worldRects.map((r) => r.y + r.h));
  const midY = (minY + maxY) / 2;

  const updates = new Map<string, Position>();
  for (const r of worldRects) {
    let targetWX = r.x;
    let targetWY = r.y;
    if (axis === "left") targetWX = minX;
    else if (axis === "center-h") targetWX = midX - r.w / 2;
    else if (axis === "right") targetWX = maxX - r.w;
    else if (axis === "top") targetWY = minY;
    else if (axis === "middle-v") targetWY = midY - r.h / 2;
    else if (axis === "bottom") targetWY = maxY - r.h;

    const parent = r.node.parentId ? nodesById.get(r.node.parentId) : undefined;
    updates.set(r.node.id, {
      x: Math.round(parent ? targetWX - parent.position.x : targetWX),
      y: Math.round(parent ? targetWY - parent.position.y : targetWY),
    });
  }

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) => {
        const nextPos = updates.get(n.id);
        return nextPos ? ({ ...n, position: nextPos } as BoardNode) : n;
      }),
    },
  };
}

/**
 * Evenly distributes 3+ unlocked nodes horizontally or vertically by edge gap.
 */
export function distributeNodes(
  doc: BoardDocument,
  nodeIds: readonly string[],
  direction: "horizontal" | "vertical",
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const targets = nodeIds
    .map((id) => nodesById.get(id))
    .filter((n): n is BoardNode => Boolean(n) && !isNodeLocked(n!, nodesById));
  if (targets.length < 3) {
    return { ok: true, changed: false, doc };
  }

  const items = targets.map((n) => {
    const wp = getWorldPosition(n, nodesById);
    return { node: n, x: wp.x, y: wp.y, w: n.size.width, h: n.size.height };
  });

  const updates = new Map<string, Position>();
  if (direction === "horizontal") {
    items.sort((a, b) => a.x - b.x);
    const start = items[0].x;
    const end = items[items.length - 1].x + items[items.length - 1].w;
    const sumW = items.reduce((s, r) => s + r.w, 0);
    const gap = (end - start - sumW) / (items.length - 1);
    let cursor = start;
    for (const r of items) {
      const parent = r.node.parentId ? nodesById.get(r.node.parentId) : undefined;
      updates.set(r.node.id, {
        x: Math.round(parent ? cursor - parent.position.x : cursor),
        y: r.node.position.y,
      });
      cursor += r.w + gap;
    }
  } else {
    items.sort((a, b) => a.y - b.y);
    const start = items[0].y;
    const end = items[items.length - 1].y + items[items.length - 1].h;
    const sumH = items.reduce((s, r) => s + r.h, 0);
    const gap = (end - start - sumH) / (items.length - 1);
    let cursor = start;
    for (const r of items) {
      const parent = r.node.parentId ? nodesById.get(r.node.parentId) : undefined;
      updates.set(r.node.id, {
        x: r.node.position.x,
        y: Math.round(parent ? cursor - parent.position.y : cursor),
      });
      cursor += r.h + gap;
    }
  }

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) => {
        const nextPos = updates.get(n.id);
        return nextPos ? ({ ...n, position: nextPos } as BoardNode) : n;
      }),
    },
  };
}

/**
 * Duplicates selected non-frame nodes (or frame + direct children) with +24/+24 offset.
 */
export function duplicateNodes(
  doc: BoardDocument,
  nodeIds: readonly string[],
  makeId: (prefix: string) => string,
): { ok: true; doc: BoardDocument; createdIds: string[] } | { ok: false; reason: string } {
  const nodesById = indexNodes(doc.nodes);
  const selected = nodeIds
    .map((id) => nodesById.get(id))
    .filter((n): n is BoardNode => Boolean(n));
  if (selected.length === 0) {
    return { ok: false, reason: "Select at least one item to duplicate." };
  }

  const nextNodes = [...doc.nodes];
  const createdIds: string[] = [];
  const existingFrames = doc.nodes.filter((n) => n.kind === "frame");
  let frameOrder = existingFrames.length;
  const idMap = new Map<string, string>();

  for (const node of selected) {
    if (node.kind === "frame") {
      const newFrameId = makeId("frame");
      idMap.set(node.id, newFrameId);
      const clone: FrameNode = {
        ...structuredClone(node),
        id: newFrameId,
        locked: false,
        position: { x: node.position.x + 40, y: node.position.y + 40 },
        data: {
          ...structuredClone(node.data),
          title: `${node.data.title} (Copy)`,
          order: frameOrder++,
        },
      };
      nextNodes.push(clone);
      createdIds.push(newFrameId);

      // Duplicate children of the duplicated frame.
      for (const child of doc.nodes.filter((n) => n.parentId === node.id)) {
        const newChildId = makeId("n");
        idMap.set(child.id, newChildId);
        nextNodes.push({
          ...structuredClone(child),
          id: newChildId,
          parentId: newFrameId,
          locked: false,
        } as BoardNode);
      }
    } else {
      if (isNodeLocked(node, nodesById)) continue;
      const newId = makeId("n");
      idMap.set(node.id, newId);
      nextNodes.push({
        ...structuredClone(node),
        id: newId,
        locked: false,
        position: { x: node.position.x + 24, y: node.position.y + 24 },
      } as BoardNode);
      createdIds.push(newId);
    }
  }

  const nextEdges = [...doc.edges];
  for (const e of doc.edges) {
    const ns = idMap.get(e.source);
    const nt = idMap.get(e.target);
    if (ns && nt) {
      nextEdges.push({ ...e, id: makeId("e"), source: ns, target: nt });
    }
  }

  if (createdIds.length === 0) {
    return { ok: false, reason: "Selected item is locked and cannot be duplicated." };
  }

  return {
    ok: true,
    createdIds,
    doc: {
      ...doc,
      nodes: sortFramesFirst(nextNodes),
      edges: nextEdges,
    },
  };
}

/**
 * Feature #3: Groups all direct Sticky Notes inside an unlocked Frame into
 * neat vertical columns by tone (amber, sky, emerald, rose, slate).
 */
export function clusterStickiesByColor(
  doc: BoardDocument,
  frameId: string,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const frame = nodesById.get(frameId);
  if (!frame || frame.kind !== "frame") {
    return { ok: false, reason: `Frame "${frameId}" not found.` };
  }
  if (isNodeLocked(frame, nodesById)) {
    return { ok: false, reason: `Frame "${frame.data.title}" is locked.` };
  }

  const stickies = doc.nodes.filter(
    (n) => n.parentId === frameId && n.kind === "sticky" && !isNodeLocked(n, nodesById),
  );
  if (stickies.length === 0) {
    return { ok: true, changed: false, doc };
  }

  const toneOrder: StickyTone[] = ["amber", "sky", "emerald", "rose", "slate"];
  const groups = new Map<StickyTone, BoardNode[]>();
  for (const s of stickies) {
    const tone = (s.data as { tone: StickyTone }).tone || "amber";
    if (!groups.has(tone)) groups.set(tone, []);
    groups.get(tone)!.push(s);
  }

  const presentTones = toneOrder.filter((t) => (groups.get(t)?.length ?? 0) > 0);
  const colGap = 28;
  const rowGap = 20;
  const padX = 32;
  const padY = FRAME_HEADER_HEIGHT + 32;
  const updates = new Map<string, Position>();

  let cursorX = padX;
  let maxBottom = frame.size.height;

  for (const tone of presentTones) {
    const list = groups.get(tone)!;
    const colWidth = Math.max(...list.map((s) => s.size.width));
    let cursorY = padY;
    for (const s of list) {
      updates.set(s.id, { x: cursorX, y: cursorY });
      cursorY += s.size.height + rowGap;
    }
    maxBottom = Math.max(maxBottom, cursorY - rowGap + 32);
    cursorX += colWidth + colGap;
  }

  const neededW = Math.max(frame.size.width, cursorX - colGap + padX);
  const nextNodes = doc.nodes.map((n) => {
    if (n.id === frameId) {
      return { ...n, size: { width: neededW, height: maxBottom } };
    }
    const pos = updates.get(n.id);
    return pos ? ({ ...n, position: pos } as BoardNode) : n;
  });

  return {
    ok: true,
    changed: true,
    doc: { ...doc, nodes: nextNodes },
  };
}

/**
 * Feature #3: Promotes a Sticky Note into the first column (or chosen column)
 * of a Mini Kanban node and removes the original sticky cleanly in one step.
 */
export function promoteStickyToKanban(
  doc: BoardDocument,
  stickyId: string,
  kanbanId: string,
  makeId: (prefix: string) => string,
  columnId?: string,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const sticky = nodesById.get(stickyId);
  const kanban = nodesById.get(kanbanId);
  if (!sticky || sticky.kind !== "sticky") {
    return { ok: false, reason: "Selected item is not a sticky note." };
  }
  if (!kanban || kanban.kind !== "kanban") {
    return { ok: false, reason: "Target Kanban board not found." };
  }
  if (isNodeLocked(sticky, nodesById) || isNodeLocked(kanban, nodesById)) {
    return { ok: false, reason: "Sticky note or target Kanban frame is locked." };
  }

  const text = sticky.data.text.trim() || "New card";
  const targetColId = columnId || kanban.data.columns[0]?.id;
  if (!targetColId) return { ok: false, reason: "Kanban has no columns." };

  const updatedKanban: KanbanNode = {
    ...kanban,
    data: {
      ...kanban.data,
      columns: kanban.data.columns.map((col) =>
        col.id === targetColId
          ? {
              ...col,
              items: [
                ...col.items,
                { id: makeId("kc"), title: text.slice(0, 280), tag: sticky.data.tone },
              ],
            }
          : col,
      ),
    },
  };

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes
        .filter((n) => n.id !== stickyId)
        .map((n) => (n.id === kanbanId ? updatedKanban : n)),
      edges: doc.edges.filter((e) => e.source !== stickyId && e.target !== stickyId),
    },
  };
}

const OPPOSITE_PORT: Record<PortId, PortId> = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right",
};

/**
 * Features #1 & #2: Spawns a connected node on any side of `sourceId`
 * (top/right/bottom/left) with wide label-safe spacing (120px gap).
 */
export function branchNodeOnSide(
  doc: BoardDocument,
  sourceId: string,
  side: PortId,
  newNodeTemplate: (id: string, pos: Position) => BoardNode,
  makeId: (prefix: string) => string,
  gap = 120,
): { ok: true; doc: BoardDocument; createdNodeId: string } | { ok: false; reason: string } {
  const nodesById = indexNodes(doc.nodes);
  const source = nodesById.get(sourceId);
  if (!source || source.kind === "frame") {
    return { ok: false, reason: "Select a non-frame node to branch." };
  }
  if (source.parentId && nodesById.get(source.parentId)?.locked) {
    return { ok: false, reason: "Parent frame is locked." };
  }

  const newId = makeId("n");
  const draft = newNodeTemplate(newId, { x: 0, y: 0 });
  const { width: w, height: h } = draft.size;

  let x = source.position.x;
  let y = source.position.y;
  if (side === "right") {
    x = source.position.x + source.size.width + gap;
    y = source.position.y + (source.size.height - h) / 2;
  } else if (side === "left") {
    x = source.position.x - w - gap;
    y = source.position.y + (source.size.height - h) / 2;
  } else if (side === "bottom") {
    x = source.position.x + (source.size.width - w) / 2;
    y = source.position.y + source.size.height + Math.round(gap * 0.65);
  } else {
    x = source.position.x + (source.size.width - w) / 2;
    y = source.position.y - h - Math.round(gap * 0.65);
  }

  const nodeToAdd: BoardNode = {
    ...draft,
    parentId: source.parentId,
    position: { x: Math.round(x), y: Math.round(y) },
  } as BoardNode;

  const r1 = addNode(doc, nodeToAdd);
  if (!r1.ok) return r1;

  const r2 = addEdge(r1.doc, {
    id: makeId("e"),
    source: sourceId,
    sourcePort: side,
    target: newId,
    targetPort: OPPOSITE_PORT[side],
    style: "orthogonal",
    arrowEnd: "arrow",
  });
  if (!r2.ok) return r2;

  return { ok: true, doc: r2.doc, createdNodeId: newId };
}

/**
 * Feature #2 (`Enter` sibling hotkey): Spawns a sibling below `nodeId`.
 * If `nodeId` has an incoming edge, connects the same parent to the new sibling.
 */
export function spawnSiblingNode(
  doc: BoardDocument,
  nodeId: string,
  newNodeTemplate: (id: string, pos: Position) => BoardNode,
  makeId: (prefix: string) => string,
): { ok: true; doc: BoardDocument; createdNodeId: string } | { ok: false; reason: string } {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node || node.kind === "frame") {
    return { ok: false, reason: "Select a non-frame node to add a sibling." };
  }
  if (node.parentId && nodesById.get(node.parentId)?.locked) {
    return { ok: false, reason: "Parent frame is locked." };
  }

  const newId = makeId("n");
  const draft = newNodeTemplate(newId, {
    x: node.position.x,
    y: Math.round(node.position.y + node.size.height + 36),
  });
  const nodeToAdd: BoardNode = { ...draft, parentId: node.parentId } as BoardNode;

  const r1 = addNode(doc, nodeToAdd);
  if (!r1.ok) return r1;

  const incoming = doc.edges.find((e) => e.target === nodeId);
  let nextDoc = r1.doc;
  if (incoming) {
    const r2 = addEdge(nextDoc, {
      id: makeId("e"),
      source: incoming.source,
      sourcePort: incoming.sourcePort,
      target: newId,
      targetPort: incoming.targetPort,
      style: incoming.style,
      arrowEnd: incoming.arrowEnd,
    });
    if (r2.ok) nextDoc = r2.doc;
  }

  return { ok: true, doc: nextDoc, createdNodeId: newId };
}

/**
 * Right-click productivity command: reverses connector direction while keeping
 * its label, routing style, arrowhead, dashed flag, and port pairing intact.
 */
export function reverseEdge(doc: BoardDocument, edgeId: string): CommandResult {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, reason: `Edge "${edgeId}" not found.` };
  const nodesById = indexNodes(doc.nodes);
  const src = nodesById.get(edge.source);
  const dst = nodesById.get(edge.target);
  if (
    (src && isNodeLocked(src, nodesById)) ||
    (dst && isNodeLocked(dst, nodesById))
  ) {
    return { ok: false, reason: "Cannot reverse connector attached to a locked node or frame." };
  }
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      edges: doc.edges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              source: e.target,
              sourcePort: e.targetPort,
              target: e.source,
              targetPort: e.sourcePort,
              arrowStart: e.arrowEnd,
              arrowEnd: e.arrowStart ?? "none",
            }
          : e,
      ),
    },
  };
}

/**
 * Miro-style mid-edge `+` insert: splits `source -> target` into
 * `source -> newNode -> target` while preserving the original edge's arrow styling.
 */
export function insertNodeOnEdge(
  doc: BoardDocument,
  edgeId: string,
  makeNode: (id: string, pos: Position, parentId: string | undefined) => BoardNode,
  makeId: (prefix: string) => string,
): { ok: true; doc: BoardDocument; createdNodeId: string } | { ok: false; reason: string } {
  const edge = doc.edges.find((e) => e.id === edgeId);
  if (!edge) return { ok: false, reason: `Edge "${edgeId}" not found.` };
  const nodesById = indexNodes(doc.nodes);
  const src = nodesById.get(edge.source);
  const dst = nodesById.get(edge.target);
  if (!src || !dst) return { ok: false, reason: "Connector endpoints not found." };
  if (isNodeLocked(src, nodesById) || isNodeLocked(dst, nodesById)) {
    return { ok: false, reason: "Cannot split a connector attached to a locked node or frame." };
  }

  const sharedParent =
    src.parentId && src.parentId === dst.parentId ? src.parentId : undefined;
  if (sharedParent && nodesById.get(sharedParent)?.locked) {
    return { ok: false, reason: "Parent frame is locked." };
  }

  const sc = getWorldPosition(src, nodesById);
  const dc = getWorldPosition(dst, nodesById);
  const midWorldX = (sc.x + src.size.width / 2 + dc.x + dst.size.width / 2) / 2;
  const midWorldY = (sc.y + src.size.height / 2 + dc.y + dst.size.height / 2) / 2;

  const newId = makeId("n");
  const probe = makeNode(newId, { x: 0, y: 0 }, sharedParent);
  const parentPos = sharedParent ? nodesById.get(sharedParent)!.position : { x: 0, y: 0 };
  const placed: BoardNode = {
    ...probe,
    parentId: sharedParent,
    position: {
      x: Math.round(midWorldX - parentPos.x - probe.size.width / 2),
      y: Math.max(
        sharedParent ? FRAME_HEADER_HEIGHT + 16 : -Infinity,
        Math.round(midWorldY - parentPos.y - probe.size.height / 2),
      ),
    },
  } as BoardNode;

  const r1 = addNode(doc, placed);
  if (!r1.ok) return r1;

  const { id: _oldId, source: _s, target: _t, sourcePort: _sp, targetPort: _tp, label: _lbl, ...styleCopy } = edge;
  const horizontal = Math.abs(dc.x - sc.x) >= Math.abs(dc.y - sc.y);
  const inPort: PortId = horizontal ? (dc.x >= sc.x ? "left" : "right") : dc.y >= sc.y ? "top" : "bottom";
  const outPort: PortId = horizontal ? (dc.x >= sc.x ? "right" : "left") : dc.y >= sc.y ? "bottom" : "top";

  const nextEdges: ConnectorEdge[] = [
    ...r1.doc.edges.filter((e) => e.id !== edgeId),
    {
      ...styleCopy,
      id: makeId("e"),
      source: edge.source,
      sourcePort: edge.sourcePort,
      target: newId,
      targetPort: inPort,
      ...(edge.label ? { label: edge.label } : {}),
    },
    {
      ...styleCopy,
      id: makeId("e"),
      source: newId,
      sourcePort: outPort,
      target: edge.target,
      targetPort: edge.targetPort,
    },
  ];

  return {
    ok: true,
    createdNodeId: newId,
    doc: { ...r1.doc, edges: nextEdges },
  };
}

export type ZOrderAction = "front" | "forward" | "backward" | "back";

/**
 * Adjusts `zIndex` for non-frame nodes while keeping every node >= 1 (above Frames at 0).
 */
export function changeNodeZOrder(
  doc: BoardDocument,
  nodeId: string,
  action: ZOrderAction,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const target = nodesById.get(nodeId);
  if (!target || target.kind === "frame") {
    return { ok: false, reason: "Select a non-frame node to reorder layers." };
  }
  if (isNodeLocked(target, nodesById)) {
    return { ok: false, reason: "Node or parent frame is locked." };
  }

  const nonFrames = doc.nodes.filter((n) => n.kind !== "frame");
  const zVals = nonFrames.map((n) => n.zIndex ?? 10);
  const currentZ = target.zIndex ?? 10;
  const maxZ = Math.max(...zVals, 10);
  const minZ = Math.min(...zVals, 10);

  let nextZ = currentZ;
  if (action === "front") nextZ = maxZ + 1;
  else if (action === "forward") nextZ = currentZ + 1;
  else if (action === "backward") nextZ = Math.max(1, currentZ - 1);
  else if (action === "back") nextZ = Math.max(1, minZ - 1);

  if (nextZ === currentZ) {
    return { ok: true, changed: false, doc };
  }

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === nodeId ? ({ ...n, zIndex: nextZ } as BoardNode) : n,
      ),
    },
  };
}

/**
 * Wraps 1+ unlocked non-frame nodes into a new titled Frame padded around
 * their world bounding box, preserving all connectors cleanly (locked Q4).
 */
export function wrapSelectionInFrame(
  doc: BoardDocument,
  nodeIds: readonly string[],
  makeId: (prefix: string) => string,
  title?: string,
): { ok: true; doc: BoardDocument; frameId: string } | { ok: false; reason: string } {
  const nodesById = indexNodes(doc.nodes);
  const targets = nodeIds
    .map((id) => nodesById.get(id))
    .filter((n): n is BoardNode => Boolean(n));
  if (targets.length === 0) {
    return { ok: false, reason: "Select at least one node to wrap in a frame." };
  }
  if (targets.some((n) => n.kind === "frame")) {
    return { ok: false, reason: "Frames cannot be nested inside another frame (Q4)." };
  }
  if (targets.some((n) => isNodeLocked(n, nodesById))) {
    return { ok: false, reason: "Unlock selected items and parent frame before wrapping." };
  }

  const pad = 36;
  const worldRects = targets.map((n) => {
    const wp = getWorldPosition(n, nodesById);
    return { node: n, x: wp.x, y: wp.y, w: n.size.width, h: n.size.height };
  });
  const minX = Math.min(...worldRects.map((r) => r.x));
  const minY = Math.min(...worldRects.map((r) => r.y));
  const maxX = Math.max(...worldRects.map((r) => r.x + r.w));
  const maxY = Math.max(...worldRects.map((r) => r.y + r.h));

  const framePos: Position = {
    x: Math.round(minX - pad),
    y: Math.round(minY - FRAME_HEADER_HEIGHT - pad),
  };
  const frameSize: Size = {
    width: Math.max(320, Math.round(maxX - minX + pad * 2)),
    height: Math.max(220, Math.round(maxY - minY + FRAME_HEADER_HEIGHT + pad * 2)),
  };

  const frameCount = doc.nodes.filter((n) => n.kind === "frame").length;
  const frameId = makeId("frame");
  const newFrame: FrameNode = {
    id: frameId,
    kind: "frame",
    position: framePos,
    size: frameSize,
    data: {
      title: title?.trim() || `Frame ${frameCount + 1}`,
      fill: "#FFFFFF",
      borderColor: "#CBD5E1",
      clipContent: true,
      order: frameCount,
    },
  };

  const selectedIds = new Set(targets.map((t) => t.id));
  const worldById = new Map(worldRects.map((r) => [r.node.id, { x: r.x, y: r.y }]));
  const nextNodes = doc.nodes.map((n) => {
    if (!selectedIds.has(n.id)) return n;
    const wp = worldById.get(n.id)!;
    return {
      ...n,
      parentId: frameId,
      position: { x: Math.round(wp.x - framePos.x), y: Math.round(wp.y - framePos.y) },
    } as BoardNode;
  });

  return {
    ok: true,
    frameId,
    doc: {
      ...doc,
      nodes: sortFramesFirst([...nextNodes, newFrame]),
    },
  };
}

/**
 * Converts a Sticky Note into a structured Card while preserving ID, frame, position, and edges.
 */
export function convertStickyToCard(doc: BoardDocument, stickyId: string): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(stickyId);
  if (!node || node.kind !== "sticky") {
    return { ok: false, reason: "Selected item is not a sticky note." };
  }
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Sticky note or parent frame is locked." };
  }
  const raw = node.data.text.trim();
  const [firstLine, ...rest] = raw.split(/\r?\n/);
  const title = (firstLine || "Structured Card").slice(0, 120);
  const body = rest.join("\n").trim();
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === stickyId
          ? ({
              ...n,
              kind: "card",
              size: {
                width: Math.max(n.size.width, 236),
                height: Math.max(n.size.height, 148),
              },
              data: {
                title,
                body,
                status: "todo" as CardStatus,
                tag: "from-sticky",
              },
            } as BoardNode)
          : n,
      ),
    },
  };
}

/**
 * Converts a structured Card back to a Sticky Note while preserving ID, frame, position, and edges.
 */
export function convertCardToSticky(
  doc: BoardDocument,
  cardId: string,
  tone: StickyTone = "amber",
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(cardId);
  if (!node || node.kind !== "card") {
    return { ok: false, reason: "Selected item is not a card." };
  }
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Card or parent frame is locked." };
  }
  const combined = [node.data.title.trim(), node.data.body.trim()]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === cardId
          ? ({
              ...n,
              kind: "sticky",
              size: {
                width: Math.max(160, Math.min(n.size.width, 240)),
                height: Math.max(116, Math.min(n.size.height, 180)),
              },
              data: { text: combined, tone },
            } as BoardNode)
          : n,
      ),
    },
  };
}

/**
 * Switches a UML node's shape kind (`service` <-> `decision` <-> `database` <-> `actor`)
 * while preserving title, subtitle, icon, accentColor, position, frame, and connectors.
 */
export function convertUmlKind(
  doc: BoardDocument,
  nodeId: string,
  nextKind: UmlNode["kind"],
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(nodeId);
  if (!node || !node.kind.startsWith("uml.")) {
    return { ok: false, reason: "Selected item is not a UML shape." };
  }
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Shape or parent frame is locked." };
  }
  if (node.kind === nextKind) {
    return { ok: true, changed: false, doc };
  }
  const nextSize: Size =
    nextKind === "uml.decision"
      ? { width: Math.max(170, node.size.width), height: Math.max(112, node.size.height) }
      : { width: Math.max(160, node.size.width), height: Math.max(84, node.size.height) };
  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === nodeId ? ({ ...n, kind: nextKind, size: nextSize } as BoardNode) : n,
      ),
    },
  };
}

/**
 * Extracts a Kanban card out of its column onto the canvas as a Sticky Note
 * right beside the Kanban board (atomic move).
 */
export function extractKanbanCardToSticky(
  doc: BoardDocument,
  kanbanId: string,
  colId: string,
  itemId: string,
  makeId: (prefix: string) => string,
): { ok: true; doc: BoardDocument; createdStickyId: string } | { ok: false; reason: string } {
  const nodesById = indexNodes(doc.nodes);
  const kanban = nodesById.get(kanbanId);
  if (!kanban || kanban.kind !== "kanban") {
    return { ok: false, reason: "Kanban board not found." };
  }
  if (isNodeLocked(kanban, nodesById)) {
    return { ok: false, reason: "Kanban board or parent frame is locked." };
  }
  const col = kanban.data.columns.find((c) => c.id === colId);
  const item = col?.items.find((i) => i.id === itemId);
  if (!col || !item) {
    return { ok: false, reason: "Kanban card not found." };
  }

  const validTones: StickyTone[] = ["amber", "sky", "emerald", "rose", "slate"];
  const tone: StickyTone =
    item.tag && validTones.includes(item.tag as StickyTone)
      ? (item.tag as StickyTone)
      : "amber";

  const stickyId = makeId("n");
  const newSticky: BoardNode = {
    id: stickyId,
    kind: "sticky",
    parentId: kanban.parentId,
    position: {
      x: Math.round(kanban.position.x + kanban.size.width + 36),
      y: Math.round(kanban.position.y + 40),
    },
    size: { width: 184, height: 132 },
    data: { text: item.title, tone },
  };

  const nextKanban: KanbanNode = {
    ...kanban,
    data: {
      ...kanban.data,
      columns: kanban.data.columns.map((c) =>
        c.id === colId ? { ...c, items: c.items.filter((i) => i.id !== itemId) } : c,
      ),
    },
  };

  return {
    ok: true,
    createdStickyId: stickyId,
    doc: {
      ...doc,
      nodes: [...doc.nodes.map((n) => (n.id === kanbanId ? nextKanban : n)), newSticky],
    },
  };
}

export type TableMutation =
  | { type: "insertRowAbove"; rowIdx: number }
  | { type: "insertRowBelow"; rowIdx: number }
  | { type: "duplicateRow"; rowIdx: number }
  | { type: "deleteRow"; rowIdx: number }
  | { type: "insertColLeft"; colIdx: number }
  | { type: "insertColRight"; colIdx: number }
  | { type: "deleteCol"; colIdx: number }
  | { type: "clearCell"; rowIdx: number; colIdx: number };

/**
 * Pure row/column/cell mutations for Editable Table respecting schema bounds.
 */
export function tableMutate(
  doc: BoardDocument,
  tableId: string,
  action: TableMutation,
): CommandResult {
  const nodesById = indexNodes(doc.nodes);
  const node = nodesById.get(tableId);
  if (!node || node.kind !== "table") {
    return { ok: false, reason: "Table not found." };
  }
  if (isNodeLocked(node, nodesById)) {
    return { ok: false, reason: "Table or parent frame is locked." };
  }

  let headers = [...node.data.headers];
  let rows = node.data.rows.map((r) => [...r]);

  switch (action.type) {
    case "insertRowAbove": {
      if (rows.length >= MAX_TABLE_ROWS) return { ok: false, reason: `Max ${MAX_TABLE_ROWS} rows reached.` };
      const idx = Math.max(0, Math.min(rows.length, action.rowIdx));
      rows.splice(idx, 0, headers.map(() => ""));
      break;
    }
    case "insertRowBelow": {
      if (rows.length >= MAX_TABLE_ROWS) return { ok: false, reason: `Max ${MAX_TABLE_ROWS} rows reached.` };
      const idx = Math.max(0, Math.min(rows.length, action.rowIdx + 1));
      rows.splice(idx, 0, headers.map(() => ""));
      break;
    }
    case "duplicateRow": {
      if (rows.length >= MAX_TABLE_ROWS) return { ok: false, reason: `Max ${MAX_TABLE_ROWS} rows reached.` };
      const src = rows[action.rowIdx];
      if (!src) return { ok: false, reason: "Row not found." };
      rows.splice(action.rowIdx + 1, 0, [...src]);
      break;
    }
    case "deleteRow": {
      if (rows.length <= 1) return { ok: false, reason: "Table must keep at least 1 row." };
      rows = rows.filter((_, i) => i !== action.rowIdx);
      break;
    }
    case "insertColLeft": {
      if (headers.length >= MAX_TABLE_COLS) return { ok: false, reason: `Max ${MAX_TABLE_COLS} columns reached.` };
      const idx = Math.max(0, Math.min(headers.length, action.colIdx));
      headers.splice(idx, 0, `Col ${headers.length + 1}`);
      rows = rows.map((r) => {
        const copy = [...r];
        copy.splice(idx, 0, "");
        return copy;
      });
      break;
    }
    case "insertColRight": {
      if (headers.length >= MAX_TABLE_COLS) return { ok: false, reason: `Max ${MAX_TABLE_COLS} columns reached.` };
      const idx = Math.max(0, Math.min(headers.length, action.colIdx + 1));
      headers.splice(idx, 0, `Col ${headers.length + 1}`);
      rows = rows.map((r) => {
        const copy = [...r];
        copy.splice(idx, 0, "");
        return copy;
      });
      break;
    }
    case "deleteCol": {
      if (headers.length <= 1) return { ok: false, reason: "Table must keep at least 1 column." };
      headers = headers.filter((_, i) => i !== action.colIdx);
      rows = rows.map((r) => r.filter((_, i) => i !== action.colIdx));
      break;
    }
    case "clearCell": {
      if (action.rowIdx === -1) {
        if (headers[action.colIdx] === undefined) return { ok: false, reason: "Column not found." };
        headers[action.colIdx] = "";
      } else {
        if (!rows[action.rowIdx]) return { ok: false, reason: "Row not found." };
        rows[action.rowIdx][action.colIdx] = "";
      }
      break;
    }
  }

  return {
    ok: true,
    changed: true,
    doc: {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === tableId
          ? ({ ...n, data: { ...n.data, headers, rows } } as BoardNode)
          : n,
      ),
    },
  };
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function serializeTableCsv(table: TableNode): string {
  return [
    table.data.headers.map(escapeCsvCell).join(","),
    ...table.data.rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\n");
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function serializeTableMarkdown(table: TableNode): string {
  const head = `| ${table.data.headers.map(escapeMdCell).join(" | ")} |`;
  const sep = `| ${table.data.headers.map(() => "---").join(" | ")} |`;
  const body = table.data.rows.map(
    (r) => `| ${r.map(escapeMdCell).join(" | ")} |`,
  );
  return [`### ${table.data.title}`, head, sep, ...body].join("\n");
}

export function serializeChecklistMarkdown(checklist: ChecklistNode): string {
  const lines = checklist.data.items.map(
    (it) => `- [${it.done ? "x" : " "}] ${it.text}`,
  );
  return [`### ${checklist.data.title}`, ...lines].join("\n");
}

export function serializeKanbanMarkdown(kanban: KanbanNode): string {
  const sections = kanban.data.columns.map((col) => {
    const items = col.items.map((it) => `- ${it.title}${it.tag ? ` \`#${it.tag}\`` : ""}`);
    return [`#### ${col.title} (${col.items.length})`, ...(items.length ? items : ["- *(empty)*"])].join("\n");
  });
  return [`### ${kanban.data.title}`, ...sections].join("\n\n");
}

function shortC4Id(prefix: string): string {
  return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

/**
 * Pure atomic C4 drill-down scaffold (Choice 2A):
 * Creates a consecutive non-overlapping Detail Frame populated with a 100%-depth
 * starter skeleton (actor -> labeled request -> core service + ADR callout) and
 * links `sourceNode.data.targetFrameId` to it.
 */
export function createDetailFrameForNode(
  doc: BoardDocument,
  sourceNodeId: string,
  ids?: {
    frameId?: string;
    actorId?: string;
    serviceId?: string;
    calloutId?: string;
    edgeId?: string;
  },
): CommandResult & { createdFrameId?: string } {
  const nodesById = indexNodes(doc.nodes);
  const src = nodesById.get(sourceNodeId);
  if (!src) return { ok: false, reason: `Node "${sourceNodeId}" not found.` };
  if (!src.kind.startsWith("uml.") && src.kind !== "card") {
    return {
      ok: false,
      reason: `C4 detail frames can only be created from uml.* or card nodes (got "${src.kind}").`,
    };
  }
  if (isNodeLocked(src, nodesById)) {
    return { ok: false, reason: "Cannot link a locked node or child of a locked frame." };
  }

  const frames = doc.nodes.filter((n): n is FrameNode => n.kind === "frame");
  const parentFrame = src.parentId
    ? (nodesById.get(src.parentId) as FrameNode | undefined)
    : undefined;
  const maxRight = frames.reduce(
    (m, f) => Math.max(m, f.position.x + f.size.width),
    0,
  );
  const nextOrder =
    frames.length === 0 ? 0 : Math.max(...frames.map((f) => f.data.order)) + 1;
  const usesNumberedTitles = frames.some((f) =>
    /^(?:Frame\s+)?\d{2}\s/.test(f.data.title.trim()),
  );
  const rawTitle = ((src.data as { title?: string }).title ?? "Component").trim();
  const safeTitle = rawTitle.slice(0, 140) || "Component";
  const frameTitle = usesNumberedTitles
    ? `${String(nextOrder).padStart(2, "0")} · ${safeTitle} Internals`
    : `${safeTitle} — Internals`;
  const frameDesc = `C4 detail view for ${safeTitle}${
    parentFrame ? ` (expanded from ${parentFrame.data.title})` : ""
  }. Scope: internal components, contracts, and failure modes.`;

  const frameId = ids?.frameId ?? shortC4Id("frame");
  const actorId = ids?.actorId ?? shortC4Id("n");
  const serviceId = ids?.serviceId ?? shortC4Id("n");
  const calloutId = ids?.calloutId ?? shortC4Id("n");
  const edgeId = ids?.edgeId ?? shortC4Id("e");

  const newFrame: FrameNode = {
    id: frameId,
    kind: "frame",
    position: {
      x: frames.length === 0 ? 40 : Math.round(maxRight + 80),
      y: parentFrame?.position.y ?? 40,
    },
    size: { width: 880, height: 380 },
    data: {
      title: frameTitle,
      description: frameDesc,
      fill: "#FFFFFF",
      borderColor: "#CBD5E1",
      clipContent: true,
      order: nextOrder,
    },
  };

  const actorNode: UmlNode = {
    id: actorId,
    parentId: frameId,
    kind: "uml.actor",
    position: { x: 40, y: 80 },
    size: { width: 190, height: 88 },
    data: {
      title: "Caller / Upstream",
      subtitle: "Entry boundary",
      accentColor: "#475569",
    },
  };

  const serviceNode: UmlNode = {
    id: serviceId,
    parentId: frameId,
    kind: "uml.service",
    position: { x: 390, y: 76 },
    size: { width: 240, height: 96 },
    data: {
      title: `${safeTitle} Core`,
      subtitle: "Primary handler",
      accentColor: "#2563EB",
      body: [
        `Contract: Internal handler for ${safeTitle}.`,
        "Auth & Validation: Enforce caller scope and request schema.",
        "Failure Mode: Fail closed with typed error envelope.",
      ].join("\n"),
    },
  };

  const adrCallout: CalloutNode = {
    id: calloutId,
    parentId: frameId,
    kind: "callout",
    position: { x: 40, y: 214 },
    size: { width: 800, height: 112 },
    data: {
      title: `ADR · ${safeTitle} Boundary & Failure Modes`,
      tone: "note",
      body: `Document invariants, timeouts, retries, and source paths for ${safeTitle} internals here.`,
    },
  };

  const edge: ConnectorEdge = {
    id: edgeId,
    source: actorId,
    sourcePort: "right",
    target: serviceId,
    targetPort: "left",
    style: "orthogonal",
    arrowEnd: "arrow",
    color: "#2563EB",
    label: "Request · Contract",
  };

  const nextNodes = sortFramesFirst([
    ...doc.nodes.map((n) =>
      n.id === sourceNodeId
        ? ({
            ...n,
            data: { ...(n.data as Record<string, unknown>), targetFrameId: frameId },
          } as BoardNode)
        : n,
    ),
    newFrame,
    actorNode,
    serviceNode,
    adrCallout,
  ]);

  return {
    ok: true,
    changed: true,
    createdFrameId: frameId,
    doc: {
      ...doc,
      nodes: nextNodes,
      edges: [...doc.edges, edge],
    },
  };
}
