import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import type { Context, MiddlewareHandler } from "hono";
import { sha256Hex } from "./crypto.js";
import type { BoardDatabase } from "./db.js";
import { logger } from "./logger.js";

export type AuthMode = "local" | "oauth";
export type TokenScope = "read" | "propose" | "presence";

export interface AuthPrincipal {
  kind: "local" | "user" | "token";
  actor: string;
  userId?: string;
  scopes: Set<TokenScope | "admin">;
  tokenId?: string;
}

export function getAuthMode(): AuthMode {
  return process.env.FRAMEBOARD_AUTH_MODE?.trim().toLowerCase() === "oauth"
    ? "oauth"
    : "local";
}

export function createBetterAuth(sqliteDb: DatabaseSync) {
  const mode = getAuthMode();
  if (mode !== "oauth") return null;

  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      "FRAMEBOARD_AUTH_MODE=oauth requires BETTER_AUTH_SECRET (>= 16 chars).",
    );
  }
  const baseURL = process.env.BETTER_AUTH_URL?.trim() || "http://127.0.0.1:8787";
  const socialProviders: Record<string, { clientId: string; clientSecret: string; scope?: string[] }> = {};
  if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
    socialProviders.github = {
      clientId: process.env.GITHUB_CLIENT_ID,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
      scope: ["read:user", "user:email"],
    };
  }
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    };
  }

  return betterAuth({
    database: sqliteDb,
    secret,
    baseURL,
    socialProviders,
  });
}

export type FrameboardAuthInstance = ReturnType<typeof createBetterAuth>;

export function generateAgentToken(): { raw: string; hash: string; prefix: string } {
  const raw = `fb_pat_${randomBytes(24).toString("hex")}`;
  return { raw, hash: sha256Hex(raw), prefix: raw.slice(0, 14) };
}

export function parseScopes(scopeStr: string): Set<TokenScope> {
  const out = new Set<TokenScope>();
  for (const part of scopeStr.split(",")) {
    const clean = part.trim() as TokenScope;
    if (clean === "read" || clean === "propose" || clean === "presence") {
      out.add(clean);
    }
  }
  return out;
}

const TOKEN_TOUCH_INTERVAL_MS = 60_000;
const lastTokenTouch = new Map<string, number>();

export function createAuthMiddleware(
  db: BoardDatabase,
  betterAuthInstance: FrameboardAuthInstance,
): MiddlewareHandler {
  return async (c, next) => {
    const mode = getAuthMode();
    const authHeader = c.req.header("authorization") || "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";

    // Always resolve scoped agent tokens first (even in local mode so bots can be tested).
    if (bearer.startsWith("fb_pat_")) {
      const tokenRow = db.findActiveTokenByHash(sha256Hex(bearer));
      if (!tokenRow) {
        logger.warn({ path: c.req.path }, "invalid or revoked agent token");
        return c.json(
          { error: "INVALID_TOKEN", message: "Agent token is invalid or revoked." },
          401,
        );
      }
      const now = Date.now();
      if (now - (lastTokenTouch.get(tokenRow.id) ?? 0) >= TOKEN_TOUCH_INTERVAL_MS) {
        lastTokenTouch.set(tokenRow.id, now);
        db.touchToken(tokenRow.id);
      }
      const principal: AuthPrincipal = {
        kind: "token",
        actor: tokenRow.actor,
        scopes: parseScopes(tokenRow.scope),
        tokenId: tokenRow.id,
      };
      c.set("principal", principal);
      return next();
    }

    if (mode === "local") {
      const headerActor = c.req.header("x-frameboard-actor")?.trim().slice(0, 80);
      const principal: AuthPrincipal = {
        kind: "local",
        actor: headerActor || "local-owner",
        scopes: new Set<TokenScope | "admin">(["admin", "read", "propose", "presence"]),
      };
      c.set("principal", principal);
      return next();
    }

    // OAuth mode: allow public read-only health/auth endpoints outside this middleware.
    if (!betterAuthInstance) {
      return c.json({ error: "AUTH_MISCONFIGURED", message: "OAuth not initialized." }, 500);
    }
    const session = await betterAuthInstance.api.getSession({
      headers: c.req.raw.headers,
    });
    if (!session?.user) {
      return c.json(
        { error: "UNAUTHORIZED", message: "Sign in via OAuth or supply a scoped Bearer fb_pat_ token." },
        401,
      );
    }
    const principal: AuthPrincipal = {
      kind: "user",
      actor: session.user.name || session.user.email || session.user.id,
      userId: session.user.id,
      scopes: new Set<TokenScope | "admin">(["admin", "read", "propose", "presence"]),
    };
    c.set("principal", principal);
    return next();
  };
}

export function getPrincipal(c: Context): AuthPrincipal {
  const existing = c.get("principal") as AuthPrincipal | undefined;
  if (existing) return existing;
  if (getAuthMode() === "oauth") {
    return {
      kind: "user",
      actor: "anonymous",
      scopes: new Set<TokenScope | "admin">(),
    };
  }
  return {
    kind: "local",
    actor: "local-owner",
    scopes: new Set<TokenScope | "admin">(["admin", "read", "propose", "presence"]),
  };
}

export function hasScope(c: Context, needed: TokenScope | "admin"): boolean {
  const p = getPrincipal(c);
  if (p.scopes.has("admin")) return true;
  if (needed === "admin") return false;
  return p.scopes.has(needed);
}

export function forbidScope(c: Context, needed: TokenScope | "admin") {
  return c.json(
    {
      error: "FORBIDDEN_SCOPE",
      message: `Action requires "${needed}" scope (agent tokens cannot perform human-only approvals, deletes, or config changes).`,
    },
    403,
  );
}
