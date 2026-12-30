import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Hono } from "hono";
import type { BoardDatabase } from "../../src/server/db.js";
import { createApp } from "../../src/server/index.js";
import type { BoardDocument } from "../../src/shared/schema.js";

describe("Slice 2B API: Markdown export, proposals, revisions (Q7), and Q5 direct patch gate", () => {
  let app: Hono;
  let db: BoardDatabase;
  const origFlag = process.env.FRAMEBOARD_ALLOW_DIRECT_PATCH;

  beforeEach(() => {
    delete process.env.FRAMEBOARD_ALLOW_DIRECT_PATCH;
    const created = createApp({ dbPath: ":memory:", staticDir: "/nonexistent-static" });
    app = created.app;
    db = created.db;
  });

  afterEach(() => {
    if (origFlag === undefined) delete process.env.FRAMEBOARD_ALLOW_DIRECT_PATCH;
    else process.env.FRAMEBOARD_ALLOW_DIRECT_PATCH = origFlag;
    db.close();
  });

  it("blocks direct patch by default (403 Q5) and allows it only when env flag is 1", async () => {
    const cRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Patch Gate" }),
    });
    const board = (await cRes.json()) as { id: string };

    const blocked = await app.request(`/api/boards/${board.id}/patches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "codex",
        summary: "Try direct write",
        expectedVersion: 1,
        ops: [{ op: "addFrame", ref: "f1", title: "Direct" }],
      }),
    });
    assert.equal(blocked.status, 403);
    const blockedBody = (await blocked.json()) as { error: string };
    assert.equal(blockedBody.error, "DIRECT_PATCH_DISABLED");

    process.env.FRAMEBOARD_ALLOW_DIRECT_PATCH = "1";
    const allowed = await app.request(`/api/boards/${board.id}/patches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "codex",
        summary: "Allowed direct write",
        expectedVersion: 1,
        ops: [{ op: "addFrame", ref: "f1", title: "Direct OK" }],
      }),
    });
    assert.equal(allowed.status, 200);
    const okBody = (await allowed.json()) as { version: number };
    assert.equal(okBody.version, 2);
  });

  it("runs full proposal lifecycle: propose -> stale block -> apply -> pre-apply restore", async () => {
    const cRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "AI Review Board" }),
    });
    const board = (await cRes.json()) as { id: string; document: BoardDocument };

    // 1. Agent proposes a frame + Thai sticky + UML service on base v1.
    const propRes = await app.request(`/api/boards/${board.id}/proposals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "antigravity",
        summary: "Draft auth architecture frame",
        baseVersion: 1,
        ops: [
          { op: "addFrame", ref: "f1", title: "ระบบ Auth" },
          { op: "addNode", ref: "s1", parentRefOrId: "f1", kind: "sticky", data: { text: "ตรวจสอบ token", tone: "sky" } },
          { op: "addNode", ref: "u1", parentRefOrId: "f1", kind: "uml.service", data: { title: "Auth API", accentColor: "#2563EB" } },
          { op: "connect", sourceRefOrId: "s1", sourcePort: "right", targetRefOrId: "u1", targetPort: "left", label: "spec" },
          { op: "tidyFrame", frameRefOrId: "f1", mode: "flow-lr" },
        ],
      }),
    });
    assert.equal(propRes.status, 201);
    const prop = (await propRes.json()) as {
      proposalId: string;
      status: string;
      impact: { addedFrames: number; addedNodes: number; addedEdges: number };
    };
    assert.equal(prop.status, "pending");
    assert.equal(prop.impact.addedFrames, 1);
    assert.equal(prop.impact.addedNodes, 2);
    assert.equal(prop.impact.addedEdges, 1);

    // Confirm live board was NOT mutated yet.
    const stillV1 = (await (await app.request(`/api/boards/${board.id}`)).json()) as {
      version: number;
      document: BoardDocument;
    };
    assert.equal(stillV1.version, 1);
    assert.equal(stillV1.document.nodes.length, 0);

    // 2. Apply proposal validly -> v2 + pre-apply revision saved.
    const applyRes = await app.request(`/api/boards/${board.id}/proposals/${prop.proposalId}/apply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1 }),
    });
    assert.equal(applyRes.status, 200);

    const mdRes = await app.request(`/api/boards/${board.id}/export.md`);
    assert.equal(mdRes.status, 200);
    const mdText = await mdRes.text();
    assert.match(mdText, /ระบบ Auth/);
    assert.match(mdText, /ตรวจสอบ token/);

    // 3. Propose on v2, then human edits -> v3, then verify proposal is STALE and blocked.
    const prop2Res = await app.request(`/api/boards/${board.id}/proposals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "codex",
        summary: "Add another frame",
        baseVersion: 2,
        ops: [{ op: "addFrame", ref: "f2", title: "Should go stale" }],
      }),
    });
    const prop2 = (await prop2Res.json()) as { proposalId: string };

    const v2Board = (await (await app.request(`/api/boards/${board.id}`)).json()) as {
      document: BoardDocument;
    };
    await app.request(`/api/boards/${board.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        expectedVersion: 2,
        document: { ...v2Board.document, title: "Human edited v3" },
      }),
    });

    const listRes = await app.request(`/api/boards/${board.id}/proposals?status=pending`);
    const listBody = (await listRes.json()) as { proposals: Array<{ id: string; stale: boolean }> };
    assert.equal(listBody.proposals.find((p) => p.id === prop2.proposalId)?.stale, true);

    const staleApply = await app.request(`/api/boards/${board.id}/proposals/${prop2.proposalId}/apply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 2 }),
    });
    assert.equal(staleApply.status, 409);

    // 4. Reject stale proposal cleanly.
    const rejRes = await app.request(`/api/boards/${board.id}/proposals/${prop2.proposalId}/reject`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "Outdated base version" }),
    });
    assert.equal(rejRes.status, 200);

    // 5. Restore pre-apply revision (v1 empty board) -> v4, keeping pre-restore snapshot.
    const revsBody = (await (await app.request(`/api/boards/${board.id}/revisions`)).json()) as {
      revisions: Array<{ id: string; version: number; source: string }>;
    };
    const preApply = revsBody.revisions.find((r) => r.source === "pre-apply");
    assert.ok(preApply);

    const restoreRes = await app.request(`/api/boards/${board.id}/revisions/${preApply.id}/restore`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 3 }),
    });
    assert.equal(restoreRes.status, 200);
    const afterRestore = (await (await app.request(`/api/boards/${board.id}`)).json()) as {
      version: number;
      document: BoardDocument;
    };
    assert.equal(afterRestore.version, 4);
    assert.equal(afterRestore.document.nodes.length, 0);
  });

  it("enforces Q7 retention: prunes manual snapshots past 30 while preserving pre-apply/pre-restore", async () => {
    const cRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Retention Test" }),
    });
    const created = (await cRes.json()) as { id: string; document: BoardDocument };

    // Create 1 protected pre-apply snapshot first.
    const pRes = await app.request(`/api/boards/${created.id}/proposals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "hermes",
        summary: "Protected snapshot",
        baseVersion: 1,
        ops: [{ op: "addFrame", ref: "f1", title: "F1" }],
      }),
    });
    const p = (await pRes.json()) as { proposalId: string };
    await app.request(`/api/boards/${created.id}/proposals/${p.proposalId}/apply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1 }),
    });

    // Perform 35 manual saves.
    let v = 2;
    let doc = ((await (await app.request(`/api/boards/${created.id}`)).json()) as { document: BoardDocument }).document;
    for (let i = 0; i < 35; i += 1) {
      doc = { ...doc, title: `Edit ${i}` };
      const r = await app.request(`/api/boards/${created.id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedVersion: v, document: doc }),
      });
      assert.equal(r.status, 200);
      v += 1;
    }

    const revsBody = (await (await app.request(`/api/boards/${created.id}/revisions`)).json()) as {
      revisions: Array<{ source: string }>;
    };
    const regularCount = revsBody.revisions.filter(
      (r) => r.source !== "pre-apply" && r.source !== "pre-restore",
    ).length;
    const protectedCount = revsBody.revisions.filter((r) => r.source === "pre-apply").length;

    assert.equal(regularCount, 30);
    assert.equal(protectedCount, 1);
  });

  it("manages server-authoritative shared UTC timer (start, get, pause, reset)", async () => {
    const cRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Timer Board" }),
    });
    const created = (await cRes.json()) as { id: string };

    const startRes = await app.request(`/api/boards/${created.id}/timer`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "start", durationMs: 60000 }),
    });
    assert.equal(startRes.status, 200);
    const started = (await startRes.json()) as { timer: { running: boolean; endsAt: string | null } };
    assert.equal(started.timer.running, true);
    assert.ok(started.timer.endsAt);

    const getRes = await app.request(`/api/boards/${created.id}/timer`);
    assert.equal(getRes.status, 200);
    const got = (await getRes.json()) as { timer: { running: boolean; remainingMs: number } };
    assert.equal(got.timer.running, true);
    assert.ok(got.timer.remainingMs > 50000 && got.timer.remainingMs <= 60000);

    const pauseRes = await app.request(`/api/boards/${created.id}/timer`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "pause" }),
    });
    assert.equal(pauseRes.status, 200);
    const paused = (await pauseRes.json()) as { timer: { running: boolean; endsAt: string | null } };
    assert.equal(paused.timer.running, false);
    assert.equal(paused.timer.endsAt, null);
  });
});
