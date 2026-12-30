import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  alignNodes,
  distributeNodes,
  duplicateNodes,
} from "../../src/shared/commands.js";
import { renderInline } from "../../src/client/components/nodes/SafeMarkdown.js";
import { createBlankBoard } from "../../src/shared/schema.js";

describe("Slice 2D ergonomics: align, distribute, duplicate, and SafeMarkdown parens", () => {
  it("aligns and evenly distributes unlocked nodes", () => {
    const doc = createBlankBoard("b_er", "Align");
    doc.nodes.push(
      { id: "n1", kind: "sticky", position: { x: 10, y: 50 }, size: { width: 100, height: 80 }, data: { text: "A", tone: "amber" } },
      { id: "n2", kind: "sticky", position: { x: 140, y: 90 }, size: { width: 100, height: 80 }, data: { text: "B", tone: "sky" } },
      { id: "n3", kind: "sticky", position: { x: 410, y: 120 }, size: { width: 100, height: 80 }, data: { text: "C", tone: "emerald" } },
    );

    const aligned = alignNodes(doc, ["n1", "n2", "n3"], "top");
    assert.equal(aligned.ok, true);
    if (!aligned.ok) return;
    assert.equal(aligned.doc.nodes[0].position.y, 50);
    assert.equal(aligned.doc.nodes[1].position.y, 50);
    assert.equal(aligned.doc.nodes[2].position.y, 50);

    const dist = distributeNodes(aligned.doc, ["n1", "n2", "n3"], "horizontal");
    assert.equal(dist.ok, true);
    if (!dist.ok) return;
    assert.equal(dist.doc.nodes[0].position.x, 10);
    assert.equal(dist.doc.nodes[1].position.x, 210); // equal 100px gap between 10..110, 210..310, 410..510
    assert.equal(dist.doc.nodes[2].position.x, 410);
  });

  it("duplicates selected frame with children & internal edges while clearing lock", () => {
    let seq = 0;
    const makeId = (p: string) => `${p}_dup_${++seq}`;
    const doc = createBlankBoard("b_dup", "Dup");
    doc.nodes.push(
      { id: "f1", kind: "frame", position: { x: 0, y: 0 }, size: { width: 400, height: 300 }, locked: true, data: { title: "Orig", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 } },
      { id: "a", kind: "uml.service", parentId: "f1", position: { x: 20, y: 60 }, size: { width: 120, height: 60 }, data: { title: "A", accentColor: "#2563EB" } },
      { id: "b", kind: "uml.service", parentId: "f1", position: { x: 200, y: 60 }, size: { width: 120, height: 60 }, data: { title: "B", accentColor: "#2563EB" } },
    );
    doc.edges.push({
      id: "e1",
      source: "a",
      sourcePort: "right",
      target: "b",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    });

    const dup = duplicateNodes(doc, ["f1"], makeId);
    assert.equal(dup.ok, true);
    if (!dup.ok) return;
    assert.equal(dup.doc.nodes.filter((n) => n.kind === "frame").length, 2);
    assert.equal(dup.doc.edges.length, 2);
    const clonedFrame = dup.doc.nodes.find((n) => n.id === dup.createdIds[0])!;
    assert.equal(clonedFrame.locked, false);
  });

  it("consumes nested parens cleanly in blocked javascript:alert(1) markdown links", () => {
    const nodes = renderInline("Blocked: [bad](javascript:alert(1)) ok", "t");
    // Should be: "Blocked: ", <span>bad</span>, " ok" — NO stray ")"!
    assert.equal(nodes.length, 3);
    assert.equal(nodes[0], "Blocked: ");
    assert.equal(nodes[2], " ok");
  });
});
