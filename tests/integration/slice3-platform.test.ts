import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Hono } from "hono";
import { decryptSecret, encryptSecret } from "../../src/server/crypto.js";
import type { BoardDatabase } from "../../src/server/db.js";
import { createApp } from "../../src/server/index.js";
import type { PresenceHub } from "../../src/server/presence.js";

describe("Slice 3A–3D: media blobs, presence, scoped agent tokens, encryption & audit", () => {
  let app: Hono;
  let db: BoardDatabase;
  let presence: PresenceHub;

  beforeEach(() => {
    delete process.env.FRAMEBOARD_AUTH_MODE;
    const created = createApp({ dbPath: ":memory:", staticDir: "/nonexistent-static" });
    app = created.app;
    db = created.db;
    presence = created.presence;
  });

  afterEach(() => {
    presence.close();
    db.close();
  });

  it("deduplicates safe media blobs by SHA-256, serves ETag/304, and blocks SVG/HTML", async () => {
    const tinyGif = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    const r1 = await app.request("/api/media", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dataUri: tinyGif }),
    });
    assert.equal(r1.status, 201);
    const b1 = (await r1.json()) as { hash: string; url: string; mime: string };
    assert.equal(b1.mime, "image/gif");

    const r2 = await app.request("/api/media", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dataUri: tinyGif }),
    });
    const b2 = (await r2.json()) as { hash: string };
    assert.equal(b1.hash, b2.hash);

    const g1 = await app.request(b1.url);
    assert.equal(g1.status, 200);
    assert.equal(g1.headers.get("x-content-type-options"), "nosniff");
    const etag = g1.headers.get("etag")!;

    const g304 = await app.request(b1.url, { headers: { "if-none-match": etag } });
    assert.equal(g304.status, 304);

    const bad = await app.request("/api/media", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dataUri: "data:image/svg+xml;base64,PHN2Zy8+" }),
    });
    assert.equal(bad.status, 400);
  });

  it("enforces scoped fb_pat_ agent tokens: read/propose allowed, human-only routes 403, revoke 401", async () => {
    const boardRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Scoped Security Test" }),
    });
    const board = (await boardRes.json()) as { id: string; version: number };

    // Mint scoped agent token (read + propose + presence only)
    const tokRes = await app.request("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "Codex Bot", actor: "codex-bot", scopes: ["read", "propose", "presence"] }),
    });
    assert.equal(tokRes.status, 201);
    const tok = (await tokRes.json()) as { id: string; token: string };
    assert.ok(tok.token.startsWith("fb_pat_"));
    const authHeader = { authorization: `Bearer ${tok.token}`, "content-type": "application/json" };

    // Agent can outline & propose (and actor is bound server-side, ignoring spoofed actor!)
    const outlineRes = await app.request(`/api/boards/${board.id}/outline`, { headers: authHeader });
    assert.equal(outlineRes.status, 200);

    const propRes = await app.request(`/api/boards/${board.id}/proposals`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({
        actor: "spoofed-admin",
        summary: "Add frame",
        baseVersion: 1,
        ops: [{ op: "addFrame", ref: "f1", title: "Agent Frame" }],
      }),
    });
    assert.equal(propRes.status, 201);
    const prop = (await propRes.json()) as { proposalId: string };

    // Server emitted MCP presence beacon bound to codex-bot (no fake cursor!)
    const presRes = await app.request(`/api/boards/${board.id}/presence`);
    const pres = (await presRes.json()) as { peers: Array<{ actor: string; kind: string; cursor: unknown }> };
    assert.ok(pres.peers.some((p) => p.actor === "codex-bot" && p.kind === "mcp" && p.cursor === null));

    // Human-only actions MUST fail with 403 FORBIDDEN_SCOPE for scoped token
    const applyAttempt = await app.request(`/api/boards/${board.id}/proposals/${prop.proposalId}/apply`, {
      method: "POST",
      headers: authHeader,
      body: JSON.stringify({ expectedVersion: 1 }),
    });
    assert.equal(applyAttempt.status, 403);

    const delAttempt = await app.request(`/api/boards/${board.id}`, {
      method: "DELETE",
      headers: authHeader,
    });
    assert.equal(delAttempt.status, 403);

    const tokListAttempt = await app.request("/api/tokens", { headers: authHeader });
    assert.equal(tokListAttempt.status, 403);

    // Revoke token -> immediate 401
    const revRes = await app.request(`/api/tokens/${tok.id}`, { method: "DELETE" });
    assert.equal(revRes.status, 200);
    const afterRev = await app.request(`/api/boards/${board.id}/outline`, { headers: authHeader });
    assert.equal(afterRev.status, 401);

    // Audit log recorded token.created, proposal.created, token.revoked
    const audRes = await app.request("/api/audit");
    const aud = (await audRes.json()) as { entries: Array<{ event: string }> };
    const events = new Set(aud.entries.map((e) => e.event));
    assert.ok(events.has("token.created"));
    assert.ok(events.has("proposal.created"));
    assert.ok(events.has("token.revoked"));
  });

  it("encrypts GitHub tokens with AES-256-GCM and never leaks stored secrets in GET", async () => {
    const secret = "github_pat_fake_test_secret_12345";
    const enc = encryptSecret(secret);
    assert.ok(!enc.ciphertext.includes(secret));
    assert.equal(decryptSecret(enc.ciphertext), secret);

    const boardRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "GH Link Test" }),
    });
    const board = (await boardRes.json()) as { id: string };

    const putRes = await app.request(`/api/boards/${board.id}/github`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repo: "acme/private-boards",
        baseBranch: "main",
        filePath: "boards/arch.frameboard.json",
        autoPr: true,
        token: secret,
      }),
    });
    assert.equal(putRes.status, 200);

    const getRes = await app.request(`/api/boards/${board.id}/github`);
    const bodyText = await getRes.text();
    assert.ok(!bodyText.includes(secret));
    const parsed = JSON.parse(bodyText) as { link: { hasToken: boolean; repo: string } };
    assert.equal(parsed.link.hasToken, true);
    assert.equal(parsed.link.repo, "acme/private-boards");
  });

  it("persists board tags/group via PATCH /meta and enriches GET /api/boards overview + GitHub status", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Overview Meta Test" }),
    });
    const created = (await createRes.json()) as { id: string; version: number; document: Record<string, unknown> };

    // Populate 1 frame + 2 nodes + 1 edge + 1 open comment
    const doc = {
      ...created.document,
      nodes: [
        {
          id: "f1",
          kind: "frame",
          position: { x: 0, y: 0 },
          size: { width: 600, height: 400 },
          data: { title: "Core API", order: 0, fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true },
        },
        {
          id: "n1",
          kind: "uml.service",
          parentId: "f1",
          position: { x: 40, y: 80 },
          size: { width: 180, height: 84 },
          data: { title: "Gateway", subtitle: "Hono", accentColor: "#2563EB" },
        },
        {
          id: "n2",
          kind: "uml.database",
          parentId: "f1",
          position: { x: 300, y: 80 },
          size: { width: 180, height: 84 },
          data: { title: "SQLite", subtitle: "WAL", accentColor: "#0F766E" },
        },
      ],
      edges: [
        { id: "e1", source: "n1", sourcePort: "right", target: "n2", targetPort: "left", style: "orthogonal", arrowEnd: "arrow" },
      ],
      comments: [
        { id: "c1", author: "alice", text: "Check SLA", resolved: false, createdAt: new Date().toISOString() },
        { id: "c2", author: "bob", text: "Done", resolved: true, createdAt: new Date().toISOString() },
      ],
    };
    const saveRes = await app.request(`/api/boards/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: created.version, document: doc }),
    });
    assert.equal(saveRes.status, 200);

    // Create a local branch
    const brRes = await app.request(`/api/boards/${created.id}/branches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "feat/dashboard" }),
    });
    assert.equal(brRes.status, 201);

    // Patch tags (with casing/whitespace/dupes) and group
    const metaRes = await app.request(`/api/boards/${created.id}/meta`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tags: [" Architecture ", "saas", "ARCHITECTURE", ""], group: "  Platform Core  " }),
    });
    assert.equal(metaRes.status, 400); // empty string fails min(1)

    const metaOk = await app.request(`/api/boards/${created.id}/meta`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tags: [" Architecture ", "saas", "ARCHITECTURE"], group: "  Platform Core  " }),
    });
    assert.equal(metaOk.status, 200);
    const metaBody = (await metaOk.json()) as { tags: string[]; group: string | null; version: number };
    assert.deepEqual(metaBody.tags, ["architecture", "saas"]);
    assert.equal(metaBody.group, "Platform Core");
    assert.equal(metaBody.version, 3);

    // Read-only scoped token cannot modify board metadata
    const roTokRes = await app.request("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "RO", actor: "reader-bot", scopes: ["read"] }),
    });
    const roTok = (await roTokRes.json()) as { token: string };
    const denied = await app.request(`/api/boards/${created.id}/meta`, {
      method: "PATCH",
      headers: { "content-type": "application/json", authorization: `Bearer ${roTok.token}` },
      body: JSON.stringify({ tags: ["hacked"] }),
    });
    assert.equal(denied.status, 403);

    // Verify listBoards() overview before GitHub link
    const getSummary = async () => {
      const res = await app.request("/api/boards");
      const json = (await res.json()) as {
        boards: Array<{
          id: string;
          frameCount: number;
          nodeCount: number;
          edgeCount: number;
          branchCount: number;
          openCommentCount: number;
          frameTitles: string[];
          tags: string[];
          group: string | null;
          github: { status: string; repo: string | null; lastCommitSha: string | null; lastPrUrl: string | null };
        }>;
      };
      return json.boards.find((b) => b.id === created.id)!;
    };

    const s0 = await getSummary();
    assert.equal(s0.frameCount, 1);
    assert.equal(s0.nodeCount, 3);
    assert.equal(s0.edgeCount, 1);
    assert.equal(s0.branchCount, 1);
    assert.equal(s0.openCommentCount, 1);
    assert.deepEqual(s0.frameTitles, ["Core API"]);
    assert.deepEqual(s0.tags, ["architecture", "saas"]);
    assert.equal(s0.group, "Platform Core");
    assert.equal(s0.github.status, "none");

    // Link GitHub -> status becomes "linked"
    await app.request(`/api/boards/${created.id}/github`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ repo: "acme/boards-test", baseBranch: "main", filePath: "boards/core.frameboard.json", autoPr: true }),
    });
    assert.equal((await getSummary()).github.status, "linked");

    // Succeeded sync job -> status becomes "synced"
    db.recordSyncJob({
      boardId: created.id,
      idempotencyKey: "k-sync-1",
      branch: "frameboard/core-v3",
      commitSha: "abc1234567890",
      prUrl: "https://github.com/acme/boards-test/pull/1",
      status: "succeeded",
    });
    const sSynced = await getSummary();
    assert.equal(sSynced.github.status, "synced");
    assert.equal(sSynced.github.lastCommitSha, "abc1234567890");
    assert.equal(sSynced.github.lastPrUrl, "https://github.com/acme/boards-test/pull/1");

    // Clear group
    const clearRes = await app.request(`/api/boards/${created.id}/meta`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ group: null }),
    });
    assert.equal(clearRes.status, 200);
    assert.equal((await getSummary()).group, null);

    // Later failed sync job -> status becomes "failed"
    db.recordSyncJob({
      boardId: created.id,
      idempotencyKey: "k-sync-2",
      branch: "frameboard/core-v4",
      status: "failed",
      error: "Bad credentials",
    });
    assert.equal((await getSummary()).github.status, "failed");
  });

  it("enforces hardened RBAC scopes, media magic bytes, query parsing, branch validation & soft-delete isolation", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Hardening Board" }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { id: string; version: number; document: Record<string, unknown> };

    const agentTokRes = await app.request("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "Agent", actor: "agent-1", scopes: ["read", "propose", "presence"] }),
    });
    const agentTok = ((await agentTokRes.json()) as { token: string }).token;
    const agentHeaders = { authorization: `Bearer ${agentTok}`, "content-type": "application/json" };

    // Scoped agent token MUST NOT overwrite main, mutate main meta, or mutate timer
    assert.equal(
      (
        await app.request(`/api/boards/${created.id}`, {
          method: "PUT",
          headers: agentHeaders,
          body: JSON.stringify({ expectedVersion: created.version, document: created.document }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await app.request(`/api/boards/${created.id}/meta`, {
          method: "PATCH",
          headers: agentHeaders,
          body: JSON.stringify({ tags: ["blocked"] }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await app.request(`/api/boards/${created.id}/timer`, {
          method: "POST",
          headers: agentHeaders,
          body: JSON.stringify({ action: "start" }),
        })
      ).status,
      403,
    );

    // Presence-only token cannot read board list or board document
    const presTokRes = await app.request("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "PresOnly", actor: "pres-1", scopes: ["presence"] }),
    });
    const presTok = ((await presTokRes.json()) as { token: string }).token;
    const presHeaders = { authorization: `Bearer ${presTok}` };
    assert.equal((await app.request("/api/boards", { headers: presHeaders })).status, 403);
    assert.equal((await app.request(`/api/boards/${created.id}`, { headers: presHeaders })).status, 403);

    // Media magic-byte check rejects PNG bytes disguised as image/gif
    const fakeGifWithPngHeader =
      "data:image/gif;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
    assert.equal(
      (
        await app.request("/api/media", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ dataUri: fakeGifWithPngHeader }),
        })
      ).status,
      400,
    );

    // Nonexistent media hash with matching If-None-Match returns 404 (not 304)
    const missingHash = "a".repeat(64);
    assert.equal(
      (
        await app.request(`/api/media/${missingHash}`, {
          headers: { "if-none-match": `"${missingHash}"` },
        })
      ).status,
      404,
    );

    // Audit limit=abc returns 200 (not 500)
    assert.equal((await app.request("/api/audit?limit=abc")).status, 200);

    // Malformed percent-encoding in branch route returns 400 (not 500)
    assert.equal((await app.request(`/api/boards/${created.id}/branches/%ZZ`)).status, 400);

    // Branch creation, id mismatch rejection, and 409 serverVersion
    assert.equal(
      (
        await app.request(`/api/boards/${created.id}/branches`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "feat/x" }),
        })
      ).status,
      201,
    );
    assert.equal(
      (
        await app.request(`/api/boards/${created.id}/branches/feat%2Fx`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            expectedVersion: 1,
            document: { ...created.document, id: "b_wrong_id" },
          }),
        })
      ).status,
      400,
    );
    const conflictRes = await app.request(`/api/boards/${created.id}/branches/feat%2Fx`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 99, document: created.document }),
    });
    assert.equal(conflictRes.status, 409);
    const conflictBody = (await conflictRes.json()) as { serverVersion?: number; serverUpdatedAt?: string };
    assert.equal(conflictBody.serverVersion, 1);
    assert.ok(typeof conflictBody.serverUpdatedAt === "string");

    // Soft-deleted board isolates revisions and branches
    const revList = (await (await app.request(`/api/boards/${created.id}/revisions`)).json()) as {
      revisions: Array<{ id: string }>;
    };
    const saveFirst = await app.request(`/api/boards/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        expectedVersion: created.version,
        document: { ...created.document, title: "Updated Before Delete" },
      }),
    });
    assert.equal(saveFirst.status, 200);
    const revAfterSave = (await (await app.request(`/api/boards/${created.id}/revisions`)).json()) as {
      revisions: Array<{ id: string }>;
    };
    const revId = revAfterSave.revisions[0]?.id ?? revList.revisions[0]?.id;
    assert.ok(revId);
    assert.equal((await app.request(`/api/boards/${created.id}`, { method: "DELETE" })).status, 200);
    assert.equal((await app.request(`/api/boards/${created.id}/revisions/${revId}`)).status, 404);
    assert.equal((await app.request(`/api/boards/${created.id}/branches/feat%2Fx`)).status, 404);
  });

  it("exposes GET /:id/lint, embeds lint in dry-run validate, and persists deep tech specs in proposals", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Visual PR Lint Integration" }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { id: string; version: number };

    // Presence-only token must be blocked from GET /:id/lint
    const presTokRes = await app.request("/api/tokens", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label: "PresOnly2", actor: "pres-2", scopes: ["presence"] }),
    });
    const presTok = ((await presTokRes.json()) as { token: string }).token;
    assert.equal(
      (
        await app.request(`/api/boards/${created.id}/lint`, {
          headers: { authorization: `Bearer ${presTok}` },
        })
      ).status,
      403,
    );

    const lintRes = await app.request(`/api/boards/${created.id}/lint`);
    assert.equal(lintRes.status, 200);
    const lintBody = (await lintRes.json()) as {
      summary: { depthScore: number };
      issues: unknown[];
      specTemplates: Record<string, string>;
    };
    assert.equal(lintBody.summary.depthScore, 100);
    assert.ok(typeof lintBody.specTemplates.frame === "string");
    assert.ok(typeof lintBody.specTemplates["uml.service"] === "string");

    const ops = [
      {
        op: "addFrame",
        ref: "f1",
        title: "Auth Plane",
        description: "Scope: JWT & session lifecycle\nSource: src/auth/",
      },
      {
        op: "addNode",
        ref: "auth",
        parentRefOrId: "f1",
        kind: "uml.service",
        data: {
          title: "Auth API",
          subtitle: "Hono · HS256",
          body: "Endpoints: POST /login, POST /logout\nRate limit: 30/min per IP",
          accentColor: "#2563EB",
        },
      },
    ];

    const valRes = await app.request(`/api/boards/${created.id}/patches/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ baseVersion: created.version, ops }),
    });
    assert.equal(valRes.status, 200);
    const valBody = (await valRes.json()) as {
      valid: boolean;
      lint?: { summary: { depthScore: number }; issues: unknown[] };
    };
    assert.equal(valBody.valid, true);
    assert.ok(valBody.lint);
    assert.equal(valBody.lint.summary.depthScore, 100);

    const propRes = await app.request(`/api/boards/${created.id}/proposals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        actor: "codex",
        summary: "Add deeply specified Auth Plane",
        baseVersion: created.version,
        ops,
      }),
    });
    assert.equal(propRes.status, 201);
    const prop = (await propRes.json()) as { proposalId: string };

    const applyRes = await app.request(
      `/api/boards/${created.id}/proposals/${prop.proposalId}/apply`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedVersion: created.version }),
      },
    );
    assert.equal(applyRes.status, 200);

    const boardAfter = (await (await app.request(`/api/boards/${created.id}`)).json()) as {
      document: { nodes: Array<{ kind: string; data: { description?: string; body?: string } }> };
    };
    const frame = boardAfter.document.nodes.find((n) => n.kind === "frame");
    const svc = boardAfter.document.nodes.find((n) => n.kind === "uml.service");
    assert.match(frame?.data.description ?? "", /JWT & session lifecycle/);
    assert.match(svc?.data.body ?? "", /POST \/login/);
  });

  it("merges branches atomically (1 pre-apply revision, 0 on conflict, version guard, LCA fast-forward)", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Atomic Merge Test" }),
    });
    const created = (await createRes.json()) as {
      id: string;
      version: number;
      document: {
        schemaVersion: number;
        id: string;
        title: string;
        viewport: { x: number; y: number; zoom: number };
        nodes: Array<Record<string, unknown>>;
        edges: Array<Record<string, unknown>>;
      };
    };

    const brRes = await app.request(`/api/boards/${created.id}/branches`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "feat/atomic" }),
    });
    assert.equal(brRes.status, 201);

    // Advance main with a main-only sticky node.
    const mainDoc = structuredClone(created.document);
    mainDoc.nodes.push({
      id: "n_main_only",
      kind: "sticky",
      position: { x: 40, y: 40 },
      size: { width: 160, height: 100 },
      data: { text: "Main node", tone: "sky" },
    });
    const mainSave = await app.request(`/api/boards/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: created.version, document: mainDoc }),
    });
    assert.equal(mainSave.status, 200);
    const mainAfter = (await mainSave.json()) as { version: number };

    // Advance feat/atomic with a feature-only sticky node.
    const featDoc = structuredClone(created.document);
    featDoc.nodes.push({
      id: "n_feat_1",
      kind: "sticky",
      position: { x: 260, y: 40 },
      size: { width: 160, height: 100 },
      data: { text: "Feat 1", tone: "amber" },
    });
    const featSave1 = await app.request(`/api/boards/${created.id}/branches/feat%2Fatomic`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 1, document: featDoc }),
    });
    assert.equal(featSave1.status, 200);

    // Stale expectedTargetVersion returns 409 and writes 0 pre-apply revisions.
    const revsBefore = (await (await app.request(`/api/boards/${created.id}/revisions`)).json()) as {
      revisions: Array<{ source: string }>;
    };
    const preBefore = revsBefore.revisions.filter((r) => r.source === "pre-apply").length;

    const staleMerge = await app.request(`/api/boards/${created.id}/branches/merge`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceBranch: "feat/atomic",
        targetBranch: "main",
        expectedTargetVersion: 1,
      }),
    });
    assert.equal(staleMerge.status, 409);

    const revsAfterStale = (await (await app.request(`/api/boards/${created.id}/revisions`)).json()) as {
      revisions: Array<{ source: string }>;
    };
    assert.equal(
      revsAfterStale.revisions.filter((r) => r.source === "pre-apply").length,
      preBefore,
    );

    // Valid atomic merge creates EXACTLY 1 pre-apply revision (no duplicate manual snapshot).
    const okMerge = await app.request(`/api/boards/${created.id}/branches/merge`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sourceBranch: "feat/atomic",
        targetBranch: "main",
        expectedTargetVersion: mainAfter.version,
        expectedSourceVersion: 2,
      }),
    });
    assert.equal(okMerge.status, 200);
    const revsAfterOk = (await (await app.request(`/api/boards/${created.id}/revisions`)).json()) as {
      revisions: Array<{ source: string }>;
    };
    assert.equal(revsAfterOk.revisions.length - revsBefore.revisions.length, 1);
    assert.equal(
      revsAfterOk.revisions.filter((r) => r.source === "pre-apply").length - preBefore,
      1,
    );

    // Continue editing feat/atomic; because LCA fast-forwarded to featDoc (NOT mergedDoc),
    // merging again must NOT falsely delete n_main_only.
    featDoc.nodes.push({
      id: "n_feat_2",
      kind: "sticky",
      position: { x: 480, y: 40 },
      size: { width: 160, height: 100 },
      data: { text: "Feat 2", tone: "emerald" },
    });
    const featSave2 = await app.request(`/api/boards/${created.id}/branches/feat%2Fatomic`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: 2, document: featDoc }),
    });
    assert.equal(featSave2.status, 200);

    const okMerge2 = await app.request(`/api/boards/${created.id}/branches/merge`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sourceBranch: "feat/atomic", targetBranch: "main" }),
    });
    assert.equal(okMerge2.status, 200);

    const finalBoard = (await (await app.request(`/api/boards/${created.id}`)).json()) as {
      document: { nodes: Array<{ id: string }> };
    };
    const ids = finalBoard.document.nodes.map((n) => n.id).sort();
    assert.deepEqual(ids, ["n_feat_1", "n_feat_2", "n_main_only"]);
  });

  it("hardens GitHub link validation, supports clearToken, and retries failed sync_jobs atomically", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "GitHub Hardening" }),
    });
    const created = (await createRes.json()) as { id: string };

    // Unsafe baseBranch / filePath rejected with 400.
    const badBranch = await app.request(`/api/boards/${created.id}/github`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ repo: "acme/boards", baseBranch: "main..evil" }),
    });
    assert.equal(badBranch.status, 400);

    const badPath = await app.request(`/api/boards/${created.id}/github`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ repo: "acme/boards", filePath: "../secret.json" }),
    });
    assert.equal(badPath.status, 400);

    // Save with token, then clearToken: true removes stored token.
    const saveWithTok = await app.request(`/api/boards/${created.id}/github`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repo: "acme/boards",
        baseBranch: "main",
        filePath: "boards/test.frameboard.json",
        token: "github_pat_dummy123456",
      }),
    });
    assert.equal(saveWithTok.status, 200);
    const get1 = (await (await app.request(`/api/boards/${created.id}/github`)).json()) as {
      link: { hasToken: boolean };
    };
    assert.equal(get1.link.hasToken, true);

    const cleared = await app.request(`/api/boards/${created.id}/github`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        repo: "acme/boards",
        baseBranch: "main",
        filePath: "boards/test.frameboard.json",
        clearToken: true,
      }),
    });
    assert.equal(cleared.status, 200);
    const get2 = (await (await app.request(`/api/boards/${created.id}/github`)).json()) as {
      link: { hasToken: boolean };
    };
    assert.equal(get2.link.hasToken, false);

    // Sync job ledger: failed key can be retried, in_progress blocks duplicate, succeeded deduplicates.
    const r1 = db.reserveSyncJob({ boardId: created.id, idempotencyKey: "key_v1", branch: "main" });
    assert.equal(r1.kind, "reserved");
    if (r1.kind !== "reserved") return;

    const rBusy = db.reserveSyncJob({ boardId: created.id, idempotencyKey: "key_v1", branch: "main" });
    assert.equal(rBusy.kind, "in_progress");

    db.completeSyncJob(r1.id, { status: "failed", branch: "main", error: "network flake" });
    const rRetry = db.reserveSyncJob({ boardId: created.id, idempotencyKey: "key_v1", branch: "main" });
    assert.equal(rRetry.kind, "reserved");
    assert.equal(rRetry.id, r1.id);

    db.completeSyncJob(rRetry.id, {
      status: "succeeded",
      branch: "frameboard/test",
      commitSha: "abc1234",
      prUrl: "https://github.com/acme/boards/pull/1",
    });
    const rDup = db.reserveSyncJob({ boardId: created.id, idempotencyKey: "key_v1", branch: "main" });
    assert.equal(rDup.kind, "deduplicated");
  });

  it("supports Multi-Role Depth Lenses in PATCH /meta, GET /api/boards health summary, and GET /:id/lint?lens=", async () => {
    const createRes = await app.request("/api/boards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "CFO Unit Model" }),
    });
    const created = (await createRes.json()) as { id: string };

    const metaRes = await app.request(`/api/boards/${created.id}/meta`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ lens: "finance", group: "Finance" }),
    });
    assert.equal(metaRes.status, 200);
    const metaBody = (await metaRes.json()) as { lens: string; group: string };
    assert.equal(metaBody.lens, "finance");
    assert.equal(metaBody.group, "Finance");

    const listRes = await app.request("/api/boards");
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      boards: Array<{ id: string; lens: string; depthScore: number; lintWarnings: number; lintRecommendations: number }>;
    };
    const row = listBody.boards.find((b) => b.id === created.id);
    assert.ok(row);
    assert.equal(row.lens, "finance");
    assert.equal(typeof row.depthScore, "number");
    assert.equal(row.lintWarnings, 0);

    const mktLint = await app.request(`/api/boards/${created.id}/lint?lens=marketing`);
    assert.equal(mktLint.status, 200);
    const mktBody = (await mktLint.json()) as {
      lens: string;
      roleMeta: { roleCode: string };
      availableLenses: string[];
      specTemplates: { frame: string };
    };
    assert.equal(mktBody.lens, "marketing");
    assert.equal(mktBody.roleMeta.roleCode, "CMO");
    assert.equal(mktBody.availableLenses.length, 5);
    assert.match(mktBody.specTemplates.frame, /ICP & Job-to-be-Done/);

    const badLens = await app.request(`/api/boards/${created.id}/lint?lens=bogus`);
    assert.equal(badLens.status, 400);
  });
});
