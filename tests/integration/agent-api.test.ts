import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Hono } from "hono";
import type { BoardDatabase } from "../../src/server/db.js";
import { createApp } from "../../src/server/index.js";

describe("AI agent API endpoints: /outline and /patches/validate", () => {
  let app: Hono;
  let db: BoardDatabase;

  beforeEach(() => {
    const created = createApp({ dbPath: ":memory:", staticDir: "/nonexistent-static" });
    app = created.app;
    db = created.db;
  });

  afterEach(() => {
    db.close();
  });

  it("validates patches read-only without mutating the board or creating proposals, and serves compact outline", async () => {
    const cRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Agent Outline Test" }),
    });
    const board = (await cRes.json()) as { id: string; version: number };

    // Dry-run valid rich cloud + preset patch
    const valRes = await app.request(`/api/boards/${board.id}/patches/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        baseVersion: board.version,
        ops: [
          { op: "addFrame", ref: "f1", title: "Cloud Flow" },
          {
            op: "addNode",
            ref: "api",
            parentRefOrId: "f1",
            kind: "uml.service",
            cloudServiceKey: "gcp:cloud-run",
            data: { title: "Gateway" },
          },
          {
            op: "addNode",
            ref: "db",
            parentRefOrId: "f1",
            kind: "uml.database",
            cloudServiceKey: "aws:rds",
            data: {},
          },
          {
            op: "connect",
            sourceRefOrId: "api",
            sourcePort: "right",
            targetRefOrId: "db",
            targetPort: "left",
            preset: "db-storage",
            label: "SQL",
          },
        ],
      }),
    });
    assert.equal(valRes.status, 200);
    const valBody = (await valRes.json()) as {
      valid: boolean;
      currentVersion: number;
      baseVersionMatch: boolean;
      impact: { addedFrames: number; addedNodes: number; addedEdges: number };
      warnings: string[];
    };
    assert.equal(valBody.valid, true);
    assert.equal(valBody.currentVersion, 1);
    assert.equal(valBody.baseVersionMatch, true);
    assert.equal(valBody.impact.addedFrames, 1);
    assert.equal(valBody.impact.addedNodes, 2);
    assert.equal(valBody.impact.addedEdges, 1);
    assert.equal(valBody.warnings.length, 0);

    // Confirm zero DB mutation and zero proposals created
    const outlineRes = await app.request(`/api/boards/${board.id}/outline`);
    assert.equal(outlineRes.status, 200);
    const outline = (await outlineRes.json()) as {
      version: number;
      counts: { frames: number; nodes: number; edges: number; pendingProposals: number };
    };
    assert.equal(outline.version, 1);
    assert.equal(outline.counts.frames, 0);
    assert.equal(outline.counts.pendingProposals, 0);

    // Mismatched baseVersion emits a warning without rejecting valid ops
    const staleVal = await app.request(`/api/boards/${board.id}/patches/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        baseVersion: 99,
        ops: [{ op: "addFrame", ref: "f2", title: "Stale Check" }],
      }),
    });
    const staleBody = (await staleVal.json()) as { valid: boolean; baseVersionMatch: boolean; warnings: string[] };
    assert.equal(staleBody.valid, true);
    assert.equal(staleBody.baseVersionMatch, false);
    assert.equal(staleBody.warnings.length, 1);

    // Unknown cloudServiceKey fails cleanly with valid: false
    const badVal = await app.request(`/api/boards/${board.id}/patches/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ops: [{ op: "addNode", ref: "x", kind: "uml.service", cloudServiceKey: "gcp:missing", data: {} }],
      }),
    });
    assert.equal(badVal.status, 200);
    const badBody = (await badVal.json()) as { valid: boolean; error: string };
    assert.equal(badBody.valid, false);
    assert.equal(badBody.error, "PATCH_FAILED");
  });

  it("serves 4 starter templates + 8 System Design blueprints and imports a blueprint at 100% depth", async () => {
    const listRes = await app.request("/api/templates");
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      templates: Array<{ key: string }>;
      blueprints: Array<{ key: string; title: string }>;
    };
    assert.equal(listBody.templates.length, 4);
    assert.equal(listBody.blueprints.length, 8);
    assert.ok(listBody.blueprints.some((b) => b.key === "sys-cache-design"));

    const impRes = await app.request("/api/templates/sys-cache-design/import", {
      method: "POST",
    });
    assert.equal(impRes.status, 201);
    const created = (await impRes.json()) as { id: string; document: { title: string } };
    assert.ok(created.id);
    assert.match(created.document.title, /Cache Strategy/i);

    const lintRes = await app.request(`/api/boards/${created.id}/lint?lens=engineering`);
    assert.equal(lintRes.status, 200);
    const lintBody = (await lintRes.json()) as {
      summary: { depthScore: number; warnings: number; recommendations: number };
    };
    assert.equal(lintBody.summary.depthScore, 100);
    assert.equal(lintBody.summary.warnings, 0);
    assert.equal(lintBody.summary.recommendations, 0);
  });
});
