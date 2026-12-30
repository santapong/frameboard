import { Hono } from "hono";
import { z } from "zod";
import { forbidScope, generateAgentToken, getPrincipal, hasScope } from "../auth.js";
import { decryptSecret, encryptSecret, isPersistentEncryptionConfigured } from "../crypto.js";
import type { BoardDatabase } from "../db.js";
import { parseRepoSlug, pushBoardToGitHub } from "../githubSync.js";
import { logger } from "../logger.js";

const CreateTokenSchema = z.object({
  label: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(80)),
  actor: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(60)),
  scopes: z
    .array(z.enum(["read", "propose", "presence"]))
    .min(1)
    .max(3)
    .default(["read", "propose", "presence"]),
});

const GitHubLinkSchema = z.object({
  repo: z.string().min(3).max(160),
  baseBranch: z
    .string()
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .min(1)
        .max(100)
        .regex(/^[A-Za-z0-9/_.-]+$/, "Invalid branch name.")
        .refine(
          (s) => !s.includes("..") && !s.startsWith("/") && !s.endsWith("/") && !s.endsWith(".lock"),
          "Unsafe branch name.",
        ),
    )
    .default("main"),
  filePath: z
    .string()
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .max(260)
        .refine(
          (s) => !s.includes("..") && !s.includes("\\"),
          "File path cannot contain '..' or backslashes.",
        ),
    )
    .default(""),
  autoPr: z.boolean().default(true),
  token: z.string().max(400).optional(), // Optional; omitted keeps existing encrypted token.
  clearToken: z.boolean().optional(),
});

const GitHubSyncRequestSchema = z.object({
  idempotencyKey: z.string().min(4).max(100),
  branchName: z.string().max(120).optional(),
  commitMessage: z.string().max(200).optional(),
  prTitle: z.string().max(200).optional(),
});

export function createTokensRouter(db: BoardDatabase): Hono {
  const router = new Hono();

  router.get("/", (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    return c.json({ tokens: db.listTokens() });
  });

  router.post("/", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = CreateTokenSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "INVALID_REQUEST", message: parsed.error.issues[0]?.message || "Invalid token request." },
        400,
      );
    }
    const gen = generateAgentToken();
    const scope = [...new Set(parsed.data.scopes)].join(",");
    const created = db.createToken({
      label: parsed.data.label,
      actor: parsed.data.actor,
      scope,
      prefix: gen.prefix,
      tokenHash: gen.hash,
    });
    const p = getPrincipal(c);
    db.appendAudit("token.created", p.actor, null, { tokenId: created.id, actor: created.actor, scope });
    logger.info({ tokenId: created.id, actor: created.actor, scope }, "scoped agent token created");
    // Return raw token ONCE at creation time; only SHA-256 hash is stored in SQLite.
    return c.json({ ...created, token: gen.raw }, 201);
  });

  router.delete("/:tokenId", (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const tokenId = c.req.param("tokenId");
    const ok = db.revokeToken(tokenId);
    if (!ok) return c.json({ error: "NOT_FOUND", message: "Token not found or already revoked." }, 404);
    db.appendAudit("token.revoked", getPrincipal(c).actor, null, { tokenId });
    logger.info({ tokenId }, "scoped agent token revoked");
    return c.json({ id: tokenId, revoked: true });
  });

  return router;
}

export function createAuditRouter(db: BoardDatabase): Hono {
  const router = new Hono();

  router.get("/", (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const parsedLimit = Number.parseInt(c.req.query("limit") ?? "80", 10);
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 80, 1), 200);
    return c.json({ entries: db.listAudit(limit) });
  });

  return router;
}

export function mountGitHubRoutes(router: Hono, db: BoardDatabase): void {
  router.get("/:id/github", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const boardId = c.req.param("id");
    if (!db.getBoard(boardId)) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    const link = db.getGitHubLink(boardId);
    return c.json({
      encryptionKeyConfigured: isPersistentEncryptionConfigured(),
      link: link
        ? {
            repo: link.repo,
            baseBranch: link.baseBranch,
            filePath: link.filePath,
            autoPr: link.autoPr,
            hasToken: Boolean(link.tokenEnc),
            updatedAt: link.updatedAt,
          }
        : null,
      jobs: db.listSyncJobs(boardId, 20),
    });
  });

  router.put("/:id/github", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const boardId = c.req.param("id");
    if (!db.getBoard(boardId)) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = GitHubLinkSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "INVALID_REQUEST", message: parsed.error.issues[0]?.message || "Invalid GitHub link." },
        400,
      );
    }
    try {
      parseRepoSlug(parsed.data.repo);
    } catch (err) {
      return c.json({ error: "INVALID_REPO", message: (err as Error).message }, 400);
    }
    let tokenEnc: string | null | undefined;
    let ephemeralWarning = false;
    if (parsed.data.token && parsed.data.token.trim()) {
      const enc = encryptSecret(parsed.data.token.trim());
      tokenEnc = enc.ciphertext;
      ephemeralWarning = enc.ephemeral;
    } else if (parsed.data.clearToken) {
      tokenEnc = null;
    }
    db.upsertGitHubLink({
      boardId,
      repo: parsed.data.repo.trim(),
      baseBranch: parsed.data.baseBranch,
      filePath: parsed.data.filePath,
      autoPr: parsed.data.autoPr,
      ...(tokenEnc !== undefined ? { tokenEnc } : {}),
    });
    db.appendAudit("github.configured", getPrincipal(c).actor, boardId, {
      repo: parsed.data.repo.trim(),
      baseBranch: parsed.data.baseBranch,
      autoPr: parsed.data.autoPr,
      clearedToken: Boolean(parsed.data.clearToken && !(parsed.data.token && parsed.data.token.trim())),
    });
    return c.json({
      ok: true,
      warning: ephemeralWarning
        ? "FRAMEBOARD_ENCRYPTION_KEY is not set; stored token is encrypted with an ephemeral in-memory key and will not survive server restarts."
        : null,
    });
  });

  router.post("/:id/github/sync", async (c) => {
    if (!hasScope(c, "admin")) return forbidScope(c, "admin");
    const boardId = c.req.param("id");
    const board = db.getBoard(boardId);
    if (!board) return c.json({ error: "NOT_FOUND", message: "Board not found." }, 404);
    const link = db.getGitHubLink(boardId);
    if (!link) {
      return c.json(
        { error: "GITHUB_NOT_CONFIGURED", message: "Link a GitHub repository first." },
        400,
      );
    }
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ error: "INVALID_JSON", message: "Expected JSON body." }, 400);
    }
    const parsed = GitHubSyncRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return c.json(
        { error: "INVALID_REQUEST", message: parsed.error.issues[0]?.message || "idempotencyKey required." },
        400,
      );
    }

    // Strict idempotency: never double-commit a succeeded sync key.
    const existing = db.findSyncJob(boardId, parsed.data.idempotencyKey);
    if (existing && existing.status === "succeeded") {
      return c.json({ deduplicated: true, job: existing });
    }

    // Resolve and decrypt token before reserving so bad creds do not poison sync_jobs.
    const envToken = process.env.GITHUB_SYNC_TOKEN?.trim() || "";
    let token = envToken;
    if (link.tokenEnc) {
      try {
        token = decryptSecret(link.tokenEnc);
      } catch {
        return c.json(
          {
            error: "TOKEN_DECRYPT_FAILED",
            message: "Stored GitHub token cannot be decrypted (check FRAMEBOARD_ENCRYPTION_KEY). Re-save the token.",
          },
          400,
        );
      }
    }
    if (!token) {
      return c.json(
        { error: "MISSING_GITHUB_TOKEN", message: "Provide a GitHub fine-grained token (or set GITHUB_SYNC_TOKEN)." },
        400,
      );
    }

    const reservation = db.reserveSyncJob({
      boardId,
      idempotencyKey: parsed.data.idempotencyKey,
      branch: parsed.data.branchName || link.baseBranch,
    });
    if (reservation.kind !== "reserved") {
      if (reservation.kind === "deduplicated") {
        return c.json({ deduplicated: true, job: reservation.job });
      }
      return c.json(
        {
          error: "SYNC_IN_PROGRESS",
          message: "A GitHub sync with this idempotency key is already in progress.",
          job: reservation.job,
        },
        409,
      );
    }

    try {
      const result = await pushBoardToGitHub({
        repo: link.repo,
        baseBranch: link.baseBranch,
        filePath: link.filePath,
        token,
        boardDoc: board.document,
        boardVersion: board.version,
        autoPr: link.autoPr,
        branchName: parsed.data.branchName,
        commitMessage: parsed.data.commitMessage,
        prTitle: parsed.data.prTitle,
      });
      const job = db.completeSyncJob(reservation.id, {
        status: "succeeded",
        branch: result.branch,
        commitSha: result.commitSha,
        prUrl: result.prUrl,
      });
      db.appendAudit("github.push", getPrincipal(c).actor, boardId, {
        repo: link.repo,
        branch: result.branch,
        commitSha: result.commitSha,
        prUrl: result.prUrl,
      });
      logger.info({ boardId, repo: link.repo, branch: result.branch, commitSha: result.commitSha }, "github sync succeeded");
      return c.json({ deduplicated: false, result, job });
    } catch (err) {
      const message = err instanceof Error ? err.message : "GitHub sync failed.";
      const partial = err as { commitSha?: string; branch?: string } | null;
      const job = db.completeSyncJob(reservation.id, {
        status: "failed",
        branch: partial?.branch || parsed.data.branchName || link.baseBranch,
        commitSha: partial?.commitSha ?? null,
        error: message,
      });
      db.appendAudit("github.failed", getPrincipal(c).actor, boardId, {
        repo: link.repo,
        error: message,
        ...(partial?.commitSha ? { commitSha: partial.commitSha } : {}),
      });
      logger.error({ boardId, repo: link.repo, err: message }, "github sync failed");
      return c.json({ error: "GITHUB_SYNC_FAILED", message, job }, 502);
    }
  });
}
