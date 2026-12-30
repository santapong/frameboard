import type { BoardDocument, BoardNode } from "./schema.js";

export const FRAMEBOARD_EXT = ".frameboard.json" as const;
export const FRAMEBOARD_MD_EXT = ".frameboard.md" as const;
export const FRAMEBOARD_SVG_EXT = ".frameboard.svg" as const;
export const FRAMEBOARD_ACCEPTED_EXTS = [
  ".frameboard.json",
  ".fboard",
  ".json",
] as const;
export const FRAMEBOARD_SCHEMA_REF = "./schema/frameboard.v2.schema.json" as const;

export function toBoardSlug(title: string, fallback = "board"): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  if (cleaned) return cleaned;
  const safeFallback = fallback
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return safeFallback || "board";
}

export function toFrameboardFilename(
  title: string,
  format: "json" | "md" | "svg" = "json",
  fallbackId = "board",
): string {
  const slug = toBoardSlug(title, fallbackId);
  const ext =
    format === "md"
      ? FRAMEBOARD_MD_EXT
      : format === "svg"
        ? FRAMEBOARD_SVG_EXT
        : FRAMEBOARD_EXT;
  return `${slug}${ext}`;
}

export function isAcceptedBoardFilename(filename: string): boolean {
  const lower = filename.toLowerCase().trim();
  return FRAMEBOARD_ACCEPTED_EXTS.some((ext) => lower.endsWith(ext));
}

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      if (obj[key] !== undefined) {
        sorted[key] = sortKeysDeep(obj[key]);
      }
    }
    return sorted;
  }
  return value;
}

function roundCoord(n: number): number {
  return Math.round(n * 100) / 100;
}

function compareNodes(a: BoardNode, b: BoardNode): number {
  if (a.kind === "frame" && b.kind !== "frame") return -1;
  if (a.kind !== "frame" && b.kind === "frame") return 1;
  if (a.kind === "frame" && b.kind === "frame") {
    if (a.data.order !== b.data.order) return a.data.order - b.data.order;
    return a.id.localeCompare(b.id);
  }
  const pa = a.parentId ?? "";
  const pb = b.parentId ?? "";
  if (pa !== pb) return pa.localeCompare(pb);
  return a.id.localeCompare(b.id);
}

export interface CanonicalSerializeOptions {
  /** Include top-level `$schema` pointer for IDE autocomplete & validation (default: true). */
  includeSchema?: boolean;
  /** Override `$schema` path/URL. */
  schemaRef?: string;
  /** Strip volatile runtime timer state for minimal git diffs (default: true). */
  omitRuntime?: boolean;
}

/**
 * Produces canonical, git-diff-friendly `.frameboard.json` output:
 * - Deterministic key ordering (2-space indent, trailing newline)
 * - Frames sorted first by `order`, children by `parentId` then `id`, edges by `id`
 * - Coordinates rounded to 2 decimal places
 * - Optional `$schema` header and runtime timer stripping
 */
export function serializeCanonicalBoard(
  doc: BoardDocument,
  options: CanonicalSerializeOptions = {},
): string {
  const {
    includeSchema = true,
    schemaRef = FRAMEBOARD_SCHEMA_REF,
    omitRuntime = true,
  } = options;

  const base: Record<string, unknown> = {
    schemaVersion: doc.schemaVersion,
    id: doc.id,
    title: doc.title,
    viewport: {
      x: roundCoord(doc.viewport.x),
      y: roundCoord(doc.viewport.y),
      zoom: roundCoord(doc.viewport.zoom),
    },
    nodes: [...doc.nodes]
      .sort(compareNodes)
      .map((n) => ({
        ...n,
        position: { x: roundCoord(n.position.x), y: roundCoord(n.position.y) },
        size: { width: roundCoord(n.size.width), height: roundCoord(n.size.height) },
      })),
    edges: [...doc.edges].sort((a, b) => a.id.localeCompare(b.id)),
  };

  if (doc.comments && doc.comments.length > 0) {
    base.comments = [...doc.comments].sort((a, b) => a.id.localeCompare(b.id));
  }
  if (doc.voting) {
    base.voting = doc.voting;
  }
  if (!omitRuntime && doc.timer) {
    base.timer = doc.timer;
  }
  if (doc.metadata) {
    base.metadata = doc.metadata;
  }

  const ordered = sortKeysDeep(base) as Record<string, unknown>;
  const output: Record<string, unknown> = includeSchema
    ? { $schema: schemaRef, ...ordered }
    : ordered;

  return `${JSON.stringify(output, null, 2)}\n`;
}
