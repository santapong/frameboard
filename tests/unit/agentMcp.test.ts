import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoardOutline, searchAgentCatalog } from "../../src/shared/agentCatalog.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import { createBlankBoard } from "../../src/shared/schema.js";

describe("AI agent ergonomics: catalog, outline, cloud hydration, edge ops", () => {
  it("searches cloud services, symbols, edge presets, and patch ops offline", () => {
    const cloud = searchAgentCatalog({ section: "cloud", provider: "gcp", query: "run" }) as {
      cloud: { totalMatches: number; services: Array<{ key: string }> };
    };
    assert.equal(cloud.cloud.totalMatches, 1);
    assert.equal(cloud.cloud.services[0].key, "gcp:cloud-run");

    const syms = searchAgentCatalog({ section: "symbols", symbolCategory: "fun" }) as {
      symbols: { totalMatches: number };
    };
    assert.ok(syms.symbols.totalMatches >= 10);

    const presets = searchAgentCatalog({ section: "edgePresets" }) as {
      edgePresets: { presets: Array<{ id: string }> };
    };
    assert.equal(presets.edgePresets.presets.length, 8);

    const ops = searchAgentCatalog({ section: "ops" }) as {
      ops: { operations: Array<{ op: string }>; nodeDataTemplates: Record<string, Record<string, unknown>> };
    };
    assert.equal(ops.ops.operations.length, 11);
    assert.equal(typeof ops.ops.nodeDataTemplates["doc.markdown"]?.markdown, "string");
    assert.equal("content" in (ops.ops.nodeDataTemplates["doc.markdown"] ?? {}), false);
  });

  it("hydrates cloudServiceKey, applies edge presets with overrides, updates/reverses, and splits edges atomically", () => {
    const base = createBlankBoard("b_ai", "AI Test");
    const res = applyPatchOperations(base, [
      { op: "addFrame", ref: "f1", title: "Cloud Architecture" },
      {
        op: "addNode",
        ref: "api",
        parentRefOrId: "f1",
        kind: "uml.service",
        cloudServiceKey: "gcp:cloud-run",
        data: { title: "Orders API" },
      },
      {
        op: "addNode",
        ref: "db",
        parentRefOrId: "f1",
        kind: "uml.database",
        cloudServiceKey: "gcp:cloud-sql",
        data: {},
      },
      {
        op: "connect",
        ref: "e_main",
        sourceRefOrId: "api",
        sourcePort: "right",
        targetRefOrId: "db",
        targetPort: "left",
        preset: "async-queue",
        label: "write",
        color: "#DC2626", // explicit override wins over preset violet
      },
      {
        op: "updateEdge",
        edgeId: "e_main",
        reverse: true,
        arrowStart: "dot",
        arrowEnd: "open",
      },
      {
        op: "insertNodeOnEdge",
        edgeId: "e_main",
        ref: "cache",
        kind: "uml.database",
        cloudServiceKey: "gcp:memorystore",
        data: { title: "Cache" },
      },
      { op: "tidyFrame", frameRefOrId: "f1", mode: "flow-lr" },
    ]);

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.impact.addedFrames, 1);
    assert.equal(res.impact.addedNodes, 3);
    assert.equal(res.impact.addedEdges, 3); // 1 initial + 2 from split
    assert.equal(res.impact.updatedEdges, 1);
    assert.equal(res.impact.deletedEdges, 1);
    assert.equal(res.impact.tidiedFrames, 1);

    const api = res.doc.nodes.find((n) => n.id === res.refMap.api);
    assert.ok(api && api.kind === "uml.service");
    assert.equal(api.data.title, "Orders API");
    assert.equal(api.data.serviceKey, "gcp:cloud-run");
    assert.equal(api.data.serviceLabel, "Cloud Run");
    assert.equal(api.data.icon, "logo-gcp");

    const db = res.doc.nodes.find((n) => n.id === res.refMap.db);
    assert.ok(db && db.kind === "uml.database");
    assert.equal(db.data.title, "Cloud SQL");
    assert.equal(db.data.serviceCategory, "Database");

    const cache = res.doc.nodes.find((n) => n.id === res.refMap.cache);
    assert.ok(cache && cache.parentId === res.refMap.f1);
    assert.equal(res.doc.edges.length, 2);
    assert.ok(res.doc.edges.every((e) => e.color === "#DC2626" && e.animated === true));
    // Reversed original edge means db -> cache -> api
    assert.equal(res.doc.edges[0].source, res.refMap.db);
    assert.equal(res.doc.edges[0].target, res.refMap.cache);
    assert.equal(res.doc.edges[1].source, res.refMap.cache);
    assert.equal(res.doc.edges[1].target, res.refMap.api);

    // Compact outline reflects cloud badges & structure
    const outline = buildBoardOutline(res.doc, { version: 3, pendingProposalCount: 1 });
    assert.equal(outline.version, 3);
    assert.equal(outline.counts.frames, 1);
    assert.equal(outline.counts.pendingProposals, 1);
    assert.equal(outline.frames[0].children.length, 3);
    assert.equal(outline.edges.length, 2);
  });

  it("rejects unknown cloudServiceKey and cloudServiceKey on non-UML nodes", () => {
    const base = createBlankBoard("b_bad_ai", "Bad");
    const badKey = applyPatchOperations(base, [
      { op: "addNode", ref: "n1", kind: "uml.service", cloudServiceKey: "gcp:nope", data: {} },
    ]);
    assert.equal(badKey.ok, false);

    const wrongKind = applyPatchOperations(base, [
      { op: "addNode", ref: "s1", kind: "sticky", cloudServiceKey: "gcp:cloud-run", data: { text: "hi", tone: "amber" } },
    ]);
    assert.equal(wrongKind.ok, false);
  });

  it("blocks insertNodeOnEdge inside a locked frame", () => {
    const base = createBlankBoard("b_lock_split", "Lock");
    base.nodes.push(
      {
        id: "f1",
        kind: "frame",
        locked: true,
        position: { x: 0, y: 0 },
        size: { width: 800, height: 400 },
        data: { title: "Frozen", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
      },
      { id: "a", kind: "uml.service", parentId: "f1", position: { x: 40, y: 120 }, size: { width: 180, height: 80 }, data: { title: "A", accentColor: "#2563EB" } },
      { id: "b", kind: "uml.service", parentId: "f1", position: { x: 440, y: 120 }, size: { width: 180, height: 80 }, data: { title: "B", accentColor: "#2563EB" } },
    );
    base.edges.push({ id: "e1", source: "a", sourcePort: "right", target: "b", targetPort: "left", style: "orthogonal", arrowEnd: "arrow" });

    const res = applyPatchOperations(base, [
      { op: "insertNodeOnEdge", edgeId: "e1", ref: "mid", kind: "uml.service", data: { title: "Mid", accentColor: "#2563EB" } },
    ]);
    assert.equal(res.ok, false);
  });
});
