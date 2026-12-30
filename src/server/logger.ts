import { randomUUID } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import pino from "pino";

/**
 * Low-overhead structured JSON logger (MIT: pino) with strict redaction of
 * credentials, cookies, OAuth secrets, and GitHub/MCP bearer tokens.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "headers.authorization",
      "headers.cookie",
      "token",
      "accessToken",
      "refreshToken",
      "githubToken",
      "apiKey",
      "secret",
      "password",
      "*.token",
      "*.accessToken",
      "*.githubToken",
      "*.secret",
      "*.password",
    ],
    censor: "[REDACTED]",
  },
  base: { service: "frameboard" },
});

export function requestLoggerMiddleware(): MiddlewareHandler {
  return async (c, next) => {
    const reqId = c.req.header("x-request-id")?.slice(0, 80) || randomUUID().slice(0, 12);
    const start = performance.now();
    c.set("requestId", reqId);
    c.header("x-request-id", reqId);

    await next();

    const durationMs = Math.round((performance.now() - start) * 10) / 10;
    const path = c.req.path;
    const status = c.res.status;
    // Avoid flooding info logs with high-frequency cursor heartbeats or static assets.
    const isNoisy =
      path.endsWith("/presence") ||
      path.endsWith("/presence/stream") ||
      path.startsWith("/assets/") ||
      path === "/healthz";
    const meta = { reqId, method: c.req.method, path, status, durationMs };
    if (status >= 500) logger.error(meta, "request failed");
    else if (status >= 400) logger.warn(meta, "request client error");
    else if (isNoisy) logger.debug(meta, "request ok");
    else logger.info(meta, "request ok");
  };
}
