import type { BoardNode, FrameNode, Position } from "./schema.js";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function indexNodes(nodes: readonly BoardNode[]): Map<string, BoardNode> {
  const map = new Map<string, BoardNode>();
  for (const node of nodes) {
    map.set(node.id, node);
  }
  return map;
}

export function getWorldPosition(
  node: BoardNode,
  nodesById: ReadonlyMap<string, BoardNode>,
): Position {
  if (!node.parentId) {
    return { x: node.position.x, y: node.position.y };
  }
  const parent = nodesById.get(node.parentId);
  if (!parent) {
    return { x: node.position.x, y: node.position.y };
  }
  return {
    x: parent.position.x + node.position.x,
    y: parent.position.y + node.position.y,
  };
}

export function worldToLocalPosition(
  worldPos: Position,
  newParent: FrameNode | undefined,
): Position {
  if (!newParent) {
    return { x: worldPos.x, y: worldPos.y };
  }
  return {
    x: worldPos.x - newParent.position.x,
    y: worldPos.y - newParent.position.y,
  };
}

export function getNodeRectWorld(
  node: BoardNode,
  nodesById: ReadonlyMap<string, BoardNode>,
): Rect {
  const pos = getWorldPosition(node, nodesById);
  return {
    x: pos.x,
    y: pos.y,
    width: node.size.width,
    height: node.size.height,
  };
}

export function getNodeCenterWorld(
  node: BoardNode,
  nodesById: ReadonlyMap<string, BoardNode>,
): Position {
  const rect = getNodeRectWorld(node, nodesById);
  return {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
  };
}

export function pointInRect(point: Position, rect: Rect): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

/**
 * Returns the topmost FrameNode whose outer rectangle contains `worldCenter`.
 * Order tie-breaker uses `zIndex ?? 0`, then later array position.
 */
export function findFrameAtPoint(
  worldCenter: Position,
  nodes: readonly BoardNode[],
): FrameNode | undefined {
  let match: FrameNode | undefined;
  let matchScore = -Infinity;
  for (let i = 0; i < nodes.length; i += 1) {
    const candidate = nodes[i];
    if (candidate.kind !== "frame") continue;
    const rect: Rect = {
      x: candidate.position.x,
      y: candidate.position.y,
      width: candidate.size.width,
      height: candidate.size.height,
    };
    if (!pointInRect(worldCenter, rect)) continue;
    const score = (candidate.zIndex ?? 0) * 100000 + i;
    if (score >= matchScore) {
      match = candidate;
      matchScore = score;
    }
  }
  return match;
}

/**
 * @xyflow/react requires parent nodes to appear before children referencing them.
 */
export function sortFramesFirst(nodes: readonly BoardNode[]): BoardNode[] {
  const frames: BoardNode[] = [];
  const children: BoardNode[] = [];
  for (const node of nodes) {
    if (node.kind === "frame") {
      frames.push(node);
    } else {
      children.push(node);
    }
  }
  return [...frames, ...children];
}
