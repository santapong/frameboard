import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ARROWHEAD_OPTIONS,
  EDGE_COLORS,
  EDGE_ROUTING_OPTIONS,
  EDGE_STYLE_PRESETS,
  formatMarkdownArrow,
} from "../../src/shared/arrowStyles.js";
import {
  CLOUD_PROVIDERS,
  CLOUD_SERVICES,
  getCloudServiceByKey,
} from "../../src/shared/cloudCatalog.js";
import { insertNodeOnEdge, reverseEdge } from "../../src/shared/commands.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import {
  BoardDocumentSchema,
  ConnectorEdgeSchema,
  createBlankBoard,
} from "../../src/shared/schema.js";

describe("Cloud service catalog, arrow styles, and mid-edge node splitting", () => {
  it("provides >= 100 unique services across all 6 cloud/platform providers", () => {
    assert.equal(CLOUD_PROVIDERS.length, 6);
    assert.ok(CLOUD_SERVICES.length >= 100, `expected >= 100 services, got ${CLOUD_SERVICES.length}`);

    const keys = new Set<string>();
    for (const svc of CLOUD_SERVICES) {
      assert.ok(!keys.has(svc.key), `duplicate cloud service key: ${svc.key}`);
      keys.add(svc.key);
      assert.ok(CLOUD_PROVIDERS.some((p) => p.id === svc.provider));
      assert.ok(svc.name.length > 0 && svc.category.length > 0 && svc.role.length > 0);
    }

    const cloudRun = getCloudServiceByKey("gcp:cloud-run");
    assert.ok(cloudRun);
    assert.equal(cloudRun.provider, "gcp");
    assert.equal(cloudRun.name, "Cloud Run");

    const doc = createBlankBoard("b_cloud", "Cloud Test");
    doc.nodes.push({
      id: "n1",
      kind: "uml.service",
      position: { x: 0, y: 0 },
      size: { width: 190, height: 84 },
      data: {
        title: "API Gateway",
        accentColor: "#4285F4",
        icon: "logo-gcp",
        provider: "gcp",
        serviceKey: "gcp:cloud-run",
        serviceLabel: "Cloud Run",
        serviceCategory: "Compute",
      },
    });
    assert.equal(BoardDocumentSchema.safeParse(doc).success, true);

    const md = exportBoardToMarkdown(doc);
    assert.match(md, /\[GCP · Cloud Run\]/);
  });

  it("validates rich arrow styles while staying backward-compatible with Slice 1 edges", () => {
    assert.equal(EDGE_ROUTING_OPTIONS.length, 4);
    assert.equal(ARROWHEAD_OPTIONS.length, 11);
    assert.equal(EDGE_STYLE_PRESETS.length, 8);
    assert.ok(EDGE_COLORS.length >= 6);

    const legacy = {
      id: "e_old",
      source: "a",
      sourcePort: "right",
      target: "b",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    };
    assert.equal(ConnectorEdgeSchema.safeParse(legacy).success, true);

    const rich = {
      id: "e_rich",
      source: "a",
      target: "b",
      sourcePort: "right",
      targetPort: "left",
      label: "events",
      style: "curved",
      arrowStart: "dot",
      arrowEnd: "filled-diamond",
      strokeStyle: "dotted",
      strokeWidth: 3,
      color: "#7C3AED",
      animated: true,
    };
    assert.equal(ConnectorEdgeSchema.safeParse(rich).success, true);

    const badWidth = { ...rich, strokeWidth: 9 };
    assert.equal(ConnectorEdgeSchema.safeParse(badWidth).success, false);
  });

  it("formats Markdown arrows and reverses start/end arrowheads symmetrically", () => {
    assert.equal(
      formatMarkdownArrow({ style: "orthogonal", arrowEnd: "arrow" }),
      "-->",
    );
    assert.equal(
      formatMarkdownArrow({ style: "curved", arrowStart: "arrow", arrowEnd: "arrow" }),
      "<-->",
    );
    assert.equal(
      formatMarkdownArrow({ style: "step", strokeStyle: "dashed", arrowEnd: "open" }),
      "-.->",
    );
    assert.equal(
      formatMarkdownArrow({
        style: "straight",
        strokeStyle: "dotted",
        arrowStart: "arrow",
        arrowEnd: "filled-diamond",
      }),
      "<-.->",
    );

    const doc = createBlankBoard("b_rev", "Reverse");
    doc.nodes.push(
      {
        id: "n1",
        kind: "uml.service",
        position: { x: 0, y: 0 },
        size: { width: 180, height: 80 },
        data: { title: "A", accentColor: "#2563EB" },
      },
      {
        id: "n2",
        kind: "uml.service",
        position: { x: 300, y: 0 },
        size: { width: 180, height: 80 },
        data: { title: "B", accentColor: "#2563EB" },
      },
    );
    doc.edges.push({
      id: "e1",
      source: "n1",
      target: "n2",
      sourcePort: "right",
      targetPort: "left",
      style: "curved",
      arrowStart: "dot",
      arrowEnd: "filled-diamond",
      strokeStyle: "dotted",
      strokeWidth: 2,
      color: "#DC2626",
      animated: true,
    });

    const rev = reverseEdge(doc, "e1");
    assert.equal(rev.ok, true);
    if (rev.ok) {
      const e = rev.doc.edges[0];
      assert.equal(e.source, "n2");
      assert.equal(e.target, "n1");
      assert.equal(e.sourcePort, "left");
      assert.equal(e.targetPort, "right");
      assert.equal(e.arrowStart, "filled-diamond");
      assert.equal(e.arrowEnd, "dot");
    }
  });

  it("splits an edge with insertNodeOnEdge preserving style & frame containment and blocking locked frames", () => {
    const doc = createBlankBoard("b_split", "Split");
    doc.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 900, height: 500 },
        data: { title: "Arch", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
      },
      {
        id: "a",
        kind: "uml.service",
        parentId: "f1",
        position: { x: 40, y: 120 },
        size: { width: 180, height: 80 },
        data: { title: "Ingress", accentColor: "#2563EB" },
      },
      {
        id: "b",
        kind: "uml.service",
        parentId: "f1",
        position: { x: 520, y: 120 },
        size: { width: 180, height: 80 },
        data: { title: "DB", accentColor: "#2563EB" },
      },
    );
    doc.edges.push({
      id: "e_ab",
      source: "a",
      target: "b",
      sourcePort: "right",
      targetPort: "left",
      label: "HTTPS",
      style: "step",
      arrowStart: "dot",
      arrowEnd: "open",
      strokeStyle: "dashed",
      strokeWidth: 3,
      color: "#059669",
      animated: true,
    });

    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;
    const res = insertNodeOnEdge(
      doc,
      "e_ab",
      (id, pos) => ({
        id,
        kind: "uml.service",
        position: pos,
        size: { width: 180, height: 80 },
        data: { title: "Middleware", accentColor: "#2563EB" },
      }),
      makeId,
    );

    assert.equal(res.ok, true);
    if (res.ok) {
      const mid = res.doc.nodes.find((n) => n.id === res.createdNodeId);
      assert.ok(mid);
      assert.equal(mid.parentId, "f1");
      assert.equal(res.doc.edges.length, 2);
      const [e1, e2] = res.doc.edges;
      assert.equal(e1.source, "a");
      assert.equal(e1.target, mid.id);
      assert.equal(e1.label, "HTTPS");
      assert.equal(e1.arrowStart, "dot");
      assert.equal(e1.color, "#059669");
      assert.equal(e2.source, mid.id);
      assert.equal(e2.target, "b");
      assert.equal(e2.arrowEnd, "open");
      assert.equal(e2.strokeStyle, "dashed");
      assert.equal(e2.animated, true);
    }

    // Locked frame blocks insertion
    const lockedDoc = structuredClone(doc);
    lockedDoc.nodes[0].locked = true;
    const blocked = insertNodeOnEdge(
      lockedDoc,
      "e_ab",
      (id, pos) => ({
        id,
        kind: "uml.service",
        position: pos,
        size: { width: 180, height: 80 },
        data: { title: "Blocked", accentColor: "#2563EB" },
      }),
      makeId,
    );
    assert.equal(blocked.ok, false);
  });
});
