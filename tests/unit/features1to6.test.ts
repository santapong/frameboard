import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  branchNodeOnSide,
  clusterStickiesByColor,
  promoteStickyToKanban,
  spawnSiblingNode,
} from "../../src/shared/commands.js";
import {
  BoardDocumentSchema,
  createBlankBoard,
  type BoardNode,
  type KanbanNode,
} from "../../src/shared/schema.js";

describe("Features #1–#6: infra icons, sticky workflows, branching, and siblings", () => {
  it("validates uml.service infra icon enum and rejects unknown icons (#4)", () => {
    const doc = createBlankBoard("b_icon", "Icons");
    doc.nodes.push({
      id: "u1",
      kind: "uml.service",
      position: { x: 0, y: 0 },
      size: { width: 180, height: 84 },
      data: { title: "Container API", accentColor: "#2563EB", icon: "docker" },
    });
    assert.equal(BoardDocumentSchema.safeParse(doc).success, true);

    const bad = structuredClone(doc);
    (bad.nodes[0].data as Record<string, unknown>).icon = "invalid-icon";
    assert.equal(BoardDocumentSchema.safeParse(bad).success, false);
  });

  it("clusters stickies by color tone inside unlocked frames and refuses locked frames (#3)", () => {
    const doc = createBlankBoard("b_cluster", "Cluster");
    doc.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 500, height: 300 },
        data: { title: "Sprint", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
      },
      { id: "s_rose", kind: "sticky", parentId: "f1", position: { x: 40, y: 80 }, size: { width: 150, height: 100 }, data: { text: "R", tone: "rose" } },
      { id: "s_amb1", kind: "sticky", parentId: "f1", position: { x: 200, y: 80 }, size: { width: 150, height: 100 }, data: { text: "A1", tone: "amber" } },
      { id: "s_amb2", kind: "sticky", parentId: "f1", position: { x: 60, y: 120 }, size: { width: 150, height: 100 }, data: { text: "A2", tone: "amber" } },
    );

    const res = clusterStickiesByColor(doc, "f1");
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.changed, true);

    const a1 = res.doc.nodes.find((n) => n.id === "s_amb1")!;
    const a2 = res.doc.nodes.find((n) => n.id === "s_amb2")!;
    const rose = res.doc.nodes.find((n) => n.id === "s_rose")!;
    assert.equal(a1.position.x, a2.position.x);
    assert.ok(a2.position.y > a1.position.y);
    assert.ok(rose.position.x > a1.position.x);

    const lockedDoc = structuredClone(doc);
    lockedDoc.nodes[0].locked = true;
    const denied = clusterStickiesByColor(lockedDoc, "f1");
    assert.equal(denied.ok, false);

    const emptyDoc = createBlankBoard("b_empty", "Empty");
    emptyDoc.nodes.push({
      id: "f0",
      kind: "frame",
      position: { x: 0, y: 0 },
      size: { width: 400, height: 300 },
      data: { title: "Blank", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
    });
    const noop = clusterStickiesByColor(emptyDoc, "f0");
    assert.equal(noop.ok, true);
    if (noop.ok) assert.equal(noop.changed, false);
  });

  it("promotes a sticky note into a Kanban column and removes sticky + edges atomically (#3)", () => {
    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;
    const doc = createBlankBoard("b_prom", "Promote");
    doc.nodes.push(
      { id: "s1", kind: "sticky", position: { x: 10, y: 10 }, size: { width: 160, height: 110 }, data: { text: "Ship release", tone: "sky" } },
      { id: "u1", kind: "uml.service", position: { x: 300, y: 10 }, size: { width: 180, height: 80 }, data: { title: "Svc", accentColor: "#2563EB" } },
      {
        id: "k1",
        kind: "kanban",
        position: { x: 100, y: 200 },
        size: { width: 420, height: 240 },
        data: {
          title: "Roadmap",
          columns: [
            { id: "c1", title: "Todo", items: [] },
            { id: "c2", title: "Done", items: [] },
          ],
        },
      },
    );
    doc.edges.push({
      id: "e1",
      source: "s1",
      sourcePort: "right",
      target: "u1",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    });

    const res = promoteStickyToKanban(doc, "s1", "k1", makeId);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.doc.nodes.some((n) => n.id === "s1"), false);
    assert.equal(res.doc.edges.length, 0);
    const kanban = res.doc.nodes.find((n) => n.id === "k1") as KanbanNode;
    assert.equal(kanban.data.columns[0].items.length, 1);
    assert.equal(kanban.data.columns[0].items[0].title, "Ship release");
    assert.equal(kanban.data.columns[0].items[0].tag, "sky");

    const lockedDoc = structuredClone(doc);
    lockedDoc.nodes.find((n) => n.id === "k1")!.locked = true;
    assert.equal(promoteStickyToKanban(lockedDoc, "s1", "k1", makeId).ok, false);
  });

  it("branches connected nodes on all 4 sides with opposite ports and 120px gap (#1/#2)", () => {
    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;
    const doc = createBlankBoard("b_br", "Branch");
    doc.nodes.push(
      { id: "f1", kind: "frame", position: { x: 0, y: 0 }, size: { width: 800, height: 600 }, data: { title: "F", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 } },
      { id: "src", kind: "uml.service", parentId: "f1", position: { x: 300, y: 240 }, size: { width: 160, height: 80 }, data: { title: "Root", accentColor: "#2563EB" } },
    );
    const makeSvc = (id: string, pos: { x: number; y: number }): BoardNode => ({
      id,
      kind: "uml.service",
      position: pos,
      size: { width: 160, height: 80 },
      data: { title: "Child", accentColor: "#2563EB" },
    });

    const sides = [
      { side: "right" as const, opp: "left", expectX: 300 + 160 + 120 },
      { side: "left" as const, opp: "right", expectX: 300 - 160 - 120 },
      { side: "bottom" as const, opp: "top", expectX: 300 },
      { side: "top" as const, opp: "bottom", expectX: 300 },
    ];
    for (const { side, opp, expectX } of sides) {
      const r = branchNodeOnSide(doc, "src", side, makeSvc, makeId, 120);
      assert.equal(r.ok, true);
      if (!r.ok) continue;
      const created = r.doc.nodes.find((n) => n.id === r.createdNodeId)!;
      assert.equal(created.parentId, "f1");
      assert.equal(created.position.x, expectX);
      const edge = r.doc.edges[r.doc.edges.length - 1];
      assert.equal(edge.sourcePort, side);
      assert.equal(edge.targetPort, opp);
    }

    const lockedDoc = structuredClone(doc);
    lockedDoc.nodes[0].locked = true;
    assert.equal(branchNodeOnSide(lockedDoc, "src", "right", makeSvc, makeId).ok, false);
  });

  it("spawns sibling below sharing the incoming edge parent (#2)", () => {
    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;
    const doc = createBlankBoard("b_sib", "Sibling");
    doc.nodes.push(
      { id: "p", kind: "uml.actor", position: { x: 0, y: 100 }, size: { width: 140, height: 80 }, data: { title: "User", accentColor: "#475569" } },
      { id: "a", kind: "uml.service", position: { x: 260, y: 100 }, size: { width: 160, height: 80 }, data: { title: "API A", accentColor: "#2563EB" } },
    );
    doc.edges.push({
      id: "e1",
      source: "p",
      sourcePort: "right",
      target: "a",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    });
    const makeSvc = (id: string, pos: { x: number; y: number }): BoardNode => ({
      id,
      kind: "uml.service",
      position: pos,
      size: { width: 160, height: 80 },
      data: { title: "API B", accentColor: "#2563EB" },
    });

    const r = spawnSiblingNode(doc, "a", makeSvc, makeId);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const sib = r.doc.nodes.find((n) => n.id === r.createdNodeId)!;
    assert.equal(sib.position.x, 260);
    assert.equal(sib.position.y, 100 + 80 + 36);
    assert.equal(r.doc.edges.length, 2);
    assert.equal(r.doc.edges[1].source, "p");
    assert.equal(r.doc.edges[1].target, r.createdNodeId);
  });
});
