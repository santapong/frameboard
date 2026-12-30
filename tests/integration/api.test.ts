import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createApp } from "../../src/server/index.js";
import type { BoardDatabase } from "../../src/server/db.js";
import { MAX_BOARD_BYTES, type BoardDocument } from "../../src/shared/schema.js";
import type { Hono } from "hono";

describe("Frameboard REST API & SQLite persistence", () => {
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

  it("reports healthy DB via /healthz", async () => {
    const res = await app.request("/healthz");
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; db: string; schemaVersion: number };
    assert.equal(body.status, "ok");
    assert.equal(body.db, "ok");
    assert.equal(body.schemaVersion, 2);
  });

  it("supports CRUD, Thai text round-trip, export/import, and soft delete", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "สถาปัตยกรรมระบบ v1" }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      id: string;
      version: number;
      document: BoardDocument;
    };
    assert.equal(created.version, 1);
    assert.equal(created.document.title, "สถาปัตยกรรมระบบ v1");

    const updatedDoc: BoardDocument = {
      ...created.document,
      nodes: [
        {
          id: "f1",
          kind: "frame",
          position: { x: 100, y: 100 },
          size: { width: 600, height: 420 },
          data: {
            title: "กำลังออกแบบระบบ API",
            fill: "#FFFFFF",
            borderColor: "#CBD5E1",
            clipContent: true,
            order: 0,
          },
        },
        {
          id: "c1",
          kind: "card",
          parentId: "f1",
          position: { x: 40, y: 64 },
          size: { width: 240, height: 140 },
          data: {
            title: "ผู้ใช้งาน",
            body: "ตั้งค่าเครือข่าย API v2 / auth_token",
            status: "in_progress",
            tag: "slice-1",
          },
        },
      ],
    };

    const putRes = await app.request(`/api/boards/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, document: updatedDoc }),
    });
    assert.equal(putRes.status, 200);
    const saved = (await putRes.json()) as { version: number };
    assert.equal(saved.version, 2);

    const exportRes = await app.request(`/api/boards/${created.id}/export.json`);
    assert.equal(exportRes.status, 200);
    assert.match(exportRes.headers.get("content-disposition") || "", /\.frameboard\.json"/);
    const exportedRaw = (await exportRes.json()) as Record<string, unknown>;
    assert.equal(exportedRaw.$schema, "./schema/frameboard.v2.schema.json");
    const { $schema: _schema, ...exportedWithoutSchema } = exportedRaw;
    assert.deepEqual(exportedWithoutSchema, updatedDoc);

    const aliasRes = await app.request(`/api/boards/${created.id}/export.frameboard.json`);
    assert.equal(aliasRes.status, 200);
    assert.match(aliasRes.headers.get("content-disposition") || "", /\.frameboard\.json"/);
    const exportedDoc = exportedRaw as unknown as BoardDocument;

    const importRes = await app.request("/api/boards/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ titleOverride: "Imported Copy", document: exportedDoc }),
    });
    assert.equal(importRes.status, 201);
    const imported = (await importRes.json()) as {
      id: string;
      version: number;
      document: BoardDocument;
    };
    assert.notEqual(imported.id, created.id);
    assert.equal(imported.version, 1);
    assert.equal(imported.document.title, "Imported Copy");
    assert.equal(imported.document.nodes[1].parentId, "f1");

    const delRes = await app.request(`/api/boards/${created.id}`, { method: "DELETE" });
    assert.equal(delRes.status, 200);
    const afterDel = await app.request(`/api/boards/${created.id}`);
    assert.equal(afterDel.status, 404);
  });

  it("returns 409 VERSION_CONFLICT on stale write without losing newer data", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Conflict Board" }),
    });
    const created = (await createRes.json()) as { id: string; document: BoardDocument };

    const tabADoc: BoardDocument = { ...created.document, title: "Saved by Tab A" };
    const tabBDoc: BoardDocument = { ...created.document, title: "Stale Tab B" };

    const resA = await app.request(`/api/boards/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, document: tabADoc }),
    });
    assert.equal(resA.status, 200);

    const resB = await app.request(`/api/boards/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, document: tabBDoc }),
    });
    assert.equal(resB.status, 409);
    const conflict = (await resB.json()) as { error: string; serverVersion: number };
    assert.equal(conflict.error, "VERSION_CONFLICT");
    assert.equal(conflict.serverVersion, 2);

    const latestRes = await app.request(`/api/boards/${created.id}`);
    const latest = (await latestRes.json()) as { version: number; document: BoardDocument };
    assert.equal(latest.version, 2);
    assert.equal(latest.document.title, "Saved by Tab A");
  });

  it("rejects malformed JSON (400), bad schemaVersion (422), oversized body (413), and unknown ID (404)", async () => {
    const missingRes = await app.request("/api/boards/does-not-exist");
    assert.equal(missingRes.status, 404);

    const badJson = await app.request("/api/boards/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad json",
    });
    assert.equal(badJson.status, 400);

    const badSchema = await app.request("/api/boards/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ document: { schemaVersion: 99, id: "x", title: "X" } }),
    });
    assert.equal(badSchema.status, 422);

    const huge = JSON.stringify({
      titleOverride: "Huge",
      document: {
        schemaVersion: 1,
        id: "h",
        title: "H",
        viewport: { x: 0, y: 0, zoom: 1 },
        nodes: [],
        edges: [],
        pad: "x".repeat(MAX_BOARD_BYTES + 1024),
      },
    });
    const tooLarge = await app.request("/api/boards/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: huge,
    });
    assert.equal(tooLarge.status, 413);
  });
});
