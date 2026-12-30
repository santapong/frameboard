import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { SCHEMA_VERSION } from "../shared/schema.js";
import {
  createAuthMiddleware,
  createBetterAuth,
  getAuthMode,
  getPrincipal,
} from "./auth.js";
import { BoardDatabase } from "./db.js";
import { logger, requestLoggerMiddleware } from "./logger.js";
import { PresenceHub } from "./presence.js";
import { createBoardsRouter } from "./routes/boards.js";
import { createAuditRouter, createTokensRouter } from "./routes/integrations.js";
import { createMediaRouter } from "./routes/media.js";
import { createTemplatesRouter } from "./routes/templates.js";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
};

export interface AppOptions {
  dbPath?: string;
  staticDir?: string;
}

export function createApp(options: AppOptions = {}): {
  app: Hono;
  db: BoardDatabase;
  presence: PresenceHub;
} {
  const dbPath =
    options.dbPath || process.env.DB_PATH || resolve(process.cwd(), "data/frameboard.db");
  const staticDir =
    options.staticDir || process.env.STATIC_DIR || resolve(process.cwd(), "dist");

  const db = new BoardDatabase(dbPath);
  const presence = new PresenceHub();
  const betterAuthInstance = createBetterAuth(db.getRawDb());
  const app = new Hono();

  app.use("*", requestLoggerMiddleware());

  app.get("/healthz", (c) => {
    const ok = db.ping();
    if (!ok) {
      return c.json({ status: "error", db: "unavailable" }, 503);
    }
    return c.json({
      status: "ok",
      db: "ok",
      schemaVersion: SCHEMA_VERSION,
      authMode: getAuthMode(),
    });
  });

  // Mount Better Auth handler ONLY when FRAMEBOARD_AUTH_MODE=oauth.
  if (betterAuthInstance) {
    app.on(["POST", "GET"], "/api/auth/*", (c) => betterAuthInstance.handler(c.req.raw));
  }

  // Enforce optional OAuth session or scoped Bearer fb_pat_ token on /api/*.
  app.use("/api/*", createAuthMiddleware(db, betterAuthInstance));

  app.get("/api/me", (c) => {
    const p = getPrincipal(c);
    return c.json({
      authMode: getAuthMode(),
      kind: p.kind,
      actor: p.actor,
      scopes: [...p.scopes],
    });
  });

  app.route("/api/media", createMediaRouter(db));
  app.route("/api/templates", createTemplatesRouter(db));
  app.route("/api/tokens", createTokensRouter(db));
  app.route("/api/audit", createAuditRouter(db));
  app.route("/api/boards", createBoardsRouter(db, presence));

  app.all("/api/*", (c) => {
    return c.json({ error: "NOT_FOUND", message: "API route not found." }, 404);
  });

  // Stream built static SPA assets with ETag/304 & long-lived immutable caching on /assets/*.
  const staticRoot = resolve(staticDir);
  app.get("*", (c) => {
    if (!existsSync(staticRoot)) {
      return c.text(
        "Frameboard API is running. Run Vite dev server or build the client into dist/.",
        200,
      );
    }

    const reqPath = c.req.path === "/" ? "/index.html" : c.req.path;
    const candidate = resolve(staticRoot, `.${reqPath}`);
    if (
      candidate.startsWith(`${staticRoot}/`) &&
      existsSync(candidate) &&
      statSync(candidate).isFile()
    ) {
      const ext = extname(candidate).toLowerCase();
      const stat = statSync(candidate);
      const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
      if (c.req.header("if-none-match") === etag) {
        return new Response(null, { status: 304, headers: { etag } });
      }
      const isImmutable = reqPath.startsWith("/assets/");
      const stream = Readable.toWeb(createReadStream(candidate)) as unknown as ReadableStream;
      return new Response(stream, {
        status: 200,
        headers: {
          "content-type": MIME_TYPES[ext] || "application/octet-stream",
          "cache-control": isImmutable
            ? "public, max-age=31536000, immutable"
            : "no-cache",
          etag,
        },
      });
    }

    // SPA fallback for client routes such as /boards/<id>.
    const indexPath = join(staticRoot, "index.html");
    if (existsSync(indexPath)) {
      return new Response(readFileSync(indexPath), {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-cache",
        },
      });
    }
    return c.text("Not found", 404);
  });

  return { app, db, presence };
}

const isMainModule =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const port = Number(process.env.PORT || "8787");
  // Locked Q2 (2026-12-23): bind loopback by default unless explicitly configured.
  const hostname = process.env.HOST || "127.0.0.1";
  const { app, db, presence } = createApp();

  const server = serve(
    {
      fetch: app.fetch,
      port,
      hostname,
    },
    (info) => {
      logger.info({ hostname, port: info.port, authMode: getAuthMode() }, "Frameboard server listening");
      console.log(`Frameboard server listening on http://${hostname}:${info.port}`);
    },
  );

  const shutdown = () => {
    presence.close();
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
