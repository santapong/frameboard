import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { lintBoard, resolveBoardLens } from "../shared/boardLint.js";
import {
  mergeBoardBranches,
  type ConflictResolutionChoice,
  type MergePreviewResult,
} from "../shared/branchMerge.js";
import { applyPatchOperations, type PatchImpact } from "../shared/patches.js";
import {
  BoardLensSchema,
  SCHEMA_VERSION,
  createBlankBoard,
  migrateV1ToV2,
  type BoardDocument,
  type BoardLens,
} from "../shared/schema.js";

export interface BoardGitHubStatus {
  repo: string | null;
  baseBranch: string | null;
  status: "none" | "linked" | "synced" | "failed";
  lastCommitSha: string | null;
  lastPrUrl: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface BoardSummary {
  id: string;
  title: string;
  schemaVersion: number;
  version: number;
  frameCount: number;
  nodeCount: number;
  edgeCount: number;
  branchCount: number;
  openCommentCount: number;
  pendingProposalCount: number;
  frameTitles: string[];
  tags: string[];
  group: string | null;
  lens: BoardLens;
  depthScore: number;
  lintWarnings: number;
  lintRecommendations: number;
  github: BoardGitHubStatus;
  updatedAt: string;
}

export interface BoardRecord {
  id: string;
  version: number;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  document: BoardDocument;
}

export interface RevisionSummary {
  id: string;
  boardId: string;
  version: number;
  source: string;
  summary: string;
  frameCount: number;
  nodeCount: number;
  createdAt: string;
}

export interface RevisionRecord extends RevisionSummary {
  document: BoardDocument;
}

export interface ProposalRecord {
  id: string;
  boardId: string;
  actor: string;
  summary: string;
  baseVersion: number;
  stale: boolean;
  status: "pending" | "applied" | "rejected";
  ops: unknown[];
  impact: PatchImpact;
  rejectReason: string | null;
  appliedVersion: number | null;
  createdAt: string;
  resolvedAt: string | null;
}

export type UpdateBoardResult =
  | { ok: true; id: string; version: number; updatedAt: string }
  | { ok: false; kind: "NOT_FOUND" }
  | {
      ok: false;
      kind: "VERSION_CONFLICT";
      serverVersion: number;
      serverUpdatedAt: string;
    };

export type MutationTxResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 400 | 404 | 409 | 422; error: string; message: string; serverVersion?: number; serverUpdatedAt?: string };

interface RawBoardRow {
  id: string;
  title: string;
  schema_version: number;
  version: number;
  doc_json: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

interface RawRevisionRow {
  id: string;
  board_id: string;
  version: number;
  source: string;
  summary: string;
  doc_json: string;
  created_at: string;
}

interface RawProposalRow {
  id: string;
  board_id: string;
  actor: string;
  summary: string;
  base_version: number;
  ops_json: string;
  impact_json: string;
  status: "pending" | "applied" | "rejected";
  reject_reason: string | null;
  applied_version: number | null;
  created_at: string;
  resolved_at: string | null;
}

const MAX_REGULAR_REVISIONS = 30; // Locked Q7 (2026-12-23).

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const tag = item.trim().toLowerCase().slice(0, 32);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 20) break;
  }
  return out;
}

function summarizeDoc(docJson: string): {
  frameCount: number;
  nodeCount: number;
  edgeCount: number;
  openCommentCount: number;
  frameTitles: string[];
  tags: string[];
  group: string | null;
  lens: BoardLens;
  depthScore: number;
  lintWarnings: number;
  lintRecommendations: number;
} {
  try {
    const parsed = JSON.parse(docJson) as {
      schemaVersion?: number;
      nodes?: Array<{ kind?: string; data?: { title?: string; order?: number } }>;
      edges?: unknown[];
      comments?: Array<{ resolved?: boolean }>;
      metadata?: { tags?: unknown; group?: unknown; lens?: unknown };
    };
    const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
    const frames = nodes
      .filter((n) => n.kind === "frame")
      .sort((a, b) => Number(a.data?.order ?? 0) - Number(b.data?.order ?? 0));
    const frameTitles = frames
      .map((f) => (typeof f.data?.title === "string" ? f.data.title.trim() : ""))
      .filter(Boolean)
      .slice(0, 3);
    const edges = Array.isArray(parsed.edges) ? parsed.edges : [];
    const comments = Array.isArray(parsed.comments) ? parsed.comments : [];
    const openCommentCount = comments.filter((c) => !c?.resolved).length;
    const rawGroup = typeof parsed.metadata?.group === "string" ? parsed.metadata.group.trim() : "";
    const lensCheck = BoardLensSchema.safeParse(parsed.metadata?.lens);
    const lens: BoardLens = lensCheck.success ? lensCheck.data : "engineering";
    let depthScore = 100;
    let lintWarnings = 0;
    let lintRecommendations = 0;
    try {
      const migrated = parseMigratedDoc(docJson);
      const lint = lintBoard(migrated, lens);
      depthScore = lint.summary.depthScore;
      lintWarnings = lint.summary.warnings;
      lintRecommendations = lint.summary.recommendations;
    } catch {
      // Keep safe defaults if a legacy doc cannot be linted cleanly.
    }
    return {
      frameCount: frames.length,
      nodeCount: nodes.length,
      edgeCount: edges.length,
      openCommentCount,
      frameTitles,
      tags: normalizeTags(parsed.metadata?.tags),
      group: rawGroup ? rawGroup.slice(0, 60) : null,
      lens,
      depthScore,
      lintWarnings,
      lintRecommendations,
    };
  } catch {
    return {
      frameCount: 0,
      nodeCount: 0,
      edgeCount: 0,
      openCommentCount: 0,
      frameTitles: [],
      tags: [],
      group: null,
      lens: "engineering",
      depthScore: 100,
      lintWarnings: 0,
      lintRecommendations: 0,
    };
  }
}

function countDoc(docJson: string): { frameCount: number; nodeCount: number } {
  const s = summarizeDoc(docJson);
  return { frameCount: s.frameCount, nodeCount: s.nodeCount };
}

function parseMigratedDoc(docJson: string): BoardDocument {
  const raw = JSON.parse(docJson) as Record<string, unknown>;
  if (raw && raw.schemaVersion === 1) {
    return migrateV1ToV2(raw) as unknown as BoardDocument;
  }
  return raw as unknown as BoardDocument;
}

export class BoardDatabase {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ":memory:") {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;

      CREATE TABLE IF NOT EXISTS boards (
        id             TEXT PRIMARY KEY,
        title          TEXT NOT NULL,
        schema_version INTEGER NOT NULL DEFAULT 1,
        version        INTEGER NOT NULL DEFAULT 1,
        doc_json       TEXT NOT NULL,
        created_at     TEXT NOT NULL,
        updated_at     TEXT NOT NULL,
        deleted_at     TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_boards_updated_at
        ON boards (updated_at DESC)
        WHERE deleted_at IS NULL;

      CREATE TABLE IF NOT EXISTS board_revisions (
        id         TEXT PRIMARY KEY,
        board_id   TEXT NOT NULL REFERENCES boards(id),
        version    INTEGER NOT NULL,
        source     TEXT NOT NULL,
        summary    TEXT NOT NULL,
        doc_json   TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_revisions_board_created
        ON board_revisions (board_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS board_proposals (
        id              TEXT PRIMARY KEY,
        board_id        TEXT NOT NULL REFERENCES boards(id),
        actor           TEXT NOT NULL,
        summary         TEXT NOT NULL,
        base_version    INTEGER NOT NULL,
        ops_json        TEXT NOT NULL,
        impact_json     TEXT NOT NULL,
        status          TEXT NOT NULL DEFAULT 'pending',
        reject_reason   TEXT,
        applied_version INTEGER,
        created_at      TEXT NOT NULL,
        resolved_at     TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_proposals_board_status
        ON board_proposals (board_id, status, created_at DESC);

      CREATE TABLE IF NOT EXISTS media_blobs (
        hash       TEXT PRIMARY KEY,
        mime       TEXT NOT NULL,
        bytes      BLOB NOT NULL,
        size_bytes INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS auth_tokens (
        id           TEXT PRIMARY KEY,
        label        TEXT NOT NULL,
        actor        TEXT NOT NULL,
        scope        TEXT NOT NULL,
        prefix       TEXT NOT NULL,
        token_hash   TEXT UNIQUE NOT NULL,
        created_at   TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at   TEXT
      );

      CREATE TABLE IF NOT EXISTS github_links (
        board_id    TEXT PRIMARY KEY REFERENCES boards(id),
        repo        TEXT NOT NULL,
        base_branch TEXT NOT NULL,
        file_path   TEXT NOT NULL,
        auto_pr     INTEGER NOT NULL DEFAULT 1,
        token_enc   TEXT,
        updated_at  TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_jobs (
        id              TEXT PRIMARY KEY,
        board_id        TEXT NOT NULL REFERENCES boards(id),
        idempotency_key TEXT NOT NULL,
        branch          TEXT NOT NULL,
        commit_sha      TEXT,
        pr_url          TEXT,
        status          TEXT NOT NULL,
        error           TEXT,
        created_at      TEXT NOT NULL,
        UNIQUE(board_id, idempotency_key)
      );

      CREATE INDEX IF NOT EXISTS idx_sync_jobs_board
        ON sync_jobs (board_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS audit_logs (
        id         TEXT PRIMARY KEY,
        event      TEXT NOT NULL,
        actor      TEXT,
        board_id   TEXT,
        meta_json  TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_audit_logs_created
        ON audit_logs (created_at DESC);

      CREATE TABLE IF NOT EXISTS board_branches (
        id            TEXT PRIMARY KEY,
        board_id      TEXT NOT NULL REFERENCES boards(id),
        name          TEXT NOT NULL,
        base_version  INTEGER NOT NULL,
        base_doc_json TEXT NOT NULL,
        doc_json      TEXT NOT NULL,
        version       INTEGER NOT NULL DEFAULT 1,
        created_by    TEXT NOT NULL,
        created_at    TEXT NOT NULL,
        updated_at    TEXT NOT NULL,
        UNIQUE(board_id, name)
      );

      CREATE INDEX IF NOT EXISTS idx_branches_board
        ON board_branches (board_id, updated_at DESC);
    `);
  }

  getRawDb(): DatabaseSync {
    return this.db;
  }

  ping(): boolean {
    try {
      const row = this.db.prepare("SELECT 1 AS ok").get() as
        | { ok: number }
        | undefined;
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  close(): void {
    this.db.close();
  }

  private withImmediateTransaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (err) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
        // Ignore rollback error after failed/closed state.
      }
      throw err;
    }
  }

  private insertRevision(
    boardId: string,
    version: number,
    source: string,
    summary: string,
    docJson: string,
    createdAt: string,
  ): void {
    const revId = `rev_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    this.db
      .prepare(
        `INSERT INTO board_revisions (id, board_id, version, source, summary, doc_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(revId, boardId, version, source, summary, docJson, createdAt);
    this.pruneRevisions(boardId);
  }

  /**
   * Locked Q7 retention: keep last 30 manual/patch snapshots per board,
   * plus ALL pre-restore and pre-apply snapshots.
   */
  private pruneRevisions(boardId: string): void {
    this.db
      .prepare(
        `DELETE FROM board_revisions
         WHERE board_id = ?
           AND source NOT IN ('pre-restore', 'pre-apply')
           AND id NOT IN (
             SELECT id FROM board_revisions
             WHERE board_id = ?
               AND source NOT IN ('pre-restore', 'pre-apply')
             ORDER BY created_at DESC, rowid DESC
             LIMIT ?
           )`,
      )
      .run(boardId, boardId, MAX_REGULAR_REVISIONS);
  }

  private getRawBoard(id: string): RawBoardRow | undefined {
    return this.db
      .prepare(
        `SELECT id, title, schema_version, version, doc_json, created_at, updated_at, deleted_at
         FROM boards
         WHERE id = ? AND deleted_at IS NULL`,
      )
      .get(id) as unknown as RawBoardRow | undefined;
  }

  listBoards(): BoardSummary[] {
    const rows = this.db
      .prepare(
        `SELECT b.id, b.title, b.schema_version, b.version, b.doc_json, b.updated_at,
                (SELECT COUNT(*) FROM board_proposals p WHERE p.board_id = b.id AND p.status = 'pending') AS pending_count,
                (SELECT COUNT(*) FROM board_branches br WHERE br.board_id = b.id) AS branch_count,
                gl.repo AS gh_repo,
                gl.base_branch AS gh_base_branch,
                sj.status AS gh_last_status,
                sj.commit_sha AS gh_last_sha,
                sj.pr_url AS gh_last_pr,
                sj.created_at AS gh_last_at,
                sj.error AS gh_last_err
         FROM boards b
         LEFT JOIN github_links gl ON gl.board_id = b.id
         LEFT JOIN sync_jobs sj ON sj.id = (
           SELECT sj2.id FROM sync_jobs sj2
           WHERE sj2.board_id = b.id
           ORDER BY sj2.created_at DESC, sj2.rowid DESC
           LIMIT 1
         )
         WHERE b.deleted_at IS NULL
         ORDER BY b.updated_at DESC, b.id ASC`,
      )
      .all() as unknown as Array<
      Pick<
        RawBoardRow,
        "id" | "title" | "schema_version" | "version" | "doc_json" | "updated_at"
      > & {
        pending_count: number;
        branch_count: number;
        gh_repo: string | null;
        gh_base_branch: string | null;
        gh_last_status: string | null;
        gh_last_sha: string | null;
        gh_last_pr: string | null;
        gh_last_at: string | null;
        gh_last_err: string | null;
      }
    >;

    return rows.map((row) => {
      const summary = summarizeDoc(row.doc_json);
      let ghStatus: BoardGitHubStatus["status"] = "none";
      if (row.gh_repo) {
        if (row.gh_last_status === "succeeded") ghStatus = "synced";
        else if (row.gh_last_status === "failed") ghStatus = "failed";
        else ghStatus = "linked";
      }
      return {
        id: row.id,
        title: row.title,
        schemaVersion: row.schema_version,
        version: row.version,
        frameCount: summary.frameCount,
        nodeCount: summary.nodeCount,
        edgeCount: summary.edgeCount,
        branchCount: Number(row.branch_count || 0),
        openCommentCount: summary.openCommentCount,
        pendingProposalCount: Number(row.pending_count || 0),
        frameTitles: summary.frameTitles,
        tags: summary.tags,
        group: summary.group,
        lens: summary.lens,
        depthScore: summary.depthScore,
        lintWarnings: summary.lintWarnings,
        lintRecommendations: summary.lintRecommendations,
        github: {
          repo: row.gh_repo ?? null,
          baseBranch: row.gh_base_branch ?? null,
          status: ghStatus,
          lastCommitSha: row.gh_last_sha ?? null,
          lastPrUrl: row.gh_last_pr ?? null,
          lastSyncedAt: row.gh_last_at ?? null,
          lastError: row.gh_last_err ?? null,
        },
        updatedAt: row.updated_at,
      };
    });
  }

  updateBoardMetadata(
    id: string,
    patch: { tags?: string[]; group?: string | null; lens?: BoardLens },
  ): {
    id: string;
    tags: string[];
    group: string | null;
    lens: BoardLens;
    version: number;
    updatedAt: string;
  } | null {
    const now = new Date().toISOString();
    return this.withImmediateTransaction(() => {
      const existing = this.getRawBoard(id);
      if (!existing) return null;
      const doc = parseMigratedDoc(existing.doc_json);
      const nextMeta: Record<string, unknown> = { ...(doc.metadata ?? {}) };
      if (patch.tags !== undefined) {
        const cleaned = normalizeTags(patch.tags);
        if (cleaned.length > 0) nextMeta.tags = cleaned;
        else delete nextMeta.tags;
      }
      if (patch.group !== undefined) {
        const cleanedGroup = (patch.group ?? "").trim().slice(0, 60);
        if (cleanedGroup) nextMeta.group = cleanedGroup;
        else delete nextMeta.group;
      }
      if (patch.lens !== undefined) {
        nextMeta.lens = patch.lens;
      }
      const nextDoc: BoardDocument = {
        ...doc,
        metadata: nextMeta as BoardDocument["metadata"],
      };
      const nextVersion = existing.version + 1;
      this.db
        .prepare(
          `UPDATE boards
           SET doc_json = ?,
               version = ?,
               updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`,
        )
        .run(JSON.stringify(nextDoc), nextVersion, now, id);
      return {
        id,
        tags: normalizeTags(nextMeta.tags),
        group: typeof nextMeta.group === "string" ? nextMeta.group : null,
        lens: resolveBoardLens(nextDoc),
        version: nextVersion,
        updatedAt: now,
      };
    });
  }

  createBoard(title: string, initialDocument?: BoardDocument): BoardRecord {
    const id = `b_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const now = new Date().toISOString();
    const doc: BoardDocument = initialDocument
      ? {
          ...initialDocument,
          id,
          title: title.trim(),
          schemaVersion: SCHEMA_VERSION,
        }
      : createBlankBoard(id, title);

    const docJson = JSON.stringify(doc);
    this.db
      .prepare(
        `INSERT INTO boards (id, title, schema_version, version, doc_json, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, 1, ?, ?, ?, NULL)`,
      )
      .run(id, doc.title, doc.schemaVersion, docJson, now, now);

    return {
      id,
      version: 1,
      schemaVersion: doc.schemaVersion,
      createdAt: now,
      updatedAt: now,
      document: doc,
    };
  }

  getBoard(id: string): BoardRecord | null {
    const row = this.getRawBoard(id);
    if (!row) return null;
    const document = parseMigratedDoc(row.doc_json);
    return {
      id: row.id,
      version: row.version,
      schemaVersion: document.schemaVersion,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      document,
    };
  }

  updateBoard(
    id: string,
    expectedVersion: number,
    document: BoardDocument,
  ): UpdateBoardResult {
    const now = new Date().toISOString();
    const docJson = JSON.stringify(document);

    return this.withImmediateTransaction(() => {
      const existing = this.getRawBoard(id);
      if (!existing) {
        return { ok: false, kind: "NOT_FOUND" } as UpdateBoardResult;
      }
      if (existing.version !== expectedVersion) {
        return {
          ok: false,
          kind: "VERSION_CONFLICT",
          serverVersion: existing.version,
          serverUpdatedAt: existing.updated_at,
        } as UpdateBoardResult;
      }

      this.insertRevision(
        id,
        existing.version,
        "manual",
        `Snapshot before v${expectedVersion + 1}`,
        existing.doc_json,
        now,
      );

      this.db
        .prepare(
          `UPDATE boards
           SET title = ?,
               schema_version = ?,
               version = version + 1,
               doc_json = ?,
               updated_at = ?
           WHERE id = ?
             AND deleted_at IS NULL
             AND version = ?`,
        )
        .run(
          document.title,
          document.schemaVersion,
          docJson,
          now,
          id,
          expectedVersion,
        );

      return {
        ok: true,
        id,
        version: expectedVersion + 1,
        updatedAt: now,
      } as UpdateBoardResult;
    });
  }

  softDeleteBoard(id: string): boolean {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `UPDATE boards SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
      )
      .run(now, now, id);
    return Number(result.changes) === 1;
  }

  listRevisions(boardId: string): RevisionSummary[] {
    const rows = this.db
      .prepare(
        `SELECT id, board_id, version, source, summary, doc_json, created_at
         FROM board_revisions
         WHERE board_id = ?
         ORDER BY created_at DESC, rowid DESC`,
      )
      .all(boardId) as unknown as RawRevisionRow[];

    return rows.map((row) => {
      const counts = countDoc(row.doc_json);
      return {
        id: row.id,
        boardId: row.board_id,
        version: row.version,
        source: row.source,
        summary: row.summary,
        frameCount: counts.frameCount,
        nodeCount: counts.nodeCount,
        createdAt: row.created_at,
      };
    });
  }

  getRevision(boardId: string, revId: string): RevisionRecord | null {
    if (!this.getRawBoard(boardId)) return null;
    const row = this.db
      .prepare(
        `SELECT id, board_id, version, source, summary, doc_json, created_at
         FROM board_revisions
         WHERE board_id = ? AND id = ?`,
      )
      .get(boardId, revId) as unknown as RawRevisionRow | undefined;
    if (!row) return null;
    const counts = countDoc(row.doc_json);
    return {
      id: row.id,
      boardId: row.board_id,
      version: row.version,
      source: row.source,
      summary: row.summary,
      frameCount: counts.frameCount,
      nodeCount: counts.nodeCount,
      createdAt: row.created_at,
      document: parseMigratedDoc(row.doc_json),
    };
  }

  restoreRevisionAtomic(
    boardId: string,
    revId: string,
    expectedVersion: number,
  ): MutationTxResult<{ id: string; version: number; restoredFromVersion: number; updatedAt: string }> {
    const now = new Date().toISOString();
    return this.withImmediateTransaction(() => {
      const board = this.getRawBoard(boardId);
      if (!board) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }
      if (board.version !== expectedVersion) {
        return {
          ok: false,
          status: 409,
          error: "VERSION_CONFLICT",
          message: "Board changed before restore completed.",
          serverVersion: board.version,
          serverUpdatedAt: board.updated_at,
        };
      }
      const rev = this.db
        .prepare(
          `SELECT id, board_id, version, source, summary, doc_json, created_at
           FROM board_revisions WHERE board_id = ? AND id = ?`,
        )
        .get(boardId, revId) as unknown as RawRevisionRow | undefined;
      if (!rev) {
        return { ok: false, status: 404, error: "REVISION_NOT_FOUND", message: "Revision not found." };
      }

      const restoredDoc = parseMigratedDoc(rev.doc_json);
      this.insertRevision(
        boardId,
        board.version,
        "pre-restore",
        `Pre-restore backup before restoring v${rev.version}`,
        board.doc_json,
        now,
      );

      this.db
        .prepare(
          `UPDATE boards
           SET title = ?, schema_version = ?, version = version + 1, doc_json = ?, updated_at = ?
           WHERE id = ? AND version = ?`,
        )
        .run(
          restoredDoc.title,
          restoredDoc.schemaVersion,
          JSON.stringify(restoredDoc),
          now,
          boardId,
          expectedVersion,
        );

      return {
        ok: true,
        data: {
          id: boardId,
          version: expectedVersion + 1,
          restoredFromVersion: rev.version,
          updatedAt: now,
        },
      };
    });
  }

  private mapProposal(row: RawProposalRow, currentBoardVersion: number): ProposalRecord {
    return {
      id: row.id,
      boardId: row.board_id,
      actor: row.actor,
      summary: row.summary,
      baseVersion: row.base_version,
      stale: row.status === "pending" && row.base_version !== currentBoardVersion,
      status: row.status,
      ops: JSON.parse(row.ops_json) as unknown[],
      impact: JSON.parse(row.impact_json) as PatchImpact,
      rejectReason: row.reject_reason,
      appliedVersion: row.applied_version,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
    };
  }

  createProposal(
    boardId: string,
    actor: string,
    summary: string,
    baseVersion: number,
    rawOps: unknown[],
  ): MutationTxResult<ProposalRecord> {
    const now = new Date().toISOString();
    return this.withImmediateTransaction(() => {
      const board = this.getRawBoard(boardId);
      if (!board) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }
      if (board.version !== baseVersion) {
        return {
          ok: false,
          status: 409,
          error: "VERSION_CONFLICT",
          message: `Proposal baseVersion v${baseVersion} does not match current board v${board.version}. Re-read the board first.`,
          serverVersion: board.version,
          serverUpdatedAt: board.updated_at,
        };
      }
      const currentDoc = parseMigratedDoc(board.doc_json);
      const dryRun = applyPatchOperations(currentDoc, rawOps);
      if (!dryRun.ok) {
        return {
          ok: false,
          status: dryRun.status,
          error: dryRun.error,
          message: dryRun.details,
        };
      }

      const id = `p_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
      this.db
        .prepare(
          `INSERT INTO board_proposals (id, board_id, actor, summary, base_version, ops_json, impact_json, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
        )
        .run(
          id,
          boardId,
          actor,
          summary,
          baseVersion,
          JSON.stringify(rawOps),
          JSON.stringify(dryRun.impact),
          now,
        );

      return {
        ok: true,
        data: {
          id,
          boardId,
          actor,
          summary,
          baseVersion,
          stale: false,
          status: "pending",
          ops: rawOps,
          impact: dryRun.impact,
          rejectReason: null,
          appliedVersion: null,
          createdAt: now,
          resolvedAt: null,
        },
      };
    });
  }

  listProposals(boardId: string, statusFilter?: string): ProposalRecord[] | null {
    const board = this.getRawBoard(boardId);
    if (!board) return null;

    const rows =
      statusFilter && ["pending", "applied", "rejected"].includes(statusFilter)
        ? (this.db
            .prepare(
              `SELECT * FROM board_proposals WHERE board_id = ? AND status = ? ORDER BY created_at DESC`,
            )
            .all(boardId, statusFilter) as unknown as RawProposalRow[])
        : (this.db
            .prepare(
              `SELECT * FROM board_proposals WHERE board_id = ? ORDER BY created_at DESC`,
            )
            .all(boardId) as unknown as RawProposalRow[]);

    return rows.map((row) => this.mapProposal(row, board.version));
  }

  getProposal(boardId: string, proposalId: string): ProposalRecord | null {
    const board = this.getRawBoard(boardId);
    if (!board) return null;
    const row = this.db
      .prepare(`SELECT * FROM board_proposals WHERE board_id = ? AND id = ?`)
      .get(boardId, proposalId) as unknown as RawProposalRow | undefined;
    if (!row) return null;
    return this.mapProposal(row, board.version);
  }

  applyProposalAtomic(
    boardId: string,
    proposalId: string,
    expectedVersion: number,
  ): MutationTxResult<{
    proposalId: string;
    version: number;
    updatedAt: string;
    impact: PatchImpact;
  }> {
    const now = new Date().toISOString();
    return this.withImmediateTransaction(() => {
      const board = this.getRawBoard(boardId);
      if (!board) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }
      const row = this.db
        .prepare(`SELECT * FROM board_proposals WHERE board_id = ? AND id = ?`)
        .get(boardId, proposalId) as unknown as RawProposalRow | undefined;
      if (!row) {
        return { ok: false, status: 404, error: "PROPOSAL_NOT_FOUND", message: "Proposal not found." };
      }
      if (row.status !== "pending") {
        return {
          ok: false,
          status: 409,
          error: "PROPOSAL_NOT_PENDING",
          message: `Proposal "${proposalId}" is already ${row.status}.`,
        };
      }
      if (board.version !== expectedVersion || row.base_version !== expectedVersion) {
        return {
          ok: false,
          status: 409,
          error: "STALE_PROPOSAL",
          message: `Proposal targets v${row.base_version}, but current board is v${board.version}. Reject or re-propose against v${board.version}.`,
          serverVersion: board.version,
          serverUpdatedAt: board.updated_at,
        };
      }

      const currentDoc = parseMigratedDoc(board.doc_json);
      const rawOps = JSON.parse(row.ops_json) as unknown[];
      const applied = applyPatchOperations(currentDoc, rawOps);
      if (!applied.ok) {
        return {
          ok: false,
          status: applied.status,
          error: applied.error,
          message: applied.details,
        };
      }

      this.insertRevision(
        boardId,
        board.version,
        "pre-apply",
        `Pre-apply backup for ${row.actor}: ${row.summary}`,
        board.doc_json,
        now,
      );

      const nextVersion = board.version + 1;
      this.db
        .prepare(
          `UPDATE boards
           SET title = ?, schema_version = ?, version = ?, doc_json = ?, updated_at = ?
           WHERE id = ? AND version = ?`,
        )
        .run(
          applied.doc.title,
          applied.doc.schemaVersion,
          nextVersion,
          JSON.stringify(applied.doc),
          now,
          boardId,
          expectedVersion,
        );

      this.db
        .prepare(
          `UPDATE board_proposals
           SET status = 'applied', applied_version = ?, resolved_at = ?
           WHERE id = ?`,
        )
        .run(nextVersion, now, proposalId);

      return {
        ok: true,
        data: {
          proposalId,
          version: nextVersion,
          updatedAt: now,
          impact: applied.impact,
        },
      };
    });
  }

  rejectProposal(
    boardId: string,
    proposalId: string,
    reason?: string,
  ): MutationTxResult<{ proposalId: string; status: "rejected" }> {
    const now = new Date().toISOString();
    return this.withImmediateTransaction(() => {
      if (!this.getRawBoard(boardId)) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }
      const row = this.db
        .prepare(`SELECT * FROM board_proposals WHERE board_id = ? AND id = ?`)
        .get(boardId, proposalId) as unknown as RawProposalRow | undefined;
      if (!row) {
        return { ok: false, status: 404, error: "PROPOSAL_NOT_FOUND", message: "Proposal not found." };
      }
      if (row.status !== "pending") {
        return {
          ok: false,
          status: 409,
          error: "PROPOSAL_NOT_PENDING",
          message: `Proposal "${proposalId}" is already ${row.status}.`,
        };
      }
      this.db
        .prepare(
          `UPDATE board_proposals SET status = 'rejected', reject_reason = ?, resolved_at = ? WHERE id = ?`,
        )
        .run(reason?.trim() || null, now, proposalId);

      return { ok: true, data: { proposalId, status: "rejected" } };
    });
  }

  applyDirectPatchAtomic(
    boardId: string,
    actor: string,
    summary: string,
    expectedVersion: number,
    rawOps: unknown[],
  ): MutationTxResult<{
    id: string;
    version: number;
    updatedAt: string;
    impact: PatchImpact;
    refMap: Record<string, string>;
  }> {
    const now = new Date().toISOString();
    return this.withImmediateTransaction(() => {
      const board = this.getRawBoard(boardId);
      if (!board) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }
      if (board.version !== expectedVersion) {
        return {
          ok: false,
          status: 409,
          error: "VERSION_CONFLICT",
          message: `Board is at v${board.version}, expected v${expectedVersion}.`,
          serverVersion: board.version,
          serverUpdatedAt: board.updated_at,
        };
      }
      const currentDoc = parseMigratedDoc(board.doc_json);
      const applied = applyPatchOperations(currentDoc, rawOps);
      if (!applied.ok) {
        return {
          ok: false,
          status: applied.status,
          error: applied.error,
          message: applied.details,
        };
      }

      this.insertRevision(
        boardId,
        board.version,
        `patch:${actor}`,
        summary,
        board.doc_json,
        now,
      );

      const nextVersion = board.version + 1;
      this.db
        .prepare(
          `UPDATE boards
           SET title = ?, schema_version = ?, version = ?, doc_json = ?, updated_at = ?
           WHERE id = ? AND version = ?`,
        )
        .run(
          applied.doc.title,
          applied.doc.schemaVersion,
          nextVersion,
          JSON.stringify(applied.doc),
          now,
          boardId,
          expectedVersion,
        );

      return {
        ok: true,
        data: {
          id: boardId,
          version: nextVersion,
          updatedAt: now,
          impact: applied.impact,
          refMap: applied.refMap,
        },
      };
    });
  }

  // --- Content-addressed Media Blobs (Slice 3A) ---
  putMediaBlob(hash: string, mime: string, bytes: Uint8Array): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO media_blobs (hash, mime, bytes, size_bytes, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(hash, mime, bytes, bytes.byteLength, new Date().toISOString());
  }

  getMediaBlob(hash: string): { mime: string; bytes: Uint8Array; sizeBytes: number } | null {
    const row = this.db
      .prepare(`SELECT mime, bytes, size_bytes FROM media_blobs WHERE hash = ?`)
      .get(hash) as { mime: string; bytes: Uint8Array; size_bytes: number } | undefined;
    if (!row) return null;
    return { mime: row.mime, bytes: new Uint8Array(row.bytes), sizeBytes: row.size_bytes };
  }

  // --- Scoped Agent / Personal Tokens (Slice 3C) ---
  createToken(input: {
    label: string;
    actor: string;
    scope: string;
    prefix: string;
    tokenHash: string;
  }) {
    const id = `tok_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO auth_tokens (id, label, actor, scope, prefix, token_hash, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.label, input.actor, input.scope, input.prefix, input.tokenHash, now);
    return { id, label: input.label, actor: input.actor, scope: input.scope, prefix: input.prefix, createdAt: now };
  }

  listTokens() {
    return this.db
      .prepare(
        `SELECT id, label, actor, scope, prefix, created_at, last_used_at, revoked_at
         FROM auth_tokens ORDER BY created_at DESC`,
      )
      .all() as Array<{
        id: string;
        label: string;
        actor: string;
        scope: string;
        prefix: string;
        created_at: string;
        last_used_at: string | null;
        revoked_at: string | null;
      }>;
  }

  findActiveTokenByHash(hash: string) {
    return (this.db
      .prepare(
        `SELECT id, label, actor, scope FROM auth_tokens
         WHERE token_hash = ? AND revoked_at IS NULL`,
      )
      .get(hash) as { id: string; label: string; actor: string; scope: string } | undefined) ?? null;
  }

  touchToken(id: string): void {
    this.db
      .prepare(`UPDATE auth_tokens SET last_used_at = ? WHERE id = ?`)
      .run(new Date().toISOString(), id);
  }

  revokeToken(id: string): boolean {
    const res = this.db
      .prepare(`UPDATE auth_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
      .run(new Date().toISOString(), id);
    return Number(res.changes) > 0;
  }

  // --- GitHub Sync Links & Idempotent Job Ledger (Slice 3D) ---
  getGitHubLink(boardId: string) {
    const row = this.db
      .prepare(
        `SELECT board_id, repo, base_branch, file_path, auto_pr, token_enc, updated_at
         FROM github_links WHERE board_id = ?`,
      )
      .get(boardId) as
      | {
          board_id: string;
          repo: string;
          base_branch: string;
          file_path: string;
          auto_pr: number;
          token_enc: string | null;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      boardId: row.board_id,
      repo: row.repo,
      baseBranch: row.base_branch,
      filePath: row.file_path,
      autoPr: row.auto_pr === 1,
      tokenEnc: row.token_enc,
      updatedAt: row.updated_at,
    };
  }

  upsertGitHubLink(input: {
    boardId: string;
    repo: string;
    baseBranch: string;
    filePath: string;
    autoPr: boolean;
    tokenEnc?: string | null;
  }): void {
    const now = new Date().toISOString();
    const existing = this.getGitHubLink(input.boardId);
    const nextToken = input.tokenEnc !== undefined ? input.tokenEnc : existing?.tokenEnc ?? null;
    this.db
      .prepare(
        `INSERT INTO github_links (board_id, repo, base_branch, file_path, auto_pr, token_enc, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(board_id) DO UPDATE SET
           repo = excluded.repo,
           base_branch = excluded.base_branch,
           file_path = excluded.file_path,
           auto_pr = excluded.auto_pr,
           token_enc = excluded.token_enc,
           updated_at = excluded.updated_at`,
      )
      .run(
        input.boardId,
        input.repo,
        input.baseBranch,
        input.filePath,
        input.autoPr ? 1 : 0,
        nextToken,
        now,
      );
  }

  findSyncJob(boardId: string, idempotencyKey: string) {
    return (this.db
      .prepare(
        `SELECT id, board_id, idempotency_key, branch, commit_sha, pr_url, status, error, created_at
         FROM sync_jobs WHERE board_id = ? AND idempotency_key = ?`,
      )
      .get(boardId, idempotencyKey) as
      | {
          id: string;
          board_id: string;
          idempotency_key: string;
          branch: string;
          commit_sha: string | null;
          pr_url: string | null;
          status: string;
          error: string | null;
          created_at: string;
        }
      | undefined) ?? null;
  }

  reserveSyncJob(input: {
    boardId: string;
    idempotencyKey: string;
    branch: string;
  }):
    | { kind: "reserved"; id: string }
    | {
        kind: "deduplicated" | "in_progress";
        job: {
          id: string;
          board_id: string;
          idempotency_key: string;
          branch: string;
          commit_sha: string | null;
          pr_url: string | null;
          status: string;
          error: string | null;
          created_at: string;
        };
      } {
    return this.withImmediateTransaction(() => {
      const existing = this.findSyncJob(input.boardId, input.idempotencyKey);
      if (existing) {
        if (existing.status === "succeeded") {
          return { kind: "deduplicated" as const, job: existing };
        }
        if (existing.status === "in_progress") {
          return { kind: "in_progress" as const, job: existing };
        }
        const now = new Date().toISOString();
        this.db
          .prepare(
            `UPDATE sync_jobs
             SET status = 'in_progress', branch = ?, commit_sha = NULL, pr_url = NULL, error = NULL, created_at = ?
             WHERE id = ?`,
          )
          .run(input.branch, now, existing.id);
        return { kind: "reserved" as const, id: existing.id };
      }
      const id = `sync_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO sync_jobs (id, board_id, idempotency_key, branch, commit_sha, pr_url, status, error, created_at)
           VALUES (?, ?, ?, ?, NULL, NULL, 'in_progress', NULL, ?)`,
        )
        .run(id, input.boardId, input.idempotencyKey, input.branch, now);
      return { kind: "reserved" as const, id };
    });
  }

  completeSyncJob(
    id: string,
    input: {
      status: "succeeded" | "failed";
      branch: string;
      commitSha?: string | null;
      prUrl?: string | null;
      error?: string | null;
    },
  ) {
    this.db
      .prepare(
        `UPDATE sync_jobs
         SET status = ?, branch = ?, commit_sha = ?, pr_url = ?, error = ?
         WHERE id = ?`,
      )
      .run(
        input.status,
        input.branch,
        input.commitSha ?? null,
        input.prUrl ?? null,
        input.error ?? null,
        id,
      );
    const row = this.db
      .prepare(
        `SELECT id, board_id, idempotency_key, branch, commit_sha, pr_url, status, error, created_at
         FROM sync_jobs WHERE id = ?`,
      )
      .get(id) as
      | {
          id: string;
          board_id: string;
          idempotency_key: string;
          branch: string;
          commit_sha: string | null;
          pr_url: string | null;
          status: string;
          error: string | null;
          created_at: string;
        }
      | undefined;
    return row ?? { id, ...input };
  }

  recordSyncJob(input: {
    boardId: string;
    idempotencyKey: string;
    branch: string;
    commitSha?: string | null;
    prUrl?: string | null;
    status: "succeeded" | "failed";
    error?: string | null;
  }) {
    const id = `sync_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO sync_jobs (id, board_id, idempotency_key, branch, commit_sha, pr_url, status, error, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.boardId,
        input.idempotencyKey,
        input.branch,
        input.commitSha ?? null,
        input.prUrl ?? null,
        input.status,
        input.error ?? null,
        now,
      );
    return { id, ...input, createdAt: now };
  }

  listSyncJobs(boardId: string, limit = 20) {
    return this.db
      .prepare(
        `SELECT id, branch, commit_sha, pr_url, status, error, created_at
         FROM sync_jobs WHERE board_id = ? ORDER BY created_at DESC LIMIT ?`,
      )
      .all(boardId, limit);
  }

  // --- Security & Operational Audit Log ---
  appendAudit(event: string, actor: string | null, boardId: string | null, meta: Record<string, unknown> = {}): void {
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, event, actor, board_id, meta_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        `aud_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
        event,
        actor,
        boardId,
        JSON.stringify(meta),
        new Date().toISOString(),
      );
  }

  listAudit(limit = 80) {
    return (this.db
      .prepare(
        `SELECT id, event, actor, board_id, meta_json, created_at
         FROM audit_logs ORDER BY created_at DESC LIMIT ?`,
      )
      .all(limit) as Array<{
      id: string;
      event: string;
      actor: string | null;
      board_id: string | null;
      meta_json: string;
      created_at: string;
    }>).map((r) => ({
      id: r.id,
      event: r.event,
      actor: r.actor,
      boardId: r.board_id,
      meta: JSON.parse(r.meta_json || "{}") as Record<string, unknown>,
      createdAt: r.created_at,
    }));
  }

  // --- Board Branching & 3-Way Semantic Merge (Slice 3E) ---
  createBranch(input: {
    boardId: string;
    name: string;
    baseVersion: number;
    baseDoc: BoardDocument;
    createdBy: string;
  }): MutationTxResult<{ name: string; version: number; baseVersion: number; createdBy: string; updatedAt: string }> {
    const now = new Date().toISOString();
    const id = `br_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const json = JSON.stringify(input.baseDoc);
    try {
      this.db
        .prepare(
          `INSERT INTO board_branches (id, board_id, name, base_version, base_doc_json, doc_json, version, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        )
        .run(id, input.boardId, input.name, input.baseVersion, json, json, input.createdBy, now, now);
      return {
        ok: true,
        data: { name: input.name, version: 1, baseVersion: input.baseVersion, createdBy: input.createdBy, updatedAt: now },
      };
    } catch {
      return { ok: false, status: 409, error: "BRANCH_EXISTS", message: `Branch "${input.name}" already exists.` };
    }
  }

  listBranches(boardId: string) {
    const rows = this.db
      .prepare(
        `SELECT name, base_version, version, created_by, doc_json, updated_at
         FROM board_branches WHERE board_id = ? ORDER BY updated_at DESC`,
      )
      .all(boardId) as Array<{
      name: string;
      base_version: number;
      version: number;
      created_by: string;
      doc_json: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      name: r.name,
      isMain: false,
      baseVersion: r.base_version,
      version: r.version,
      createdBy: r.created_by,
      updatedAt: r.updated_at,
      nodeCount: countDoc(r.doc_json).nodeCount,
    }));
  }

  getBranch(boardId: string, name: string) {
    if (!this.getRawBoard(boardId)) return null;
    const row = this.db
      .prepare(
        `SELECT name, base_version, base_doc_json, doc_json, version, created_by, updated_at
         FROM board_branches WHERE board_id = ? AND name = ?`,
      )
      .get(boardId, name) as
      | {
          name: string;
          base_version: number;
          base_doc_json: string;
          doc_json: string;
          version: number;
          created_by: string;
          updated_at: string;
        }
      | undefined;
    if (!row) return null;
    return {
      name: row.name,
      baseVersion: row.base_version,
      baseDoc: parseMigratedDoc(row.base_doc_json),
      doc: parseMigratedDoc(row.doc_json),
      version: row.version,
      createdBy: row.created_by,
      updatedAt: row.updated_at,
    };
  }

  updateBranch(
    boardId: string,
    name: string,
    expectedVersion: number,
    doc: BoardDocument,
  ): MutationTxResult<{ version: number; updatedAt: string }> {
    return this.withImmediateTransaction(() => {
      if (!this.getRawBoard(boardId)) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }
      const existing = this.db
        .prepare(`SELECT version, updated_at FROM board_branches WHERE board_id = ? AND name = ?`)
        .get(boardId, name) as { version: number; updated_at: string } | undefined;
      if (!existing) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: `Branch "${name}" not found.` };
      }
      if (existing.version !== expectedVersion) {
        return {
          ok: false,
          status: 409,
          error: "VERSION_CONFLICT",
          message: `Branch "${name}" is at v${existing.version}, not v${expectedVersion}.`,
          serverVersion: existing.version,
          serverUpdatedAt: existing.updated_at,
        };
      }
      const nextVersion = existing.version + 1;
      const now = new Date().toISOString();
      this.db
        .prepare(
          `UPDATE board_branches SET doc_json = ?, version = ?, updated_at = ?
           WHERE board_id = ? AND name = ? AND version = ?`,
        )
        .run(JSON.stringify(doc), nextVersion, now, boardId, name, expectedVersion);
      return { ok: true, data: { version: nextVersion, updatedAt: now } };
    });
  }

  mergeBranchAtomic(input: {
    boardId: string;
    sourceBranch: string;
    targetBranch: string;
    resolutions?: Record<string, ConflictResolutionChoice>;
    expectedTargetVersion?: number;
    expectedSourceVersion?: number;
    actor: string;
  }):
    | {
        ok: true;
        data: {
          targetBranch: string;
          version: number;
          updatedAt: string;
          autoMergedCount: number;
        };
      }
    | {
        ok: false;
        status: 400 | 404 | 409;
        error: string;
        message: string;
        serverVersion?: number;
        serverUpdatedAt?: string;
        preview?: MergePreviewResult;
      } {
    return this.withImmediateTransaction(() => {
      const mainRaw = this.getRawBoard(input.boardId);
      if (!mainRaw) {
        return { ok: false, status: 404, error: "NOT_FOUND", message: "Board not found." };
      }

      const readBranchInsideTx = (name: string) => {
        if (name === "main") {
          const doc = parseMigratedDoc(mainRaw.doc_json);
          return {
            name: "main",
            version: mainRaw.version,
            updatedAt: mainRaw.updated_at,
            doc,
            baseDoc: doc,
          };
        }
        const row = this.db
          .prepare(
            `SELECT name, base_version, base_doc_json, doc_json, version, updated_at
             FROM board_branches WHERE board_id = ? AND name = ?`,
          )
          .get(input.boardId, name) as
          | {
              name: string;
              base_version: number;
              base_doc_json: string;
              doc_json: string;
              version: number;
              updated_at: string;
            }
          | undefined;
        if (!row) return null;
        return {
          name: row.name,
          version: row.version,
          updatedAt: row.updated_at,
          doc: parseMigratedDoc(row.doc_json),
          baseDoc: parseMigratedDoc(row.base_doc_json),
        };
      };

      const src = readBranchInsideTx(input.sourceBranch);
      const tgt = readBranchInsideTx(input.targetBranch);
      if (!src || !tgt) {
        return {
          ok: false,
          status: 404,
          error: "NOT_FOUND",
          message: "Source or target branch not found.",
        };
      }

      if (input.expectedTargetVersion !== undefined && tgt.version !== input.expectedTargetVersion) {
        return {
          ok: false,
          status: 409,
          error: "VERSION_CONFLICT",
          message: `Target branch "${input.targetBranch}" is at v${tgt.version}, not v${input.expectedTargetVersion}.`,
          serverVersion: tgt.version,
          serverUpdatedAt: tgt.updatedAt,
        };
      }
      if (input.expectedSourceVersion !== undefined && src.version !== input.expectedSourceVersion) {
        return {
          ok: false,
          status: 409,
          error: "VERSION_CONFLICT",
          message: `Source branch "${input.sourceBranch}" is at v${src.version}, not v${input.expectedSourceVersion}.`,
          serverVersion: src.version,
          serverUpdatedAt: src.updatedAt,
        };
      }

      const baseDoc = input.sourceBranch !== "main" ? src.baseDoc : tgt.baseDoc;
      const preview = mergeBoardBranches(baseDoc, tgt.doc, src.doc, {
        targetBranch: input.targetBranch,
        sourceBranch: input.sourceBranch,
        resolutions: input.resolutions,
      });
      if (!preview.clean || !preview.mergedDoc) {
        return {
          ok: false,
          status: 409,
          error: "MERGE_CONFLICT",
          message:
            preview.validationError ||
            `${preview.conflicts.length} semantic conflict(s) require resolution.`,
          preview,
        };
      }

      const now = new Date().toISOString();
      const nextVersion = tgt.version + 1;
      const mergedJson = JSON.stringify(preview.mergedDoc);

      if (input.targetBranch === "main") {
        // Write exactly ONE protected pre-apply snapshot before updating main.
        this.insertRevision(
          input.boardId,
          tgt.version,
          "pre-apply",
          `pre-merge:${input.sourceBranch}`,
          JSON.stringify(tgt.doc),
          now,
        );
        this.db
          .prepare(
            `UPDATE boards
             SET title = ?, schema_version = ?, version = ?, doc_json = ?, updated_at = ?
             WHERE id = ? AND version = ? AND deleted_at IS NULL`,
          )
          .run(
            preview.mergedDoc.title,
            preview.mergedDoc.schemaVersion,
            nextVersion,
            mergedJson,
            now,
            input.boardId,
            tgt.version,
          );
        // Fast-forward sourceBranch LCA to its exact merged tip (src.doc),
        // NOT mergedDoc, so main-only nodes never look deleted on future merges.
        this.db
          .prepare(
            `UPDATE board_branches SET base_version = ?, base_doc_json = ?
             WHERE board_id = ? AND name = ?`,
          )
          .run(nextVersion, JSON.stringify(src.doc), input.boardId, input.sourceBranch);
      } else {
        this.db
          .prepare(
            `UPDATE board_branches SET doc_json = ?, version = ?, updated_at = ?
             WHERE board_id = ? AND name = ? AND version = ?`,
          )
          .run(mergedJson, nextVersion, now, input.boardId, input.targetBranch, tgt.version);
        if (input.sourceBranch === "main") {
          this.db
            .prepare(
              `UPDATE board_branches SET base_version = ?, base_doc_json = ?
               WHERE board_id = ? AND name = ?`,
            )
            .run(src.version, JSON.stringify(src.doc), input.boardId, input.targetBranch);
        }
      }

      this.appendAudit("branch.merged", input.actor, input.boardId, {
        sourceBranch: input.sourceBranch,
        targetBranch: input.targetBranch,
        autoMergedCount: preview.autoMergedCount,
        resolvedCount: Object.keys(input.resolutions ?? {}).length,
        version: nextVersion,
      });

      return {
        ok: true,
        data: {
          targetBranch: input.targetBranch,
          version: nextVersion,
          updatedAt: now,
          autoMergedCount: preview.autoMergedCount,
        },
      };
    });
  }

  savePreMergeRevision(boardId: string, version: number, summary: string, doc: BoardDocument): void {
    this.insertRevision(boardId, version, "pre-apply", summary, JSON.stringify(doc), new Date().toISOString());
  }
}
