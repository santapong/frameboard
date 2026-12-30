import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { buildBoardOutline } from "../../shared/agentCatalog.js";
import {
  BOARD_LENS_IDS,
  getRoleLensMeta,
  getSpecTemplatesForLens,
  lintBoard,
  resolveBoardLens,
} from "../../shared/boardLint.js";
import {
  serializeCanonicalBoard,
  toFrameboardFilename,
} from "../../shared/fileFormat.js";
import { exportBoardToMarkdown } from "../../shared/markdownExport.js";
import { applyPatchOperations } from "../../shared/patches.js";
import {
  BoardLensSchema,
  MAX_BOARD_BYTES,
  SCHEMA_VERSION,
  validateBoardDocument,
} from "../../shared/schema.js";
import { forbidScope, getPrincipal, hasScope } from "../auth.js";
import type { BoardDatabase } from "../db.js";
import { PresenceHub, PresenceUpdateSchema } from "../presence.js";
import { mountBranchRoutes } from "./branches.js";
import { mountGitHubRoutes } from "./integrations.js";

const CreateBoardBodySchema = z.object({
  title: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1, "Title is required.").max(200, "Title too long.")),
});

const UpdateBoardMetaSchema = z.object({
  tags: z
    .array(
      z
        .string()
        .transform((s) => s.trim().toLowerCase())
        .pipe(z.string().min(1).max(32)),
    )
    .max(20)
    .optional(),
  group: z.string().max(60).nullable().optional(),
  lens: BoardLensSchema.optional(),
});

const UpdateBoardEnvelopeSchema = z.object({
  expectedVersion: z.number().int().min(1),
  document: z.unknown(),
});

const ImportBoardEnvelopeSchema = z.object({
  titleOverride: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(1).max(200))
    .optional(),
  document: z.unknown(),
});

const CreateProposalSchema = z.object({
  actor: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(80)),
  summary: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(300)),
  baseVersion: z.number().int().min(1),
  ops: z.array(z.unknown()),
});

const ApplyProposalSchema = z.object({
  expectedVersion: z.number().int().min(1),
});

const RejectProposalSchema = z.object({
  reason: z.string().max(500).optional(),
});

const RestoreRevisionSchema = z.object({
  expectedVersion: z.number().int().min(1),
});

const TimerControlSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), durationMs: z.number().int().min(5000).max(24 * 3600 * 1000).optional() }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("reset"), durationMs: z.number().int().min(5000).max(24 * 3600 * 1000).optional() }),
]);

const DirectPatchSchema = z.object({
  actor: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(80)),
  summary: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(300)),
  expectedVersion: z.number().int().min(1),
  ops: z.array(z.unknown()),
});

const ValidatePatchSchema = z.object({
  baseVersion: z.number().int().min(1).optional(),
  ops: z.array(z.unknown()),
});

export function createBoardsRouter(
  db: BoardDatabase,
  presence: PresenceHub = new PresenceHub(),
): Hono {
  const router = new Hono();

  router.use(
    "*",
    bodyLimit({
      maxSize: MAX_BOARD_BYTES,
      onError: (c) =>
        c.json(
          {
            error: "PAYLOAD_TOO_LARGE",
            message: `Request body exceeds ${MAX_BOARD_BYTES} bytes.`,
          },
          413,
        ),
    }),
  );

  mountGitHubRoutes(router, db);
  mountBranchRoutes(router, db);

  // --- Ephemeral Agent & Human Presence (SSE + Throttled Heartbeat) ---
  router.get("/:id/presence", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const boardId = c.req.param("id");
    if (!db.getBoard(boardId)) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    return c.json({ peers: presence.snapshot(boardId) });
  });

  router.post("/:id/presence", async (c) => {
    if (!hasScope(c, "presence")) return forbidScope(c, "presence");
    const boardId = c.req.param("id");
    if (!db.getBoard(boardId)) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Invalid JSON." }, 400);
    }
    const parsed = PresenceUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "INVALID_REQUEST", message: parsed.error.issues[0]?.message || "Invalid presence payload." },
        400,
      );
    }
    const p = getPrincipal(c);
    // Scoped tokens & OAuth users bind identity server-side so callers cannot spoof another actor name.
    const actor = p.kind === "token" || p.kind === "user" ? p.actor : parsed.data.actor;
    const kind = p.kind === "token" && parsed.data.kind === "human" ? "mcp" : parsed.data.kind;
    const peers = presence.upsert(boardId, { ...parsed.data, actor, kind });
    return c.json({ ok: true, count: peers.length });
  });

  router.get("/:id/presence/stream", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const boardId = c.req.param("id");
    if (!db.getBoard(boardId)) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    const peerId = c.req.query("peerId")?.trim().slice(0, 80) || null;
    return streamSSE(c, async (stream) => {
      let closed = false;
      let unsubscribe = () => {};
      let unsubscribeEvents = () => {};
      let unregisterClose = () => {};
      const sendPeers = async (peers: unknown) => {
        if (closed || stream.aborted || presence.hasClosed()) return;
        await stream.writeSSE({ event: "presence", data: JSON.stringify({ peers }) });
      };
      try {
        await sendPeers(presence.snapshot(boardId));
        unsubscribe = presence.subscribe(boardId, (peers) => {
          void sendPeers(peers).catch(() => {
            closed = true;
            unsubscribe();
            unsubscribeEvents();
          });
        });
        unsubscribeEvents = presence.subscribeEvents(boardId, (ev) => {
          if (closed || stream.aborted || presence.hasClosed()) return;
          void stream
            .writeSSE({ event: "board_event", data: JSON.stringify(ev) })
            .catch(() => {
              closed = true;
              unsubscribe();
              unsubscribeEvents();
            });
        });
        unregisterClose = presence.onClose(() => {
          closed = true;
          void stream.abort();
        });
        stream.onAbort(() => {
          closed = true;
          unsubscribe();
          unsubscribeEvents();
        });
        while (!closed && !stream.aborted && !presence.hasClosed()) {
          await stream.sleep(12_000);
          if (closed || stream.aborted || presence.hasClosed()) break;
          await stream.writeSSE({ event: "ping", data: String(Date.now()) });
        }
      } catch {
        // Stream disconnected or aborted.
      } finally {
        closed = true;
        unsubscribe();
        unsubscribeEvents();
        unregisterClose();
        if (peerId && !presence.hasClosed()) {
          presence.remove(boardId, peerId);
        }
      }
    });
  });

  router.get("/", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    return c.json({ boards: db.listBoards() });
  });

  router.post("/", async (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(
        { error: "INVALID_JSON", message: "Request body must be valid JSON." },
        400,
      );
    }

    const parsed = CreateBoardBodySchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: parsed.error.issues[0]?.message || "Invalid title.",
        },
        400,
      );
    }

    const record = db.createBoard(parsed.data.title);
    return c.json(record, 201);
  });

  router.post("/import", async (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(
        { error: "INVALID_JSON", message: "Import payload must be valid JSON." },
        400,
      );
    }

    const envParsed = ImportBoardEnvelopeSchema.safeParse(raw);
    if (!envParsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: envParsed.error.issues[0]?.message || "Invalid import envelope.",
        },
        400,
      );
    }

    const validation = validateBoardDocument(envParsed.data.document);
    if (!validation.ok) {
      return c.json(
        { error: validation.error, message: validation.details },
        validation.status,
      );
    }

    const title = envParsed.data.titleOverride || validation.value.title;
    const record = db.createBoard(title, {
      ...validation.value,
      metadata: { ...validation.value.metadata, createdFrom: "import" },
    });
    return c.json(record, 201);
  });

  router.get("/:id", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const id = c.req.param("id");
    const board = db.getBoard(id);
    if (!board) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    return c.json(board);
  });

  router.get("/:id/outline", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const id = c.req.param("id");
    const board = db.getBoard(id);
    if (!board) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    const p = getPrincipal(c);
    if (p.kind === "token" || c.req.header("x-frameboard-actor")) {
      presence.emitMcpActivity(id, p.actor, "Inspecting board outline");
    }
    const pending = db.listProposals(id, "pending") ?? [];
    return c.json(
      buildBoardOutline(board.document, {
        version: board.version,
        updatedAt: board.updatedAt,
        pendingProposalCount: pending.length,
      }),
    );
  });

  router.get("/:id/lint", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const id = c.req.param("id");
    const board = db.getBoard(id);
    if (!board) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    const rawLens = c.req.query("lens");
    let lensOverride;
    if (rawLens !== undefined && rawLens !== "") {
      const parsedLens = BoardLensSchema.safeParse(rawLens);
      if (!parsedLens.success) {
        return c.json(
          {
            error: "INVALID_LENS",
            message: `Invalid lens "${rawLens}". Allowed: ${BOARD_LENS_IDS.join(", ")}.`,
          },
          400,
        );
      }
      lensOverride = parsedLens.data;
    }
    const activeLens = lensOverride ?? resolveBoardLens(board.document);
    return c.json({
      boardId: id,
      version: board.version,
      lens: activeLens,
      roleMeta: getRoleLensMeta(activeLens),
      availableLenses: BOARD_LENS_IDS,
      ...lintBoard(board.document, activeLens),
      specTemplates: getSpecTemplatesForLens(activeLens),
    });
  });

  router.post("/:id/patches/validate", async (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    const id = c.req.param("id");
    const board = db.getBoard(id);
    if (!board) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400);
    }
    const parsed = ValidatePatchSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "INVALID_REQUEST", message: parsed.error.issues[0]?.message || "ops array is required." },
        400,
      );
    }
    const baseVersionMatch =
      parsed.data.baseVersion === undefined ? null : parsed.data.baseVersion === board.version;
    const result = applyPatchOperations(board.document, parsed.data.ops);
    const p = getPrincipal(c);
    if (p.kind === "token" || c.req.header("x-frameboard-actor")) {
      presence.emitMcpActivity(
        id,
        p.actor,
        result.ok ? "Dry-running valid patch" : "Fixing patch validation errors",
        { focusFrameId: result.ok ? result.impact.affectedFrameIds[0] ?? null : null },
      );
    }
    if (!result.ok) {
      return c.json({
        valid: false,
        currentVersion: board.version,
        baseVersionMatch,
        error: result.error,
        details: result.details,
      });
    }
    const lint = lintBoard(result.doc);
    const warnings: string[] = [];
    if (baseVersionMatch === false) {
      warnings.push(
        `baseVersion (${parsed.data.baseVersion}) does not match currentVersion (${board.version}). Re-fetch outline before proposing.`,
      );
    }
    return c.json({
      valid: true,
      currentVersion: board.version,
      baseVersionMatch,
      impact: result.impact,
      refMap: result.refMap,
      warnings,
      lint: {
        summary: lint.summary,
        issues: lint.issues.slice(0, 30),
      },
    });
  });

  const exportCanonicalBoard = (id: string) => {
    const board = db.getBoard(id);
    if (!board) return null;
    const filename = toFrameboardFilename(board.document.title, "json", board.document.id);
    const body = serializeCanonicalBoard(board.document, {
      includeSchema: true,
      omitRuntime: true,
    });
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${filename}"`,
        "x-frameboard-schema-version": String(SCHEMA_VERSION),
      },
    });
  };

  router.get("/:id/export.json", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const res = exportCanonicalBoard(c.req.param("id"));
    if (!res) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    return res;
  });

  router.get("/:id/export.frameboard.json", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const res = exportCanonicalBoard(c.req.param("id"));
    if (!res) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    return res;
  });

  router.get("/:id/export.md", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const id = c.req.param("id");
    const frameId = c.req.query("frame") || undefined;
    const download = c.req.query("download") === "1";
    const board = db.getBoard(id);
    if (!board) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    const md = exportBoardToMarkdown(board.document, {
      frameId,
      version: board.version,
      updatedAt: board.updatedAt,
    });
    const filename = toFrameboardFilename(board.document.title, "md", board.document.id);
    return new Response(md, {
      status: 200,
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
      },
    });
  });

  router.patch("/:id/meta", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const id = c.req.param("id");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(
        { error: "INVALID_JSON", message: "Request body must be valid JSON." },
        400,
      );
    }
    const parsed = UpdateBoardMetaSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: parsed.error.issues[0]?.message || "Invalid board metadata.",
        },
        400,
      );
    }
    const updated = db.updateBoardMetadata(id, parsed.data);
    if (!updated) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    db.appendAudit("board.meta_updated", getPrincipal(c).actor, id, {
      tags: updated.tags,
      group: updated.group,
      lens: updated.lens,
    });
    return c.json(updated);
  });

  router.put("/:id", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const id = c.req.param("id");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json(
        { error: "INVALID_JSON", message: "Request body must be valid JSON." },
        400,
      );
    }

    const envParsed = UpdateBoardEnvelopeSchema.safeParse(raw);
    if (!envParsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message:
            envParsed.error.issues[0]?.message ||
            "expectedVersion (int >= 1) and document are required.",
        },
        400,
      );
    }

    const validation = validateBoardDocument(envParsed.data.document);
    if (!validation.ok) {
      return c.json(
        { error: validation.error, message: validation.details },
        validation.status,
      );
    }

    if (validation.value.id !== id) {
      return c.json(
        {
          error: "BOARD_ID_MISMATCH",
          message: `Document id "${validation.value.id}" does not match route id "${id}".`,
        },
        400,
      );
    }

    const result = db.updateBoard(
      id,
      envParsed.data.expectedVersion,
      validation.value,
    );
    if (!result.ok) {
      if (result.kind === "NOT_FOUND") {
        return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
      }
      return c.json(
        {
          error: "VERSION_CONFLICT",
          message:
            "Board was modified by another session. Reload or save your copy.",
          serverVersion: result.serverVersion,
          serverUpdatedAt: result.serverUpdatedAt,
        },
        409,
      );
    }

    return c.json({
      id: result.id,
      version: result.version,
      updatedAt: result.updatedAt,
    });
  });

  router.delete("/:id", (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const id = c.req.param("id");
    const deleted = db.softDeleteBoard(id);
    if (!deleted) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    db.appendAudit("board.deleted", getPrincipal(c).actor, id);
    return c.json({ id, deleted: true });
  });

  router.get("/:id/revisions", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const id = c.req.param("id");
    if (!db.getBoard(id)) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    return c.json({ revisions: db.listRevisions(id) });
  });

  router.get("/:id/revisions/:revId", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const rev = db.getRevision(c.req.param("id"), c.req.param("revId"));
    if (!rev) {
      return c.json({ error: "REVISION_NOT_FOUND", message: "Revision not found." }, 404);
    }
    return c.json(rev);
  });

  router.post("/:id/revisions/:revId/restore", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400);
    }
    const parsed = RestoreRevisionSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: "expectedVersion (int >= 1) is required." }, 400);
    }
    const res = db.restoreRevisionAtomic(
      c.req.param("id"),
      c.req.param("revId"),
      parsed.data.expectedVersion,
    );
    if (!res.ok) {
      return c.json(
        {
          error: res.error,
          message: res.message,
          ...(res.serverVersion !== undefined ? { serverVersion: res.serverVersion, serverUpdatedAt: res.serverUpdatedAt } : {}),
        },
        res.status,
      );
    }
    return c.json(res.data);
  });

  router.get("/:id/proposals", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const list = db.listProposals(c.req.param("id"), c.req.query("status"));
    if (!list) {
      return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    }
    return c.json({ proposals: list });
  });

  router.get("/:id/proposals/:proposalId", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const proposal = db.getProposal(c.req.param("id"), c.req.param("proposalId"));
    if (!proposal) {
      return c.json({ error: "PROPOSAL_NOT_FOUND", message: "Proposal not found." }, 404);
    }
    return c.json(proposal);
  });

  router.post("/:id/proposals", async (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    const boardId = c.req.param("id");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400);
    }
    const parsed = CreateProposalSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: parsed.error.issues[0]?.message || "Invalid proposal payload.",
        },
        400,
      );
    }
    const p = getPrincipal(c);
    const actor = p.kind === "token" ? p.actor : parsed.data.actor;
    const res = db.createProposal(
      boardId,
      actor,
      parsed.data.summary,
      parsed.data.baseVersion,
      parsed.data.ops,
    );
    if (!res.ok) {
      return c.json(
        {
          error: res.error,
          message: res.message,
          ...(res.serverVersion !== undefined ? { serverVersion: res.serverVersion, serverUpdatedAt: res.serverUpdatedAt } : {}),
        },
        res.status,
      );
    }
    presence.emitMcpActivity(boardId, actor, `Proposed: ${parsed.data.summary.slice(0, 60)}`, {
      focusFrameId: res.data.impact.affectedFrameIds[0] ?? null,
    });
    presence.emitBoardEvent(boardId, {
      type: "proposal.created",
      proposalId: res.data.id,
      actor,
      summary: parsed.data.summary,
      at: new Date().toISOString(),
    });
    db.appendAudit("proposal.created", actor, boardId, {
      proposalId: res.data.id,
      baseVersion: res.data.baseVersion,
      summary: parsed.data.summary,
    });
    return c.json(
      {
        proposalId: res.data.id,
        status: res.data.status,
        baseVersion: res.data.baseVersion,
        impact: res.data.impact,
        reviewUrl: `/boards/${encodeURIComponent(boardId)}?proposal=${encodeURIComponent(res.data.id)}`,
      },
      201,
    );
  });

  router.post("/:id/proposals/:proposalId/apply", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400);
    }
    const parsed = ApplyProposalSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: "expectedVersion (int >= 1) is required." }, 400);
    }
    const res = db.applyProposalAtomic(
      c.req.param("id"),
      c.req.param("proposalId"),
      parsed.data.expectedVersion,
    );
    if (!res.ok) {
      return c.json(
        {
          error: res.error,
          message: res.message,
          ...(res.serverVersion !== undefined ? { serverVersion: res.serverVersion, serverUpdatedAt: res.serverUpdatedAt } : {}),
        },
        res.status,
      );
    }
    const appliedVersion = (res.data as { version?: number }).version ?? null;
    db.appendAudit("proposal.applied", getPrincipal(c).actor, c.req.param("id"), {
      proposalId: c.req.param("proposalId"),
      appliedVersion,
    });
    presence.emitBoardEvent(c.req.param("id"), {
      type: "proposal.resolved",
      proposalId: c.req.param("proposalId"),
      actor: getPrincipal(c).actor,
      status: "applied",
      version: appliedVersion ?? undefined,
      at: new Date().toISOString(),
    });
    return c.json(res.data);
  });

  router.post("/:id/proposals/:proposalId/reject", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    let reason: string | undefined;
    try {
      const raw = (await c.req.json()) as unknown;
      const parsed = RejectProposalSchema.safeParse(raw);
      if (parsed.success) reason = parsed.data.reason;
    } catch {
      // Allow empty body on reject.
    }
    const res = db.rejectProposal(
      c.req.param("id"),
      c.req.param("proposalId"),
      reason,
    );
    if (!res.ok) {
      return c.json({ error: res.error, message: res.message }, res.status);
    }
    presence.emitBoardEvent(c.req.param("id"), {
      type: "proposal.resolved",
      proposalId: c.req.param("proposalId"),
      actor: getPrincipal(c).actor,
      status: "rejected",
      at: new Date().toISOString(),
    });
    return c.json(res.data);
  });

  router.get("/:id/timer", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const board = db.getBoard(c.req.param("id"));
    if (!board) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    const timer = board.document.timer ?? {
      running: false,
      durationMs: 300000,
      remainingMs: 300000,
      endsAt: null,
    };
    const effectiveRemainingMs =
      timer.running && timer.endsAt
        ? Math.max(0, new Date(timer.endsAt).getTime() - Date.now())
        : timer.remainingMs;
    return c.json({
      serverNow: new Date().toISOString(),
      timer: { ...timer, remainingMs: effectiveRemainingMs, running: timer.running && effectiveRemainingMs > 0 },
    });
  });

  router.post("/:id/timer", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const id = c.req.param("id");
    const board = db.getBoard(id);
    if (!board) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Invalid JSON." }, 400);
    }
    const parsed = TimerControlSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: "Invalid timer command." }, 400);
    }
    const cur = board.document.timer ?? {
      running: false,
      durationMs: 300000,
      remainingMs: 300000,
      endsAt: null,
    };
    const nowMs = Date.now();
    let next = cur;
    if (parsed.data.action === "start") {
      const rem = parsed.data.durationMs ?? (cur.remainingMs > 0 ? cur.remainingMs : cur.durationMs);
      next = {
        running: true,
        durationMs: parsed.data.durationMs ?? cur.durationMs,
        remainingMs: rem,
        endsAt: new Date(nowMs + rem).toISOString(),
      };
    } else if (parsed.data.action === "pause") {
      const rem = cur.running && cur.endsAt ? Math.max(0, new Date(cur.endsAt).getTime() - nowMs) : cur.remainingMs;
      next = { ...cur, running: false, remainingMs: rem, endsAt: null };
    } else {
      const dur = parsed.data.durationMs ?? cur.durationMs;
      next = { running: false, durationMs: dur, remainingMs: dur, endsAt: null };
    }
    const saved = db.updateBoard(id, board.version, { ...board.document, timer: next });
    if (!saved.ok) {
      return c.json({ error: saved.kind, message: "Timer update conflict; retry." }, saved.kind === "NOT_FOUND" ? 404 : 409);
    }
    return c.json({ serverNow: new Date(nowMs).toISOString(), timer: next, version: saved.version });
  });

  router.post("/:id/patches", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    if (process.env.FRAMEBOARD_ALLOW_DIRECT_PATCH !== "1") {
      return c.json(
        {
          error: "DIRECT_PATCH_DISABLED",
          message:
            "Direct patches are disabled by default (locked Q5). Use POST /api/boards/:id/proposals for human review or set FRAMEBOARD_ALLOW_DIRECT_PATCH=1.",
        },
        403,
      );
    }

    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Request body must be valid JSON." }, 400);
    }
    const parsed = DirectPatchSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        {
          error: "INVALID_REQUEST",
          message: parsed.error.issues[0]?.message || "Invalid patch payload.",
        },
        400,
      );
    }
    const res = db.applyDirectPatchAtomic(
      c.req.param("id"),
      parsed.data.actor,
      parsed.data.summary,
      parsed.data.expectedVersion,
      parsed.data.ops,
    );
    if (!res.ok) {
      return c.json(
        {
          error: res.error,
          message: res.message,
          ...(res.serverVersion !== undefined ? { serverVersion: res.serverVersion, serverUpdatedAt: res.serverUpdatedAt } : {}),
        },
        res.status,
      );
    }
    return c.json(res.data);
  });

  return router;
}
