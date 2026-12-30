import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBoardOutline } from "../../src/shared/agentCatalog.js";
import { lintBoard } from "../../src/shared/boardLint.js";
import { mergeBoardBranches } from "../../src/shared/branchMerge.js";
import { createDetailFrameForNode, deleteNode } from "../../src/shared/commands.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import { validateBoardDocument, type BoardDocument } from "../../src/shared/schema.js";

function makeBaseDoc(): BoardDocument {
  return {
    schemaVersion: 2,
    id: "b_c4_test",
    title: "C4 Drill-Down Test",
    viewport: { x: 0, y: 0, zoom: 1 },
    nodes: [
      {
        id: "f_00",
        kind: "frame",
        position: { x: 40, y: 40 },
        size: { width: 720, height: 340 },
        data: {
          title: "00 · System Overview",
          description: "C4 L1/L2 overview frame covering user ingress and API boundary.",
          fill: "#FFFFFF",
          borderColor: "#CBD5E1",
          clipContent: true,
          order: 0,
        },
      },
      {
        id: "u_user",
        parentId: "f_00",
        kind: "uml.actor",
        position: { x: 40, y: 90 },
        size: { width: 176, height: 84 },
        data: { title: "Customer", subtitle: "Web client", accentColor: "#475569" },
      },
      {
        id: "u_api",
        parentId: "f_00",
        kind: "uml.service",
        position: { x: 320, y: 86 },
        size: { width: 210, height: 92 },
        data: {
          title: "Auth API",
          subtitle: "JWT / OAuth",
          accentColor: "#2563EB",
          body: "Endpoints: /api/auth/{login,refresh}. Enforces strict cookie scoping.",
          insideItems: ["JWT Verify", "Rate Limit", "CORS"],
        },
      },
      {
        id: "c_note",
        parentId: "f_00",
        kind: "card",
        position: { x: 40, y: 204 },
        size: { width: 220, height: 112 },
        data: {
          title: "Rollout Plan",
          body: "Track migration notes.",
          status: "in_progress",
          insideItems: ["Canary 10%", "Rollback Gate"],
        },
      },
    ],
    edges: [
      {
        id: "e_login",
        source: "u_user",
        sourcePort: "right",
        target: "u_api",
        targetPort: "left",
        style: "orthogonal",
        arrowEnd: "arrow",
        label: "HTTPS JSON",
      },
    ],
  };
}

describe("Hybrid C4 Drill-Down & Node Quick-Peek", () => {
  it("validates optional targetFrameId and insideItems on uml.* and card nodes", () => {
    const doc = makeBaseDoc();
    (doc.nodes[2]!.data as Record<string, unknown>).targetFrameId = "f_01";
    const ok = validateBoardDocument(doc);
    assert.equal(ok.ok, true);

    const tooMany = structuredClone(doc);
    (tooMany.nodes[2]!.data as Record<string, unknown>).insideItems = Array.from(
      { length: 21 },
      (_, i) => `mod-${i}`,
    );
    const bad = validateBoardDocument(tooMany);
    assert.equal(bad.ok, false);
  });

  it("scaffolds a 100%-depth C4 detail frame (Choice 2A) via createDetailFrameForNode", () => {
    const base = makeBaseDoc();
    const res = createDetailFrameForNode(base, "u_api", {
      frameId: "f_01",
      actorId: "n_actor_1",
      serviceId: "n_svc_1",
      calloutId: "n_adr_1",
      edgeId: "e_req_1",
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.createdFrameId, "f_01");

    const api = res.doc.nodes.find((n) => n.id === "u_api");
    assert.equal((api?.data as { targetFrameId?: string }).targetFrameId, "f_01");

    const newFrame = res.doc.nodes.find((n) => n.id === "f_01");
    assert.equal(newFrame?.kind, "frame");
    assert.equal((newFrame?.data as { title: string }).title, "01 · Auth API Internals");

    const valid = validateBoardDocument(res.doc);
    assert.equal(valid.ok, true);

    const lint = lintBoard(res.doc);
    assert.equal(lint.summary.depthScore, 100);
    assert.equal(lint.summary.warnings, 0);
    assert.equal(lint.summary.recommendations, 0);
  });

  it("links and unlinks target frames atomically in applyPatchOperations and rejects self-links", () => {
    const base = makeBaseDoc();
    const linked = applyPatchOperations(base, [
      {
        op: "addFrame",
        ref: "f_detail",
        title: "01 · Auth Internals",
        description: "Detail frame covering JWT middleware and token revocation.",
      },
      {
        op: "addNode",
        ref: "svc_mid",
        parentRefOrId: "f_detail",
        kind: "uml.service",
        data: {
          title: "Token Verifier",
          subtitle: "HS256 / JWKS",
          body: "Validates signature, iss, aud, and revocation key cache.",
        },
      },
      {
        op: "updateNode",
        nodeId: "u_api",
        dataPatch: { insideItems: ["Token Verifier", "Session Cache"] },
        targetFrameRefOrId: "f_detail",
      },
    ]);
    assert.equal(linked.ok, true);
    if (!linked.ok) return;
    const fDetailId = linked.refMap.f_detail!;
    const uApi = linked.doc.nodes.find((n) => n.id === "u_api");
    assert.equal((uApi?.data as { targetFrameId?: string }).targetFrameId, fDetailId);

    const unlinked = applyPatchOperations(linked.doc, [
      { op: "updateNode", nodeId: "u_api", dataPatch: {}, targetFrameRefOrId: null },
    ]);
    assert.equal(unlinked.ok, true);
    if (!unlinked.ok) return;
    assert.equal(
      (unlinked.doc.nodes.find((n) => n.id === "u_api")?.data as { targetFrameId?: string })
        .targetFrameId,
      undefined,
    );

    const selfLink = applyPatchOperations(base, [
      { op: "updateNode", nodeId: "u_api", dataPatch: {}, targetFrameRefOrId: "f_00" },
    ]);
    assert.equal(selfLink.ok, false);

    const badKind = applyPatchOperations(base, [
      { op: "updateNode", nodeId: "u_api", dataPatch: {}, targetFrameRefOrId: "u_user" },
    ]);
    assert.equal(badKind.ok, false);
  });

  it("clears unlocked targetFrameId on frame delete and flags locked/broken links in lintBoard", () => {
    const base = makeBaseDoc();
    const res = createDetailFrameForNode(base, "u_api", { frameId: "f_01" });
    assert.equal(res.ok, true);
    if (!res.ok) return;

    // Also link card (unlocked) and test frame deletion cleans both
    const withCard = structuredClone(res.doc);
    const card = withCard.nodes.find((n) => n.id === "c_note")!;
    (card.data as { targetFrameId?: string }).targetFrameId = "f_01";
    card.locked = true;

    const deleted = deleteNode(withCard, "f_01");
    assert.equal(deleted.ok, true);
    if (!deleted.ok) return;
    // Unlocked UML node cleared
    assert.equal(
      (deleted.doc.nodes.find((n) => n.id === "u_api")?.data as { targetFrameId?: string })
        .targetFrameId,
      undefined,
    );
    // Locked card preserved and flagged by lintBoard
    assert.equal(
      (deleted.doc.nodes.find((n) => n.id === "c_note")?.data as { targetFrameId?: string })
        .targetFrameId,
      "f_01",
    );
    const lint = lintBoard(deleted.doc);
    const broken = lint.issues.find((i) => i.code === "BROKEN_DRILLDOWN_TARGET");
    assert.ok(broken);
    assert.equal(broken.severity, "warning");
    assert.deepEqual(broken.nodeIds, ["c_note"]);
    assert.equal(broken.quickFix, undefined); // locked node has no automatic quickFix

    // Unlocked broken link gets clear-broken-drilldown quickFix
    const unlockedDoc = structuredClone(deleted.doc);
    unlockedDoc.nodes.find((n) => n.id === "c_note")!.locked = false;
    const unlockedBroken = lintBoard(unlockedDoc).issues.find(
      (i) => i.code === "BROKEN_DRILLDOWN_TARGET",
    );
    assert.equal(unlockedBroken?.quickFix?.kind, "clear-broken-drilldown");
  });

  it("exposes targetFrameId & insideItems in outline, Markdown export, and 3-way merge conflicts", () => {
    const base = makeBaseDoc();
    const scaffolded = createDetailFrameForNode(base, "u_api", { frameId: "f_01" });
    assert.equal(scaffolded.ok, true);
    if (!scaffolded.ok) return;

    const outline = buildBoardOutline(scaffolded.doc, { version: 2 });
    const apiOutline = outline.frames[0]!.children.find((c) => c.id === "u_api");
    assert.equal(apiOutline?.targetFrameId, "f_01");
    assert.deepEqual(apiOutline?.insideItems, ["JWT Verify", "Rate Limit", "CORS"]);

    const md = exportBoardToMarkdown(scaffolded.doc, { version: 2 });
    assert.match(md, /Drill-Down: \*\*02 · 01 · Auth API Internals\*\* \(`f_01`\)/);
    assert.match(md, /Inside: JWT Verify, Rate Limit, CORS/);

    // 3-way merge conflict on targetFrameId
    const secondFrame = createDetailFrameForNode(scaffolded.doc, "c_note", { frameId: "f_02" });
    assert.equal(secondFrame.ok, true);
    if (!secondFrame.ok) return;
    const ours = structuredClone(secondFrame.doc);
    const theirs = structuredClone(secondFrame.doc);
    (ours.nodes.find((n) => n.id === "u_api")!.data as { targetFrameId?: string }).targetFrameId =
      "f_01";
    (theirs.nodes.find((n) => n.id === "u_api")!.data as { targetFrameId?: string }).targetFrameId =
      "f_02";
    const baseFork = structuredClone(secondFrame.doc);
    delete (baseFork.nodes.find((n) => n.id === "u_api")!.data as { targetFrameId?: string })
      .targetFrameId;

    const preview = mergeBoardBranches(baseFork, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "agent/c4",
    });
    assert.equal(preview.clean, false);
    assert.ok(preview.conflicts.some((c) => c.fields.includes("data.targetFrameId")));
  });
});
