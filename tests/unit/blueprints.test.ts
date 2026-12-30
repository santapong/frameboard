import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { searchAgentCatalog } from "../../src/shared/agentCatalog.js";
import {
  getBlueprintByKey,
  searchBlueprints,
  SYSTEM_DESIGN_BLUEPRINTS,
} from "../../src/shared/blueprints/index.js";
import { lintBoard } from "../../src/shared/boardLint.js";
import { SCHEMA_VERSION, validateBoardDocument, type BoardDocument } from "../../src/shared/schema.js";

describe("v0.6 System Design Blueprints & Domain Lint Guards", () => {
  it("all 8 blueprints pass schema validation and score 100% engineering depth with zero warnings/tips/overlaps", () => {
    assert.equal(SYSTEM_DESIGN_BLUEPRINTS.length, 8);
    for (const bp of SYSTEM_DESIGN_BLUEPRINTS) {
      const doc = bp.buildDocument(`test_${bp.key}`);
      const check = validateBoardDocument(doc);
      assert.equal(check.ok, true, `${bp.key} failed schema: ${!check.ok ? check.details : ""}`);
      const lint = lintBoard(doc, "engineering");
      assert.equal(lint.summary.breakdown.layout, 0, `${bp.key} layout issues: ${JSON.stringify(lint.issues)}`);
      assert.equal(lint.summary.warnings, 0, `${bp.key} warnings: ${JSON.stringify(lint.issues)}`);
      assert.equal(lint.summary.recommendations, 0, `${bp.key} recommendations: ${JSON.stringify(lint.issues)}`);
      assert.equal(lint.summary.depthScore, 100, `${bp.key} depthScore=${lint.summary.depthScore}`);
    }
  });

  it("sys-full-architecture includes a valid C4 targetFrameId link from Frame 00 to Frame 01", () => {
    const bp = getBlueprintByKey("sys-full-architecture");
    assert.ok(bp);
    const doc = bp.buildDocument("b_test_c4");
    const frames = doc.nodes.filter((n) => n.kind === "frame");
    assert.equal(frames.length, 2);
    const linked = doc.nodes.find(
      (n) => n.kind === "uml.service" && (n.data as { targetFrameId?: string }).targetFrameId === frames[1].id,
    );
    assert.ok(linked, "Expected Edge & Control Plane on Frame 00 to link Frame 01");
    assert.ok(((linked.data as { insideItems?: string[] }).insideItems?.length ?? 0) >= 4);
  });

  it("searchAgentCatalog supports section='blueprints' and filters accurately", () => {
    const allRes = searchAgentCatalog({ section: "blueprints" }) as {
      counts: { blueprints: number };
      blueprints: { totalMatches: number; createTool: string; items: Array<{ key: string }> };
    };
    assert.equal(allRes.counts.blueprints, 8);
    assert.equal(allRes.blueprints.totalMatches, 8);
    assert.equal(allRes.blueprints.createTool, "create_board_from_blueprint");

    const cacheRes = searchAgentCatalog({ section: "blueprints", query: "cache" }) as {
      blueprints: { totalMatches: number; items: Array<{ key: string }> };
    };
    assert.ok(cacheRes.blueprints.totalMatches >= 1);
    assert.ok(cacheRes.blueprints.items.some((i) => i.key === "sys-cache-design"));

    const mcpHits = searchBlueprints("mcp");
    assert.ok(mcpHits.some((b) => b.key === "sys-ai-method"));
    const lbHits = searchBlueprints("balancer");
    assert.ok(lbHits.some((b) => b.key === "sys-load-balancer"));
  });

  it("emits non-blocking domain lint tips ONLY when guard keywords are missing", () => {
    const doc: BoardDocument = {
      schemaVersion: SCHEMA_VERSION,
      id: "b_domain_lint",
      title: "Domain Lint Test",
      viewport: { x: 0, y: 0, zoom: 1 },
      metadata: { lens: "engineering" },
      nodes: [
        {
          id: "f1",
          kind: "frame",
          position: { x: 0, y: 0 },
          size: { width: 900, height: 400 },
          data: {
            title: "00 · Guards",
            description: "Scope: Test domain guards for cache, database, and AI agent nodes clearly.",
            fill: "#FFFFFF",
            borderColor: "#CBD5E1",
            clipContent: true,
            order: 0,
          },
        },
        {
          id: "n_cache_bad",
          kind: "uml.service",
          parentId: "f1",
          position: { x: 40, y: 80 },
          size: { width: 180, height: 90 },
          data: {
            title: "Session Cache",
            subtitle: "In-memory lookup",
            accentColor: "#DC2626",
            body: "Stores fast serialized user session objects fetched from the API tier.",
          },
        },
        {
          id: "n_db_bad",
          kind: "uml.database",
          parentId: "f1",
          position: { x: 280, y: 80 },
          size: { width: 180, height: 90 },
          data: {
            title: "Orders Store",
            subtitle: "Primary data",
            accentColor: "#059669",
            body: "Holds all customer orders and fulfillment records permanently for reporting.",
          },
        },
        {
          id: "n_agent_bad",
          kind: "uml.service",
          parentId: "f1",
          position: { x: 520, y: 80 },
          size: { width: 180, height: 90 },
          data: {
            title: "Support AI Agent",
            subtitle: "Autonomous responder",
            accentColor: "#7C3AED",
            body: "Reads incoming customer tickets and generates replies automatically in production.",
          },
        },
        {
          id: "n_gcs_ok",
          kind: "uml.database",
          parentId: "f1",
          position: { x: 280, y: 220 },
          size: { width: 180, height: 90 },
          data: {
            title: "Media & Receipts",
            subtitle: "Cloud Storage · Signed URLs",
            accentColor: "#D97706",
            body: "Holds receipt PDFs and merchant media behind private IAM with short-lived signed URLs.",
          },
        },
      ],
      edges: [
        { id: "e1", source: "n_cache_bad", sourcePort: "right", target: "n_db_bad", targetPort: "left", style: "orthogonal", arrowEnd: "arrow", label: "SQL" },
        { id: "e2", source: "n_agent_bad", sourcePort: "left", target: "n_db_bad", targetPort: "right", style: "orthogonal", arrowEnd: "arrow", label: "Read" },
        { id: "e3", source: "n_db_bad", sourcePort: "bottom", target: "n_gcs_ok", targetPort: "top", style: "orthogonal", arrowEnd: "arrow", label: "Signed URL" },
      ],
    };

    const lint = lintBoard(doc, "engineering");
    const codes = new Set(lint.issues.map((i) => i.code));
    assert.ok(codes.has("CACHE_MISSING_GUARD"));
    assert.ok(codes.has("DB_MISSING_POOL_OR_BACKUP"));
    assert.ok(codes.has("AI_AGENT_MISSING_GUARDRAIL"));
    assert.equal(
      lint.issues.some((i) => i.nodeIds?.includes("n_gcs_ok")),
      false,
      "Object storage buckets should not trigger DB_MISSING_POOL_OR_BACKUP",
    );
    assert.equal(lint.summary.warnings, 0);
    // Depth score formula remains unchanged at 100% since all 4 core depth signals pass.
    assert.equal(lint.summary.depthScore, 100);
  });
});
