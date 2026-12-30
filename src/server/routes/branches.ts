import { Hono } from "hono";
import { z } from "zod";
import { mergeBoardBranches } from "../../shared/branchMerge.js";
import { validateBoardDocument } from "../../shared/schema.js";
import { forbidScope, getPrincipal, hasScope } from "../auth.js";
import type { BoardDatabase } from "../db.js";
import { logger } from "../logger.js";

const BranchNameSchema = z
  .string()
  .transform((s) => s.trim())
  .pipe(
    z
      .string()
      .min(1, "Branch name required.")
      .max(60)
      .regex(/^[A-Za-z0-9/_.-]+$/, "Use letters, numbers, '/', '_', '-', or '.' only."),
  );

const CreateBranchSchema = z.object({
  name: BranchNameSchema,
  fromBranch: BranchNameSchema.optional(),
});

const SaveBranchDocSchema = z.object({
  expectedVersion: z.number().int().min(1),
  document: z.unknown(),
});

const MergePreviewSchema = z.object({
  sourceBranch: BranchNameSchema,
  targetBranch: BranchNameSchema.default("main"),
  resolutions: z.record(z.string(), z.enum(["ours", "theirs"])).optional(),
  expectedTargetVersion: z.number().int().min(1).optional(),
  expectedSourceVersion: z.number().int().min(1).optional(),
});

function readBranchDoc(db: BoardDatabase, boardId: string, branchName: string) {
  if (branchName === "main") {
    const main = db.getBoard(boardId);
    if (!main) return null;
    return { name: "main", version: main.version, doc: main.document, baseDoc: main.document, updatedAt: main.updatedAt };
  }
  const br = db.getBranch(boardId, branchName);
  if (!br) return null;
  return { name: br.name, version: br.version, doc: br.doc, baseDoc: br.baseDoc, updatedAt: br.updatedAt };
}

export function mountBranchRoutes(router: Hono, db: BoardDatabase): void {
  router.get("/:id/branches", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const boardId = c.req.param("id");
    const main = db.getBoard(boardId);
    if (!main) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    const branches = db.listBranches(boardId);
    return c.json({
      branches: [
        {
          name: "main",
          isMain: true,
          version: main.version,
          baseVersion: main.version,
          createdBy: "owner",
          updatedAt: main.updatedAt,
          nodeCount: main.document.nodes.length,
        },
        ...branches,
      ],
    });
  });

  router.post("/:id/branches", async (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    const boardId = c.req.param("id");
    const main = db.getBoard(boardId);
    if (!main) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = CreateBranchSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: parsed.error.issues[0]?.message || "Invalid branch name." }, 400);
    }
    if (parsed.data.name === "main") {
      return c.json({ error: "RESERVED_BRANCH", message: "'main' already exists." }, 400);
    }
    const sourceName = parsed.data.fromBranch || "main";
    const source = readBranchDoc(db, boardId, sourceName);
    if (!source) {
      return c.json({ error: "NOT_FOUND", message: `Source branch "${sourceName}" not found.` }, 404);
    }
    const actor = getPrincipal(c).actor;
    const res = db.createBranch({
      boardId,
      name: parsed.data.name,
      baseVersion: source.version,
      baseDoc: source.doc,
      createdBy: actor,
    });
    if (!res.ok) {
      return c.json({ error: res.error, message: res.message }, res.status);
    }
    db.appendAudit("branch.created", actor, boardId, { branch: parsed.data.name, fromBranch: sourceName });
    return c.json(res.data, 201);
  });

  function decodeBranchName(raw: string): string | null {
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  }

  router.get("/:id/branches/:name", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const boardId = c.req.param("id");
    const name = decodeBranchName(c.req.param("name"));
    if (name === null) {
      return c.json({ error: "INVALID_BRANCH_NAME", message: "Malformed branch name encoding." }, 400);
    }
    const br = readBranchDoc(db, boardId, name);
    if (!br) return c.json({ error: "NOT_FOUND", message: `Branch "${name}" not found.` }, 404);
    return c.json({ id: boardId, branch: br.name, version: br.version, updatedAt: br.updatedAt, document: br.doc });
  });

  router.put("/:id/branches/:name", async (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    const boardId = c.req.param("id");
    const name = decodeBranchName(c.req.param("name"));
    if (name === null) {
      return c.json({ error: "INVALID_BRANCH_NAME", message: "Malformed branch name encoding." }, 400);
    }
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = SaveBranchDocSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: "expectedVersion and document required." }, 400);
    }
    const validation = validateBoardDocument(parsed.data.document);
    if (!validation.ok) {
      return c.json({ error: validation.error, message: validation.details }, validation.status);
    }
    if (validation.value.id !== boardId) {
      return c.json(
        {
          error: "BOARD_ID_MISMATCH",
          message: `Document id "${validation.value.id}" does not match route id "${boardId}".`,
        },
        400,
      );
    }
    if (name === "main") {
      if (!hasScope(c, "admin")) return forbidScope(c, "admin");
      const saved = db.updateBoard(boardId, parsed.data.expectedVersion, validation.value);
      if (!saved.ok) {
        return c.json(
          {
            error: saved.kind,
            message: saved.kind === "NOT_FOUND" ? "Board not found." : "Version conflict.",
            ...(saved.kind === "VERSION_CONFLICT"
              ? { serverVersion: saved.serverVersion, serverUpdatedAt: saved.serverUpdatedAt }
              : {}),
          },
          saved.kind === "NOT_FOUND" ? 404 : 409,
        );
      }
      return c.json({ id: boardId, branch: "main", version: saved.version, updatedAt: saved.updatedAt });
    }
    const saved = db.updateBranch(boardId, name, parsed.data.expectedVersion, validation.value);
    if (!saved.ok) {
      return c.json(
        {
          error: saved.error,
          message: saved.message,
          ...(saved.serverVersion !== undefined
            ? { serverVersion: saved.serverVersion, serverUpdatedAt: saved.serverUpdatedAt }
            : {}),
        },
        saved.status,
      );
    }
    return c.json({ id: boardId, branch: name, version: saved.data.version, updatedAt: saved.data.updatedAt });
  });

  router.post("/:id/branches/merge-preview", async (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const boardId = c.req.param("id");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = MergePreviewSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: "sourceBranch and targetBranch required." }, 400);
    }
    const src = readBranchDoc(db, boardId, parsed.data.sourceBranch);
    const tgt = readBranchDoc(db, boardId, parsed.data.targetBranch);
    if (!src || !tgt) {
      return c.json({ error: "NOT_FOUND", message: "Source or target branch not found." }, 404);
    }
    const baseDoc = parsed.data.sourceBranch !== "main" ? src.baseDoc : tgt.baseDoc;
    const preview = mergeBoardBranches(baseDoc, tgt.doc, src.doc, {
      targetBranch: parsed.data.targetBranch,
      sourceBranch: parsed.data.sourceBranch,
      resolutions: parsed.data.resolutions,
    });
    return c.json(preview);
  });

  router.post("/:id/branches/merge", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const boardId = c.req.param("id");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = MergePreviewSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json({ error: "INVALID_REQUEST", message: "sourceBranch and targetBranch required." }, 400);
    }
    if (parsed.data.sourceBranch === parsed.data.targetBranch) {
      return c.json({ error: "SAME_BRANCH", message: "Cannot merge a branch into itself." }, 400);
    }
    const merged = db.mergeBranchAtomic({
      boardId,
      sourceBranch: parsed.data.sourceBranch,
      targetBranch: parsed.data.targetBranch,
      resolutions: parsed.data.resolutions,
      expectedTargetVersion: parsed.data.expectedTargetVersion,
      expectedSourceVersion: parsed.data.expectedSourceVersion,
      actor: getPrincipal(c).actor,
    });
    if (!merged.ok) {
      return c.json(
        {
          error: merged.error,
          message: merged.message,
          ...(merged.preview ? { preview: merged.preview } : {}),
          ...(merged.serverVersion !== undefined
            ? { serverVersion: merged.serverVersion, serverUpdatedAt: merged.serverUpdatedAt }
            : {}),
        },
        merged.status,
      );
    }
    logger.info(
      {
        boardId,
        source: parsed.data.sourceBranch,
        target: parsed.data.targetBranch,
        version: merged.data.version,
      },
      "board branch merged",
    );
    return c.json({
      ok: true,
      targetBranch: merged.data.targetBranch,
      version: merged.data.version,
      updatedAt: merged.data.updatedAt,
      autoMergedCount: merged.data.autoMergedCount,
    });
  });
}
