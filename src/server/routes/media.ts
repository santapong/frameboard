import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { forbidScope, getAuthMode, hasScope } from "../auth.js";
import { sha256Hex } from "../crypto.js";
import type { BoardDatabase } from "../db.js";

const ALLOWED_MIMES = new Set(["image/gif", "image/png", "image/jpeg", "image/webp"]);
const MAX_MEDIA_BYTES = 1_500_000;

function detectImageMime(bytes: Buffer): string | null {
  if (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.byteLength >= 6) {
    const hdr = bytes.subarray(0, 6).toString("ascii");
    if (hdr === "GIF87a" || hdr === "GIF89a") return "image/gif";
  }
  if (
    bytes.byteLength >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

const UploadDataUriSchema = z.object({
  dataUri: z.string().min(10).max(2_200_000),
});

/**
 * Content-addressed media blob store (SHA-256 deduplicated in SQLite).
 * Keeps base64 GIFs/images out of 50 undo snapshots & 30 board revisions.
 */
export function createMediaRouter(db: BoardDatabase): Hono {
  const router = new Hono();

  router.post(
    "/",
    bodyLimit({
      maxSize: 2_300_000,
      onError: (c) =>
        c.json({ error: "PAYLOAD_TOO_LARGE", message: "Media exceeds 1.5 MB limit." }, 413),
    }),
    async (c) => {
      if (!hasScope(c, "propose")) return forbidScope(c, "propose");
      let raw: unknown;
      try {
        raw = await c.req.json();
      } catch {
        return c.json({ error: "INVALID_JSON", message: "Expected JSON with dataUri." }, 400);
      }
      const parsed = UploadDataUriSchema.safeParse(raw);
      if (!parsed.success) {
        return c.json({ error: "INVALID_REQUEST", message: "dataUri is required." }, 400);
      }
      const match = parsed.data.dataUri.match(
        /^data:(image\/(?:gif|png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/,
      );
      if (!match || !ALLOWED_MIMES.has(match[1])) {
        return c.json(
          {
            error: "UNSUPPORTED_MEDIA",
            message: "Only base64 gif, png, jpeg, or webp images are permitted (SVG/HTML blocked).",
          },
          400,
        );
      }
      const mime = match[1];
      const bytes = Buffer.from(match[2], "base64");
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) {
        return c.json(
          { error: "PAYLOAD_TOO_LARGE", message: "Decoded image must be <= 1.5 MB." },
          413,
        );
      }
      if (detectImageMime(bytes) !== mime) {
        return c.json(
          {
            error: "UNSUPPORTED_MEDIA",
            message: "Image bytes do not match declared MIME type.",
          },
          400,
        );
      }
      const hash = sha256Hex(bytes);
      db.putMediaBlob(hash, mime, bytes);
      return c.json(
        { hash, url: `/api/media/${hash}`, mime, sizeBytes: bytes.byteLength },
        201,
      );
    },
  );

  router.get("/:hash", (c) => {
    if (!hasScope(c, "read")) return forbidScope(c, "read");
    const hash = c.req.param("hash");
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      return c.json({ error: "INVALID_HASH", message: "Invalid media hash." }, 400);
    }
    const blob = db.getMediaBlob(hash);
    if (!blob) {
      return c.json({ error: "NOT_FOUND", message: "Media blob not found." }, 404);
    }
    const etag = `"${hash}"`;
    if (c.req.header("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: { etag } });
    }
    return new Response(blob.bytes, {
      status: 200,
      headers: {
        "content-type": blob.mime,
        "cache-control":
          getAuthMode() === "oauth"
            ? "private, max-age=31536000, immutable"
            : "public, max-age=31536000, immutable",
        etag,
        "x-content-type-options": "nosniff",
      },
    });
  });

  return router;
}
