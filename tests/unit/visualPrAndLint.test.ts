import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoardOutline } from "../../src/shared/agentCatalog.js";
import {
  BOARD_LENS_IDS,
  getRoleLensMeta,
  getSpecTemplatesForLens,
  lintBoard,
  TECHNICAL_SPEC_TEMPLATES,
} from "../../src/shared/boardLint.js";
import { mergeBoardBranches } from "../../src/shared/branchMerge.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import {
  computeProposalVisualDiff,
  extractProposalFrameSummaries,
} from "../../src/shared/proposalDiff.js";
import { createBlankBoard } from "../../src/shared/schema.js";

describe("Architecture & Technical-Depth Lint (zero-LLM)", () => {
  it("flags layout, architecture, and technical-depth gaps and raises depthScore once detailed specs are added", () => {
    const doc = createBlankBoard("b_lint", "Lint Test");
    doc.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 420, height: 240 },
        data: {
          title: "Core API",
          order: 0,
          fill: "#FFFFFF",
          borderColor: "#CBD5E1",
          clipContent: true,
        },
      },
      {
        id: "actor1",
        kind: "uml.actor",
        parentId: "f1",
        position: { x: 20, y: 60 },
        size: { width: 160, height: 84 },
        data: { title: "User", accentColor: "#475569" },
      },
      {
        id: "db1",
        kind: "uml.database",
        parentId: "f1",
        position: { x: 140, y: 80 }, // overlaps actor1 by 40x64
        size: { width: 160, height: 84 },
        data: { title: "Postgres", accentColor: "#059669" },
      },
      {
        id: "svc_clip",
        kind: "uml.service",
        parentId: "f1",
        position: { x: 350, y: 60 }, // extends past 420px frame width
        size: { width: 180, height: 84 },
        data: { title: "Billing", accentColor: "#2563EB" },
      },
      {
        id: "svc_extra",
        kind: "uml.service",
        parentId: "f1",
        position: { x: 20, y: 150 },
        size: { width: 160, height: 70 },
        data: { title: "Auth", accentColor: "#2563EB" },
      },
      {
        id: "db2",
        kind: "uml.database",
        parentId: "f1",
        position: { x: 200, y: 150 },
        size: { width: 160, height: 70 },
        data: { title: "Redis", accentColor: "#DC2626" },
      },
    );
    doc.edges.push({
      id: "e1",
      source: "actor1",
      sourcePort: "right",
      target: "db1",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    });

    const before = lintBoard(doc);
    const codes = new Set(before.issues.map((i) => i.code));
    assert.ok(codes.has("NODE_OVERLAP"), "Expected NODE_OVERLAP");
    assert.ok(codes.has("CLIPPED_IN_FRAME"), "Expected CLIPPED_IN_FRAME");
    assert.ok(codes.has("ACTOR_DIRECT_TO_DB"), "Expected ACTOR_DIRECT_TO_DB");
    assert.ok(codes.has("UNLABELED_EDGE"), "Expected UNLABELED_EDGE");
    assert.ok(codes.has("MISSING_FRAME_DESCRIPTION"), "Expected MISSING_FRAME_DESCRIPTION");
    assert.ok(codes.has("THIN_TECHNICAL_DETAIL"), "Expected THIN_TECHNICAL_DETAIL");
    assert.ok(codes.has("MISSING_SUBTITLE_CONTRACT"), "Expected MISSING_SUBTITLE_CONTRACT");
    assert.ok(codes.has("MISSING_ADR_OR_FAILURE_NOTE"), "Expected MISSING_ADR_OR_FAILURE_NOTE");
    assert.equal(before.summary.depthScore, 0);

    // Enrich frame description, UML subtitle/body, and edge label
    const rich = structuredClone(doc);
    (rich.nodes[0].data as { description?: string }).description = TECHNICAL_SPEC_TEMPLATES.frame;
    for (const n of rich.nodes) {
      if (n.kind === "uml.service" || n.kind === "uml.database") {
        (n.data as { subtitle?: string; body?: string }).subtitle = "FastAPI · TLS 1.3";
        (n.data as { body?: string }).body = TECHNICAL_SPEC_TEMPLATES[n.kind];
      }
    }
    rich.edges[0].label = "HTTPS JSON · JWT";
    const after = lintBoard(rich);
    assert.equal(after.summary.depthScore, 100);
    assert.equal(after.issues.some((i) => i.code === "UNLABELED_EDGE"), false);
    assert.equal(after.issues.some((i) => i.code === "MISSING_FRAME_DESCRIPTION"), false);
    assert.equal(after.issues.some((i) => i.code === "THIN_TECHNICAL_DETAIL"), false);
  });
});

describe("Visual PR Proposal Diff Engine & Deep Markdown Export", () => {
  it("computes added/modified/deleted node & edge diffs, lint delta, cherry-pick exclusions, and missing-ref errors", () => {
    const base = createBlankBoard("b_vpr", "Visual PR Test");
    base.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 900, height: 500 },
        data: { title: "Backend", order: 0, fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true },
      },
      {
        id: "api",
        kind: "uml.service",
        parentId: "f1",
        position: { x: 40, y: 100 },
        size: { width: 200, height: 96 },
        data: { title: "Orders API", subtitle: "HTTP", accentColor: "#2563EB" },
      },
      {
        id: "old_svc",
        kind: "uml.service",
        parentId: "f1",
        position: { x: 40, y: 260 },
        size: { width: 200, height: 96 },
        data: { title: "Legacy Job", accentColor: "#64748B" },
      },
    );

    const ops = [
      {
        op: "updateNode",
        nodeId: "f1",
        dataPatch: {
          description: "Scope: Order intake & idempotency\nSLA: p95 < 150ms\nSource: services/orders/",
        },
      },
      {
        op: "updateNode",
        nodeId: "api",
        dataPatch: {
          title: "Orders API v2",
          subtitle: "FastAPI · Idempotency-Key",
          body: "Endpoints: POST /orders\nAuth: Bearer JWT (orders:write)\nRetries: 3x exp backoff",
        },
      },
      {
        op: "addNode",
        ref: "db",
        parentRefOrId: "f1",
        kind: "uml.database",
        position: { x: 340, y: 100 },
        size: { width: 200, height: 96 },
        cloudServiceKey: "gcp:cloud-sql",
        data: {
          title: "Orders DB",
          body: "Engine: Postgres 16\nIndexes: orders(idempotency_key UNIQUE)\nBackup: Daily PITR",
        },
      },
      {
        op: "connect",
        ref: "e_sql",
        sourceRefOrId: "api",
        sourcePort: "right",
        targetRefOrId: "db",
        targetPort: "left",
        label: "SQLAlchemy · Tx",
        preset: "db-storage",
      },
      { op: "deleteNode", nodeId: "old_svc" },
    ];

    const diff = computeProposalVisualDiff(base, ops);
    assert.equal(diff.ok, true);
    if (!diff.ok) return;

    assert.equal(diff.counts.addedNodes, 1);
    assert.equal(diff.counts.modifiedNodes, 2); // f1 + api
    assert.equal(diff.counts.deletedNodes, 1); // old_svc
    assert.equal(diff.counts.addedEdges, 1);

    // Frames always sorted before children in compositeNodes
    assert.equal(diff.compositeNodes[0].node.kind, "frame");
    const apiDiff = diff.nodeDiffsById.get("api");
    assert.ok(apiDiff);
    assert.equal(apiDiff.status, "modified");
    assert.ok(apiDiff.fieldChanges.some((fc) => fc.field === "title" && fc.before === "Orders API" && fc.after === "Orders API v2"));
    assert.ok(apiDiff.fieldChanges.some((fc) => fc.field === "body" && fc.after.includes("POST /orders")));
    assert.ok(diff.lintAfter.summary.depthScore > diff.lintBefore.summary.depthScore);

    // Excluding deleteNode keeps old_svc
    const cherry = computeProposalVisualDiff(base, ops, { excludedOpIndices: new Set([4]) });
    assert.equal(cherry.ok, true);
    if (cherry.ok) assert.equal(cherry.counts.deletedNodes, 0);

    // Excluding addNode("db") while keeping connect(... -> "db") fails loudly with patch error
    const broken = computeProposalVisualDiff(base, ops, { excludedOpIndices: new Set([2]) });
    assert.equal(broken.ok, false);
  });

  it("supports addFrame.description in patches and renders description + UML body in Markdown export", () => {
    const base = createBlankBoard("b_md", "Deep Spec Export");
    const res = applyPatchOperations(base, [
      {
        op: "addFrame",
        ref: "f1",
        title: "Payment Plane",
        description: "Scope: Stripe charge lifecycle\nSource: backend/payments/",
      },
      {
        op: "addNode",
        ref: "pay",
        parentRefOrId: "f1",
        kind: "uml.service",
        data: {
          title: "Payment Service",
          subtitle: "HTTPS · Webhook HMAC",
          body: "Endpoints: POST /charges\nIdempotency: Stripe-Idempotency-Key",
          accentColor: "#2563EB",
        },
      },
    ]);
    assert.equal(res.ok, true);
    if (!res.ok) return;

    const md = exportBoardToMarkdown(res.doc, { version: 2 });
    assert.match(md, /> Scope: Stripe charge lifecycle/);
    assert.match(md, /> Source: backend\/payments\//);
    assert.match(md, /Endpoints: POST \/charges/);
    assert.match(md, /Idempotency: Stripe-Idempotency-Key/);
  });

  it("supports all 5 Multi-Role Depth Lenses (CTO/CEO/CFO/CMO/COO), suppresses actor->DB on non-engineering, 3-way merges metadata.lens, and exposes lens in outline", () => {
    const base = createBlankBoard("b_lens", "GTM & Ledger Plan");
    base.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 640, height: 320 },
        data: { title: "Funnel", order: 0, fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true },
      },
      {
        id: "a1",
        kind: "uml.actor",
        parentId: "f1",
        position: { x: 30, y: 80 },
        size: { width: 160, height: 80 },
        data: { title: "Buyer", subtitle: "ICP", accentColor: "#DB2777" },
      },
      {
        id: "d1",
        kind: "uml.database",
        parentId: "f1",
        position: { x: 300, y: 80 },
        size: { width: 180, height: 80 },
        data: { title: "CRM Ledger", subtitle: "", accentColor: "#059669" },
      },
    );
    base.edges.push({
      id: "e1",
      source: "a1",
      sourcePort: "right",
      target: "d1",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
      label: "lead + UTM",
    });

    // Engineering lens flags ACTOR_DIRECT_TO_DB warning.
    const engReport = lintBoard(base, "engineering");
    assert.equal(engReport.summary.lens, "engineering");
    assert.ok(engReport.issues.some((i) => i.code === "ACTOR_DIRECT_TO_DB"));

    // All 4 non-engineering lenses suppress ACTOR_DIRECT_TO_DB and use role-specific guidance/templates.
    for (const lens of BOARD_LENS_IDS) {
      const meta = getRoleLensMeta(lens);
      const tpls = getSpecTemplatesForLens(lens);
      assert.ok(tpls.frame.length > 20);
      assert.ok(tpls["uml.service"].length > 20);
      assert.ok(meta.roleCode.length >= 3);
      if (lens !== "engineering") {
        const rep = lintBoard(base, lens);
        assert.equal(rep.summary.lens, lens);
        assert.equal(rep.issues.some((i) => i.code === "ACTOR_DIRECT_TO_DB"), false);
        const frameIss = rep.issues.find((i) => i.code === "MISSING_FRAME_DESCRIPTION");
        assert.ok(frameIss?.message.includes(meta.roleCode));
      }
    }

    // buildBoardOutline exposes lens cleanly.
    const financeDoc = { ...structuredClone(base), metadata: { lens: "finance" as const } };
    const outline = buildBoardOutline(financeDoc, { version: 3 });
    assert.equal(outline.lens, "finance");
    assert.equal(outline.lintSummary.lens, "finance");

    // 3-way merge adopts theirs metadata.lens when ours is unchanged.
    const merged = mergeBoardBranches(base, base, financeDoc, {
      targetBranch: "main",
      sourceBranch: "feat/cfo",
    });
    assert.equal(merged.clean, true);
    assert.equal(merged.mergedDoc?.metadata?.lens, "finance");
  });

  it("extractProposalFrameSummaries returns real human frame titles, before/after splits, composite overlay, and stale fallback titles", () => {
    const empty = createBlankBoard("b_pi_sum", "Empty Pi Board");
    const addOps = [
      { op: "addFrame", ref: "f0", title: "00 · System overview & tech stack" },
      { op: "addNode", ref: "n1", parentRefOrId: "f0", kind: "uml.service", data: { title: "n8n Queue" } },
      { op: "addNode", ref: "n2", parentRefOrId: "f0", kind: "uml.service", data: { title: "Waypoint API" } },
      { op: "connect", sourceRefOrId: "n1", sourcePort: "right", targetRefOrId: "n2", targetPort: "left", label: "Webhook" },
      { op: "addFrame", ref: "f1", title: "01 · Private access" },
      { op: "addNode", ref: "n3", parentRefOrId: "f1", kind: "uml.actor", data: { title: "Tailscale Peer" } },
    ];
    const diff = computeProposalVisualDiff(empty, addOps);
    assert.equal(diff.ok, true);
    const liveSummaries = extractProposalFrameSummaries(empty, diff, addOps, ["frame_srv1", "frame_srv2"]);
    assert.equal(liveSummaries.length, 2);
    assert.equal(liveSummaries[0].title, "00 · System overview & tech stack");
    assert.equal(liveSummaries[0].status, "added");
    assert.equal(liveSummaries[0].beforeNodes.length, 0);
    assert.equal(liveSummaries[0].afterNodes.length, 2);
    assert.equal(liveSummaries[0].afterEdges.length, 1);
    assert.equal(liveSummaries[0].addedCount, 3);
    assert.equal(liveSummaries[1].title, "01 · Private access");

    // Stale / null diff fallback uses addFrame titles from ops instead of raw `frame_xxxx` IDs.
    const fallback = extractProposalFrameSummaries(empty, null, addOps, ["frame_e8c42c2f3e", "frame_fb6626048f"]);
    assert.equal(fallback[0].title, "00 · System overview & tech stack");
    assert.equal(fallback[1].title, "01 · Private access");
    assert.equal(fallback[0].isHistoricalFallback, true);
    assert.equal(fallback.some((s) => s.title.startsWith("frame_")), false);

    // Modified + deleted node inside existing frame keeps compositeNodes union.
    if (!diff.ok) return;
    const baseWithFrame = diff.previewDoc;
    const editOps = [
      { op: "updateNode", nodeId: baseWithFrame.nodes.find((n) => n.kind === "uml.service")!.id, dataPatch: { title: "n8n Worker Pool" } },
      { op: "deleteNode", nodeId: baseWithFrame.nodes.find((n) => n.kind === "uml.actor")!.id },
    ];
    const editDiff = computeProposalVisualDiff(baseWithFrame, editOps);
    assert.equal(editDiff.ok, true);
    const editSummaries = extractProposalFrameSummaries(baseWithFrame, editDiff, editOps, []);
    assert.equal(editSummaries.length, 2);
    assert.equal(editSummaries[0].status, "modified");
    assert.equal(editSummaries[0].modifiedCount, 1);
    assert.equal(editSummaries[1].deletedCount, 1);
    assert.equal(editSummaries[1].afterNodes.length, 0);
    assert.equal(editSummaries[1].compositeNodes.length, 1);
  });
});
