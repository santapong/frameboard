import { isNodeLocked } from "./commands.js";
import { indexNodes } from "./coordinates.js";
import {
  FRAME_HEADER_HEIGHT,
  type BoardDocument,
  type BoardNode,
  type ConnectorEdge,
  type FrameNode,
} from "./schema.js";

export type LayoutMode = "grid" | "flow-lr";

export type LayoutResult =
  | { ok: true; doc: BoardDocument; changed: boolean }
  | { ok: false; reason: string };

const PAD_X = 36;
const PAD_TOP = FRAME_HEADER_HEIGHT + 32; // Clears 40px frame header cleanly.
const PAD_BOTTOM = 36;
const GRID_GAP_X = 28;
const GRID_GAP_Y = 28;
const FLOW_COL_GAP = 128; // Wide enough (>= 120px) so edge label pills never pinch adjacent nodes.
const FLOW_ROW_GAP = 48;

function layoutGrid(
  frame: FrameNode,
  children: BoardNode[],
): { positions: Map<string, { x: number; y: number }>; size: { width: number; height: number } } {
  const sorted = [...children].sort((a, b) => {
    const rowA = Math.round(a.position.y / 60);
    const rowB = Math.round(b.position.y / 60);
    if (rowA !== rowB) return rowA - rowB;
    return a.position.x - b.position.x;
  });

  const cols = Math.max(1, Math.min(sorted.length, Math.ceil(Math.sqrt(sorted.length))));
  const rows = Math.ceil(sorted.length / cols);

  const colWidths = new Array<number>(cols).fill(0);
  const rowHeights = new Array<number>(rows).fill(0);

  sorted.forEach((node, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    colWidths[c] = Math.max(colWidths[c], node.size.width);
    rowHeights[r] = Math.max(rowHeights[r], node.size.height);
  });

  const colX: number[] = [];
  let cursorX = PAD_X;
  for (let c = 0; c < cols; c += 1) {
    colX.push(cursorX);
    cursorX += colWidths[c] + GRID_GAP_X;
  }

  const rowY: number[] = [];
  let cursorY = PAD_TOP;
  for (let r = 0; r < rows; r += 1) {
    rowY.push(cursorY);
    cursorY += rowHeights[r] + GRID_GAP_Y;
  }

  const positions = new Map<string, { x: number; y: number }>();
  sorted.forEach((node, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    positions.set(node.id, {
      x: Math.round(colX[c]),
      y: Math.round(rowY[r]),
    });
  });

  const neededW = cursorX - GRID_GAP_X + PAD_X;
  const neededH = cursorY - GRID_GAP_Y + PAD_BOTTOM;
  return {
    positions,
    size: {
      width: Math.max(frame.size.width, Math.round(neededW)),
      height: Math.max(frame.size.height, Math.round(neededH)),
    },
  };
}

function assignLayers(
  children: BoardNode[],
  internalEdges: ConnectorEdge[],
): Map<string, number> {
  const childIds = new Set(children.map((c) => c.id));
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const c of children) {
    inDegree.set(c.id, 0);
    outgoing.set(c.id, []);
  }
  for (const e of internalEdges) {
    if (!childIds.has(e.source) || !childIds.has(e.target) || e.source === e.target) {
      continue;
    }
    outgoing.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  const layer = new Map<string, number>();
  const queue: string[] = [];
  // Deterministic seed order matching existing visual layout.
  const ordered = [...children].sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y);
  for (const c of ordered) {
    if ((inDegree.get(c.id) ?? 0) === 0) {
      layer.set(c.id, 0);
      queue.push(c.id);
    }
  }

  const visited = new Set<string>();
  while (queue.length > 0) {
    const u = queue.shift()!;
    visited.add(u);
    const uLayer = layer.get(u) ?? 0;
    for (const v of outgoing.get(u) ?? []) {
      const nextLayer = uLayer + 1;
      if (nextLayer > (layer.get(v) ?? 0)) {
        layer.set(v, nextLayer);
      }
      const rem = (inDegree.get(v) ?? 1) - 1;
      inDegree.set(v, rem);
      if (rem === 0 && !visited.has(v)) {
        queue.push(v);
      }
    }
  }

  // Handle cycles cleanly without dropping any node.
  let maxLayer = 0;
  for (const l of layer.values()) maxLayer = Math.max(maxLayer, l);
  for (const c of ordered) {
    if (!layer.has(c.id)) {
      layer.set(c.id, visited.size > 0 ? maxLayer : 0);
    }
  }

  return layer;
}

function layoutFlowLR(
  frame: FrameNode,
  children: BoardNode[],
  internalEdges: ConnectorEdge[],
): {
  positions: Map<string, { x: number; y: number }>;
  size: { width: number; height: number };
  layers: Map<string, number>;
} {
  const layers = assignLayers(children, internalEdges);
  const buckets = new Map<number, BoardNode[]>();
  for (const c of children) {
    const l = layers.get(c.id) ?? 0;
    if (!buckets.has(l)) buckets.set(l, []);
    buckets.get(l)!.push(c);
  }

  const layerKeys = [...buckets.keys()].sort((a, b) => a - b);
  const colWidths: number[] = [];
  const colHeights: number[] = [];

  for (const k of layerKeys) {
    const list = buckets.get(k)!.sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
    buckets.set(k, list);
    colWidths.push(Math.max(...list.map((n) => n.size.width)));
    const totalH =
      list.reduce((sum, n) => sum + n.size.height, 0) +
      Math.max(0, list.length - 1) * FLOW_ROW_GAP;
    colHeights.push(totalH);
  }

  const maxColH = Math.max(...colHeights, 0);
  const positions = new Map<string, { x: number; y: number }>();

  let cursorX = PAD_X;
  layerKeys.forEach((k, idx) => {
    const list = buckets.get(k)!;
    const colW = colWidths[idx];
    const colH = colHeights[idx];
    let cursorY = PAD_TOP + Math.round((maxColH - colH) / 2);

    for (const node of list) {
      positions.set(node.id, {
        x: Math.round(cursorX + (colW - node.size.width) / 2),
        y: Math.round(cursorY),
      });
      cursorY += node.size.height + FLOW_ROW_GAP;
    }

    cursorX += colW + FLOW_COL_GAP;
  });

  const neededW = cursorX - FLOW_COL_GAP + PAD_X;
  const neededH = PAD_TOP + maxColH + PAD_BOTTOM;

  return {
    positions,
    layers,
    size: {
      width: Math.max(frame.size.width, Math.round(neededW)),
      height: Math.max(frame.size.height, Math.round(neededH)),
    },
  };
}

/**
 * Deterministically rearranges direct children of an unlocked frame.
 * Zero external layout dependencies (locked Q6, 2026-12-23).
 */
export function tidyFrame(
  doc: BoardDocument,
  frameId: string,
  mode: LayoutMode,
): LayoutResult {
  const nodesById = indexNodes(doc.nodes);
  const target = nodesById.get(frameId);
  if (!target || target.kind !== "frame") {
    return { ok: false, reason: `Frame "${frameId}" not found.` };
  }
  if (isNodeLocked(target, nodesById)) {
    return { ok: false, reason: `Frame "${target.data.title}" is locked.` };
  }

  const children = doc.nodes.filter((n) => n.parentId === frameId);
  const unlockedChildren = children.filter((c) => !c.locked);
  const lockedChildren = children.filter((c) => Boolean(c.locked));
  if (unlockedChildren.length <= 1) {
    return { ok: true, changed: false, doc };
  }

  const unlockedChildIds = new Set(unlockedChildren.map((c) => c.id));
  const internalEdges = doc.edges.filter(
    (e) => unlockedChildIds.has(e.source) && unlockedChildIds.has(e.target),
  );

  let nextPositions: Map<string, { x: number; y: number }>;
  let nextFrameSize: { width: number; height: number };
  let nextEdges = doc.edges;

  if (mode === "grid") {
    const out = layoutGrid(target, unlockedChildren);
    nextPositions = out.positions;
    nextFrameSize = out.size;
  } else {
    const out = layoutFlowLR(target, unlockedChildren, internalEdges);
    nextPositions = out.positions;
    nextFrameSize = out.size;
    // Align port directions cleanly along L->R layers for unlocked nodes only.
    nextEdges = doc.edges.map((e) => {
      if (!unlockedChildIds.has(e.source) || !unlockedChildIds.has(e.target) || e.source === e.target) {
        return e;
      }
      const sl = out.layers.get(e.source) ?? 0;
      const tl = out.layers.get(e.target) ?? 0;
      if (tl > sl) {
        return { ...e, sourcePort: "right", targetPort: "left" };
      }
      if (tl === sl) {
        const sy = out.positions.get(e.source)?.y ?? 0;
        const ty = out.positions.get(e.target)?.y ?? 0;
        return sy <= ty
          ? { ...e, sourcePort: "bottom", targetPort: "top" }
          : { ...e, sourcePort: "top", targetPort: "bottom" };
      }
      return e;
    });
  }

  for (const c of lockedChildren) {
    nextFrameSize = {
      width: Math.max(nextFrameSize.width, Math.round(c.position.x + c.size.width + PAD_X)),
      height: Math.max(nextFrameSize.height, Math.round(c.position.y + c.size.height + PAD_BOTTOM)),
    };
  }

  const nextNodes = doc.nodes.map((n) => {
    if (n.id === frameId) {
      return { ...n, size: nextFrameSize };
    }
    const pos = nextPositions.get(n.id);
    if (pos) {
      return { ...n, position: pos };
    }
    return n;
  });

  const changed =
    JSON.stringify(nextNodes) !== JSON.stringify(doc.nodes) ||
    JSON.stringify(nextEdges) !== JSON.stringify(doc.edges);

  return {
    ok: true,
    changed,
    doc: {
      ...doc,
      nodes: nextNodes,
      edges: nextEdges,
    },
  };
}
