import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Hono } from "hono";
import { mergeBoardBranches } from "../../src/shared/branchMerge.js";
import { createBlankBoard } from "../../src/shared/schema.js";
import type { BoardDatabase } from "../../src/server/db.js";
import { createApp } from "../../src/server/index.js";
import type { PresenceHub } from "../../src/server/presence.js";

describe("3-Way Semantic Board Branching & Merge", () => {
  it("auto-merges concurrent non-conflicting edits cleanly", () => {
    const base = createBlankBoard("b_m", "Arch");
    base.nodes.push({
      id: "n1",
      kind: "uml.service",
      position: { x: 0, y: 0 },
      size: { width: 180, height: 80 },
      data: { title: "Auth API", accentColor: "#2563EB" },
    });

    const ours = structuredClone(base);
    (ours.nodes[0].data as { title: string }).title = "Auth API v2";

    const theirs = structuredClone(base);
    theirs.nodes.push({
      id: "n2",
      kind: "uml.database",
      position: { x: 260, y: 0 },
      size: { width: 180, height: 80 },
      data: { title: "Redis Cache", accentColor: "#DC2626" },
    });

    const res = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "develop",
      sourceBranch: "agent/codex",
    });
    assert.equal(res.clean, true);
    assert.equal(res.conflicts.length, 0);
    assert.equal(res.autoMergedCount, 1);
    assert.equal(res.mergedDoc?.nodes.length, 2);
    assert.equal((res.mergedDoc?.nodes.find((n) => n.id === "n1")?.data as { title: string }).title, "Auth API v2");
  });

  it("reports exact semantic conflicts and resolves cleanly with explicit choices", () => {
    const base = createBlankBoard("b_c", "Arch");
    base.nodes.push({
      id: "n1",
      kind: "uml.service",
      position: { x: 0, y: 0 },
      size: { width: 180, height: 80 },
      data: { title: "Auth API", accentColor: "#2563EB" },
    });

    const ours = structuredClone(base);
    (ours.nodes[0].data as { title: string }).title = "Auth (Human X)";

    const theirs = structuredClone(base);
    (theirs.nodes[0].data as { title: string }).title = "Auth (Agent Y)";

    const conflictPreview = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "agent/y",
    });
    assert.equal(conflictPreview.clean, false);
    assert.equal(conflictPreview.conflicts.length, 1);
    assert.equal(conflictPreview.conflicts[0].kind, "node-both-modified");
    assert.deepEqual(conflictPreview.conflicts[0].fields, ["data.title"]);
    assert.match(conflictPreview.agentPrompt, /Auth \(Human X\)/);
    assert.match(conflictPreview.agentPrompt, /Auth \(Agent Y\)/);

    const resolved = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "agent/y",
      resolutions: { "node:n1": "theirs" },
    });
    assert.equal(resolved.clean, true);
    assert.equal((resolved.mergedDoc?.nodes[0].data as { title: string }).title, "Auth (Agent Y)");
  });

  it("detaches surviving child nodes when parent frame is deleted on one branch and orders frames first", () => {
    const base = createBlankBoard("b_orphan", "Orphan Test");
    base.nodes.push({
      id: "f1",
      kind: "frame",
      position: { x: 100, y: 200 },
      size: { width: 600, height: 400 },
      data: { title: "Frame 1", order: 0, fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true },
    });

    // ours deletes f1
    const ours = structuredClone(base);
    ours.nodes = [];

    // theirs adds child n_child inside f1
    const theirs = structuredClone(base);
    theirs.nodes.push({
      id: "n_child",
      kind: "uml.service",
      parentId: "f1",
      position: { x: 40, y: 80 },
      size: { width: 180, height: 80 },
      data: { title: "Worker", accentColor: "#2563EB" },
    });

    const res = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "agent/add-worker",
    });
    assert.equal(res.clean, true);
    assert.equal(res.conflicts.length, 0);
    const child = res.mergedDoc?.nodes.find((n) => n.id === "n_child");
    assert.ok(child);
    assert.equal(child.parentId, undefined);
    assert.deepEqual(child.position, { x: 140, y: 280 });
  });

  it("treats undefined object keys identically to omitted keys during 3-way diff", () => {
    const base = createBlankBoard("b_undef", "Undef");
    base.edges.push({
      id: "e1",
      source: "a",
      sourcePort: "right",
      target: "b",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
    });
    base.nodes.push(
      { id: "a", kind: "uml.service", position: { x: 0, y: 0 }, size: { width: 180, height: 80 }, data: { title: "A", accentColor: "#2563EB" } },
      { id: "b", kind: "uml.service", position: { x: 300, y: 0 }, size: { width: 180, height: 80 }, data: { title: "B", accentColor: "#2563EB" } },
    );

    const ours = structuredClone(base);
    ours.edges[0].label = undefined;
    const theirs = structuredClone(base);
    theirs.edges[0].color = "#059669";

    const res = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "feat/style",
    });
    assert.equal(res.clean, true);
    assert.equal(res.conflicts.length, 0);
    assert.equal(res.mergedDoc?.edges[0].color, "#059669");
  });
});

describe("Branch REST API lifecycle (fork -> edit -> conflict 409 -> resolved merge)", () => {
  let app: Hono;
  let db: BoardDatabase;
  let presence: PresenceHub;

  beforeEach(() => {
    const created = createApp({ dbPath: ":memory:", staticDir: "/nonexistent-static" });
    app = created.app;
    db = created.db;
    presence = created.presence;
  });

  afterEach(() => {
    presence.close();
    db.close();
  });

  it("handles branch fork, parallel edits, semantic conflict preview, 409 block, and resolved merge into main", async () => {
    const bRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Base Board" }),
    });
    const created = (await bRes.json()) as { id: string; document: Record<string, unknown> };
    const id = created.id;

    // Fork agent/y from main (before main changes)
    const fRes = await app.request(`/api/boards/${id}/branches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "agent/y", fromBranch: "main" }),
    });
    assert.equal(fRes.status, 201);

    // Edit title on main
    const mainDoc = { ...created.document, title: "Human Title X" };
    await app.request(`/api/boards/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, document: mainDoc }),
    });

    // Edit title on agent/y
    const agentDoc = { ...created.document, title: "Agent Title Y" };
    const saveBr = await app.request(`/api/boards/${id}/branches/${encodeURIComponent("agent/y")}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, document: agentDoc }),
    });
    assert.equal(saveBr.status, 200);

    // Unresolved merge returns 409 MERGE_CONFLICT with conflict details
    const conflictMerge = await app.request(`/api/boards/${id}/branches/merge`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sourceBranch: "agent/y", targetBranch: "main" }),
    });
    assert.equal(conflictMerge.status, 409);
    const conflictBody = (await conflictMerge.json()) as { preview: { conflicts: Array<{ id: string }> } };
    assert.equal(conflictBody.preview.conflicts[0].id, "title");

    // Resolved merge succeeds and bumps main to v3 (saving pre-merge revision)
    const okMerge = await app.request(`/api/boards/${id}/branches/merge`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceBranch: "agent/y",
        targetBranch: "main",
        resolutions: { title: "theirs" },
      }),
    });
    assert.equal(okMerge.status, 200);
    const mainAfter = (await (await app.request(`/api/boards/${id}`)).json()) as {
      version: number;
      document: { title: string };
    };
    assert.equal(mainAfter.version, 3);
    assert.equal(mainAfter.document.title, "Agent Title Y");
  });
});
