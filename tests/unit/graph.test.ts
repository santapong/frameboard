import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addEdge,
  addNode,
  deleteNode,
  reparentNode,
  setNodeLocked,
  updateNodeData,
} from "../../src/shared/commands.js";
import {
  findFrameAtPoint,
  getWorldPosition,
  indexNodes,
  sortFramesFirst,
} from "../../src/shared/coordinates.js";
import {
  createBlankBoard,
  validateBoardDocument,
  type BoardDocument,
  type FrameNode,
  type UmlNode,
} from "../../src/shared/schema.js";

function makeFrame(id: string, x: number, y: number, w = 400, h = 300): FrameNode {
  return {
    id,
    kind: "frame",
    position: { x, y },
    size: { width: w, height: h },
    data: {
      title: `Frame ${id}`,
      fill: "#FFFFFF",
      borderColor: "#CBD5E1",
      clipContent: true,
      order: 0,
    },
  };
}

function makeService(id: string, x: number, y: number, parentId?: string): UmlNode {
  return {
    id,
    kind: "uml.service",
    parentId,
    position: { x, y },
    size: { width: 160, height: 80 },
    data: {
      title: `Service ${id}`,
      accentColor: "#2563EB",
    },
  };
}

describe("coordinates & reparenting invariants", () => {
  it("preserves world coordinates across root -> A -> B -> root round-trip", () => {
    let doc: BoardDocument = createBlankBoard("b_test", "Round-trip");
    doc = (addNode(doc, makeFrame("fA", 120.5, 80.25)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeFrame("fB", 640.75, 210.5)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n1", 250.25, 190.75)) as { ok: true; doc: BoardDocument }).doc;

    const initialWorld = getWorldPosition(
      indexNodes(doc.nodes).get("n1")!,
      indexNodes(doc.nodes),
    );

    const toA = reparentNode(doc, "n1", "fA");
    assert.equal(toA.ok, true);
    if (!toA.ok) return;
    assert.equal(toA.changed, true);

    const toB = reparentNode(toA.doc, "n1", "fB");
    assert.equal(toB.ok, true);
    if (!toB.ok) return;

    const toRoot = reparentNode(toB.doc, "n1", undefined);
    assert.equal(toRoot.ok, true);
    if (!toRoot.ok) return;

    const finalMap = indexNodes(toRoot.doc.nodes);
    const finalNode = finalMap.get("n1")!;
    assert.equal(finalNode.parentId, undefined);
    const finalWorld = getWorldPosition(finalNode, finalMap);
    assert.ok(Math.abs(finalWorld.x - initialWorld.x) <= 0.01);
    assert.ok(Math.abs(finalWorld.y - initialWorld.y) <= 0.01);
  });

  it("keeps cross-frame connectors attached when reparenting", () => {
    let doc = createBlankBoard("b_edge", "Connectors");
    doc = (addNode(doc, makeFrame("fA", 0, 0)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeFrame("fB", 500, 0)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeFrame("fC", 500, 400)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n1", 40, 60, "fA")) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n2", 40, 60, "fB")) as { ok: true; doc: BoardDocument }).doc;
    doc = (
      addEdge(doc, {
        id: "e1",
        source: "n1",
        sourcePort: "right",
        target: "n2",
        targetPort: "left",
        style: "orthogonal",
        arrowEnd: "arrow",
      }) as { ok: true; doc: BoardDocument }
    ).doc;

    const moved = reparentNode(doc, "n1", "fC");
    assert.equal(moved.ok, true);
    if (!moved.ok) return;
    assert.equal(moved.doc.edges.length, 1);
    assert.equal(moved.doc.edges[0].source, "n1");
    assert.equal(moved.doc.edges[0].sourcePort, "right");
    assert.equal(moved.doc.edges[0].target, "n2");
    assert.equal(moved.doc.edges[0].targetPort, "left");
  });

  it("sorts frames before child nodes and resolves topmost frame at point", () => {
    const f1 = { ...makeFrame("f1", 0, 0, 400, 400), zIndex: 1 };
    const f2 = { ...makeFrame("f2", 100, 100, 400, 400), zIndex: 5 };
    const child = makeService("c1", 20, 20, "f1");
    const sorted = sortFramesFirst([child, f1, f2]);
    assert.equal(sorted[0].kind, "frame");
    assert.equal(sorted[1].kind, "frame");
    assert.equal(sorted[2].id, "c1");
    assert.equal(findFrameAtPoint({ x: 150, y: 150 }, [f2, f1])?.id, "f2");
  });
});

describe("lock & delete semantics (Q1 & Q4)", () => {
  it("blocks edits, reparenting into/out of, and deletion when frame is locked", () => {
    let doc = createBlankBoard("b_lock", "Lock test");
    doc = (addNode(doc, makeFrame("fA", 0, 0)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeFrame("fB", 500, 0)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n1", 40, 60, "fA")) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n2", 900, 60)) as { ok: true; doc: BoardDocument }).doc;

    const locked = setNodeLocked(doc, "fA", true);
    assert.equal(locked.ok, true);
    if (!locked.ok) return;

    assert.equal(deleteNode(locked.doc, "fA").ok, false);
    assert.equal(deleteNode(locked.doc, "n1").ok, false);
    assert.equal(reparentNode(locked.doc, "n1", "fB").ok, false);
    assert.equal(reparentNode(locked.doc, "n2", "fA").ok, false);
    assert.equal(
      updateNodeData(locked.doc, "n1", (n) =>
        n.kind === "uml.service" ? { ...n, data: { ...n.data, title: "Nope" } } : n,
      ).ok,
      false,
    );

    const unlocked = setNodeLocked(locked.doc, "fA", false);
    assert.equal(unlocked.ok, true);
    if (!unlocked.ok) return;
    assert.equal(reparentNode(unlocked.doc, "n1", "fB").ok, true);
  });

  it("detaches children to root preserving world position when deleting a frame (Q1)", () => {
    let doc = createBlankBoard("b_q1", "Frame delete detach");
    doc = (addNode(doc, makeFrame("fA", 300, 150)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n1", 50, 70, "fA")) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n2", 800, 220)) as { ok: true; doc: BoardDocument }).doc;
    doc = (
      addEdge(doc, {
        id: "e1",
        source: "n1",
        sourcePort: "right",
        target: "n2",
        targetPort: "left",
        style: "orthogonal",
        arrowEnd: "arrow",
      }) as { ok: true; doc: BoardDocument }
    ).doc;

    const deleted = deleteNode(doc, "fA");
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;

    const map = indexNodes(deleted.doc.nodes);
    assert.equal(map.has("fA"), false);
    const detached = map.get("n1")!;
    assert.equal(detached.parentId, undefined);
    assert.deepEqual(detached.position, { x: 350, y: 220 });
    assert.equal(deleted.doc.edges.length, 1);
  });

  it("removes dangling edges when deleting a non-frame node", () => {
    let doc = createBlankBoard("b_del", "Node delete");
    doc = (addNode(doc, makeService("n1", 0, 0)) as { ok: true; doc: BoardDocument }).doc;
    doc = (addNode(doc, makeService("n2", 250, 0)) as { ok: true; doc: BoardDocument }).doc;
    doc = (
      addEdge(doc, {
        id: "e1",
        source: "n1",
        sourcePort: "right",
        target: "n2",
        targetPort: "left",
        style: "straight",
        arrowEnd: "arrow",
      }) as { ok: true; doc: BoardDocument }
    ).doc;

    const deleted = deleteNode(doc, "n1");
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    assert.equal(deleted.doc.edges.length, 0);
  });

  it("rejects nested frames (Q4), unsupported schemaVersion (422), and dangling refs (400)", () => {
    const base = createBlankBoard("b_val", "Validation");
    base.nodes.push(makeFrame("f1", 0, 0));
    base.nodes.push({ ...makeFrame("f2", 20, 20), parentId: "f1" });
    const nested = validateBoardDocument(base);
    assert.equal(nested.ok, false);
    if (!nested.ok) {
      assert.equal(nested.status, 400);
      assert.equal(nested.error, "NESTED_FRAME_DISALLOWED");
    }

    const badVersion = validateBoardDocument({ ...createBlankBoard("b_v", "V99"), schemaVersion: 99 });
    assert.equal(badVersion.ok, false);
    if (!badVersion.ok) {
      assert.equal(badVersion.status, 422);
    }

    const dangling = createBlankBoard("b_dang", "Dangling");
    dangling.edges.push({
      id: "e1",
      source: "missing-a",
      sourcePort: "right",
      target: "missing-b",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    });
    const res = validateBoardDocument(dangling);
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.status, 400);
  });
});
