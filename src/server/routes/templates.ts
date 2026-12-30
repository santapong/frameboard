import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Hono } from "hono";
import { forbidScope, getPrincipal, hasScope } from "../auth.js";
import type { BoardDatabase } from "../db.js";
import {
  getBlueprintByKey,
  listBlueprintSummaries,
} from "../../shared/blueprints/index.js";
import { validateBoardDocument } from "../../shared/schema.js";

export interface StarterTemplateMeta {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  file: string;
}

const STARTER_TEMPLATES: readonly StarterTemplateMeta[] = [
  {
    key: "bookflow",
    title: "Full-Stack SaaS (BookFlow)",
    subtitle: "Cloudflare · GCP Cloud Run · SQL · Redis · Pub/Sub · CI/CD",
    badge: "3 Frames",
    file: "examples/saas-web-architecture.frameboard.json",
  },
  {
    key: "software-6a",
    title: "Software Arch + CI/CD & Logs (6A)",
    subtitle: "Better Auth · SSE Presence · Octokit · Pino/Loki · Tx Guarantees",
    badge: "3 Frames",
    file: "examples/frameboard-software-arch.frameboard.json",
  },
  {
    key: "business-6b",
    title: "Open-Core Business Model (6B)",
    subtitle: "Funnel · Tiers · Payment Ledger · GTM Evidence Gates",
    badge: "2 Frames",
    file: "examples/frameboard-business-arch.frameboard.json",
  },
  {
    key: "auth-service",
    title: "Auth Service Starter",
    subtitle: "Minimal actor → API gateway → SQLite starter",
    badge: "1 Frame",
    file: "examples/auth-service.frameboard.json",
  },
];

function findExampleFile(relPath: string): string | null {
  const candidates = [
    resolve(process.cwd(), relPath),
    resolve(process.env.EXAMPLES_DIR || process.cwd(), relPath.replace(/^examples\//, "")),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

export function createTemplatesRouter(db: BoardDatabase): Hono {
  const router = new Hono();

  router.get("/", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const templates = STARTER_TEMPLATES.map(({ file: _f, ...rest }) => rest);
    const blueprints = listBlueprintSummaries();
    return c.json({ templates, blueprints });
  });

  router.post("/:key/import", (c) => {
    if (!hasScope(c, "propose")) return forbidScope(c, "propose");
    const key = c.req.param("key");
    const meta = STARTER_TEMPLATES.find((t) => t.key === key);
    if (!meta) {
      const bp = getBlueprintByKey(key);
      if (!bp) {
        return c.json({ error: "NOT_FOUND", message: "Template or blueprint not found." }, 404);
      }
      const doc = bp.buildDocument();
      const check = validateBoardDocument(doc);
      if (!check.ok) {
        return c.json({ error: check.error, message: check.details }, check.status);
      }
      const record = db.createBoard(check.value.title, {
        ...check.value,
        metadata: { ...check.value.metadata, createdFrom: "template" },
      });
      db.appendAudit("board.created_from_blueprint", getPrincipal(c).actor, record.id, {
        blueprint: bp.key,
      });
      return c.json(record, 201);
    }
    const filePath = findExampleFile(meta.file);
    if (!filePath) {
      return c.json({ error: "TEMPLATE_MISSING", message: `Template file ${meta.file} not found on server.` }, 404);
    }
    const raw = JSON.parse(readFileSync(filePath, "utf8")) as Record<string, unknown>;
    delete raw.$schema;
    const check = validateBoardDocument(raw);
    if (!check.ok) {
      return c.json({ error: check.error, message: check.details }, check.status);
    }
    const record = db.createBoard(check.value.title, {
      ...check.value,
      metadata: { ...check.value.metadata, createdFrom: "template" },
    });
    db.appendAudit("board.created_from_template", getPrincipal(c).actor, record.id, { template: key });
    return c.json(record, 201);
  });

  return router;
}
