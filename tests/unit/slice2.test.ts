import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tidyFrame } from "../../src/shared/layout.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import { createBlankBoard, type BoardDocument, type FrameNode } from "../../src/shared/schema.js";

function makeSample(locked = false): BoardDocument {
  const base = createBlankBoard("b_s2", "สถาปัตยกรรม Slice 2");
  const frame: FrameNode = {
    id: "f1",
    kind: "frame",
    position: { x: 40, y: 40 },
    size: { width: 420, height: 260 },
    locked,
    data: {
      title: "API Flow",
      fill: "#FFFFFF",
      borderColor: "#CBD5E1",
      clipContent: true,
      order: 0,
    },
  };
  base.nodes.push(
    frame,
    {
      id: "a",
      kind: "uml.actor",
      parentId: "f1",
      position: { x: 10, y: 10 },
      size: { width: 160, height: 80 },
      data: { title: "ผู้ใช้งาน", accentColor: "#475569" },
    },
    {
      id: "b",
      kind: "uml.service",
      parentId: "f1",
      position: { x: 20, y: 20 },
      size: { width: 180, height: 88 },
      data: { title: "Service B", accentColor: "#2563EB" },
    },
    {
      id: "c",
      kind: "uml.database",
      parentId: "f1",
      position: { x: 30, y: 30 },
      size: { width: 170, height: 90 },
      data: { title: "SQLite WAL", accentColor: "#0F766E" },
    },
  );
  base.edges.push(
    { id: "e1", source: "a", sourcePort: "bottom", target: "b", targetPort: "top", style: "orthogonal", arrowEnd: "arrow", label: "HTTPS" },
    { id: "e2", source: "b", sourcePort: "bottom", target: "c", targetPort: "top", style: "orthogonal", arrowEnd: "arrow", label: "SQL" },
  );
  return base;
}

describe("tidyFrame auto-layout (locked Q6)", () => {
  it("spaces connected nodes left-to-right with >= 120px column gap and expands frame", () => {
    const doc = makeSample(false);
    const res = tidyFrame(doc, "f1", "flow-lr");
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.changed, true);

    const a = res.doc.nodes.find((n) => n.id === "a")!;
    const b = res.doc.nodes.find((n) => n.id === "b")!;
    const c = res.doc.nodes.find((n) => n.id === "c")!;
    const frame = res.doc.nodes.find((n) => n.id === "f1")!;

    assert.ok(b.position.x - (a.position.x + a.size.width) >= 120);
    assert.ok(c.position.x - (b.position.x + b.size.width) >= 120);
    assert.ok(frame.size.width >= c.position.x + c.size.width + 30);
    assert.equal(res.doc.edges[0].sourcePort, "right");
    assert.equal(res.doc.edges[0].targetPort, "left");
  });

  it("handles cycles safely and refuses locked frames", () => {
    const locked = makeSample(true);
    assert.equal(tidyFrame(locked, "f1", "grid").ok, false);

    const cyclic = makeSample(false);
    cyclic.edges.push({
      id: "e_back",
      source: "c",
      sourcePort: "top",
      target: "a",
      targetPort: "bottom",
      style: "orthogonal",
      arrowEnd: "arrow",
    });
    const res = tidyFrame(cyclic, "f1", "flow-lr");
    assert.equal(res.ok, true);
  });

  it("is a no-op for frames with 0 or 1 child", () => {
    const base = createBlankBoard("b_one", "One");
    base.nodes.push({
      id: "f1",
      kind: "frame",
      position: { x: 0, y: 0 },
      size: { width: 400, height: 300 },
      data: { title: "Solo", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
    });
    const res = tidyFrame(base, "f1", "grid");
    assert.equal(res.ok, true);
    if (res.ok) assert.equal(res.changed, false);
  });
});

describe("applyPatchOperations & markdown export", () => {
  it("resolves refs across addFrame -> addNode -> connect -> tidyFrame atomically", () => {
    const base = createBlankBoard("b_p", "Patch Demo");
    const res = applyPatchOperations(base, [
      { op: "addFrame", ref: "f_new", title: "แผนงาน AI" },
      { op: "addNode", ref: "n1", parentRefOrId: "f_new", kind: "sticky", data: { text: "Idea 1", tone: "amber" } },
      { op: "addNode", ref: "n2", parentRefOrId: "f_new", kind: "card", data: { title: "Task 2", body: "Detail", status: "todo" } },
      { op: "connect", sourceRefOrId: "n1", sourcePort: "right", targetRefOrId: "n2", targetPort: "left", label: "next" },
      { op: "tidyFrame", frameRefOrId: "f_new", mode: "flow-lr" },
    ]);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.impact.addedFrames, 1);
    assert.equal(res.impact.addedNodes, 2);
    assert.equal(res.impact.addedEdges, 1);
    assert.equal(res.impact.tidiedFrames, 1);

    const md = exportBoardToMarkdown(res.doc, { version: 2 });
    assert.match(md, /แผนงาน AI/);
    assert.match(md, /Idea 1/);
    assert.match(md, /--\(next\)-->/);
  });

  it("aborts entire patch if any operation touches a locked frame or invalid ref", () => {
    const locked = makeSample(true);
    const res = applyPatchOperations(locked, [
      { op: "addFrame", ref: "ok_frame", title: "Should rollback" },
      { op: "addNode", ref: "bad", parentRefOrId: "f1", kind: "sticky", data: { text: "No", tone: "amber" } },
    ]);
    assert.equal(res.ok, false);
  });
});
