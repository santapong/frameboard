import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { searchAgentCatalog } from "../shared/agentCatalog.js";
import { PatchOperationsArraySchema } from "../shared/patches.js";

/**
 * Bounded local MCP server for Frameboard (v0.8.0).
 * - Talks strictly HTTP to FRAMEBOARD_API_URL (never opens SQLite directly).
 * - Reads actor identity from static FRAMEBOARD_MCP_ACTOR env var (locked Q8) or scoped FRAMEBOARD_TOKEN.
 * - Exposes 16 read / catalog / lint / validate / branch-preview / create / blueprint / propose tools ONLY.
 *   Human-only actions (apply_proposal, reject_proposal, delete_board, restore_revision)
 *   are intentionally NOT exposed to agents.
 *
 * Recommended workflow:
 *   list_boards -> get_board_outline -> lint_board -> search_catalog -> dry_run_patch -> propose_patch
 */
const API_URL = (process.env.FRAMEBOARD_API_URL || "http://127.0.0.1:8787").replace(
  /\/+$/,
  "",
);
const MCP_ACTOR = process.env.FRAMEBOARD_MCP_ACTOR?.trim() || "";
const MCP_TOKEN = process.env.FRAMEBOARD_TOKEN?.trim() || "";

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (MCP_ACTOR) headers["x-frameboard-actor"] = MCP_ACTOR;
  if (MCP_TOKEN) headers["authorization"] = `Bearer ${MCP_TOKEN}`;
  if (extra) Object.assign(headers, extra);
  return headers;
}

async function apiJson(path: string, init?: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: AbortSignal.timeout(15_000),
      headers: buildHeaders(init?.headers as Record<string, string> | undefined),
    });
  } catch (err) {
    const cause = (err as { cause?: unknown })?.cause;
    throw new Error(
      `Frameboard API request failed for ${API_URL}${path}: ${err instanceof Error ? err.message : String(err)}${cause ? ` (${String(cause)})` : ""}`,
    );
  }
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`Frameboard API ${res.status}: ${JSON.stringify(body)}`);
  }
  return body;
}

async function apiText(path: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      signal: AbortSignal.timeout(15_000),
      headers: buildHeaders(),
    });
  } catch (err) {
    const cause = (err as { cause?: unknown })?.cause;
    throw new Error(
      `Frameboard API request failed for ${API_URL}${path}: ${err instanceof Error ? err.message : String(err)}${cause ? ` (${String(cause)})` : ""}`,
    );
  }
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Frameboard API ${res.status}: ${text}`);
  }
  return text;
}

function requireActor(): string {
  if (!MCP_ACTOR) {
    if (MCP_TOKEN) return "token-bound";
    throw new Error(
      "FRAMEBOARD_MCP_ACTOR is not set (locked Q8). Set it in your MCP server config (e.g., FRAMEBOARD_MCP_ACTOR=codex) before proposing or creating boards.",
    );
  }
  return MCP_ACTOR;
}

const server = new McpServer({
  name: "frameboard-mcp",
  version: "0.8.0",
});

server.tool("list_boards", "List active Frameboard boards with versions and pending proposal counts.", {}, async () => {
  const data = await apiJson("/api/boards");
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
});

server.tool(
  "get_board_outline",
  "Get a compact, token-efficient outline of a board (version, frame lock states, child node IDs/titles, cloud badges, edges, pending proposals, open comments). Prefer this before get_board.",
  { boardId: z.string().min(1) },
  async ({ boardId }) => {
    const data = await apiJson(`/api/boards/${encodeURIComponent(boardId)}/outline`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "get_board",
  "Get a full BoardDocument and its current version. Use get_board_outline first when you only need structure/IDs.",
  { boardId: z.string().min(1) },
  async ({ boardId }) => {
    const data = await apiJson(`/api/boards/${encodeURIComponent(boardId)}`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "get_frame",
  "Get a single Frame, its direct children, and connected edges.",
  { boardId: z.string().min(1), frameId: z.string().min(1) },
  async ({ boardId, frameId }) => {
    const board = (await apiJson(`/api/boards/${encodeURIComponent(boardId)}`)) as {
      version: number;
      document: {
        nodes: Array<{ id: string; parentId?: string; kind: string }>;
        edges: Array<{ source: string; target: string }>;
      };
    };
    const frame = board.document.nodes.find((n) => n.id === frameId && n.kind === "frame");
    if (!frame) {
      throw new Error(`Frame "${frameId}" not found in board "${boardId}".`);
    }
    const children = board.document.nodes.filter((n) => n.parentId === frameId);
    const ids = new Set([frameId, ...children.map((c) => c.id)]);
    const edges = board.document.edges.filter((e) => ids.has(e.source) || ids.has(e.target));
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ boardId, version: board.version, frame, children, edges }, null, 2),
        },
      ],
    };
  },
);

server.tool(
  "get_comments",
  "Read human review comment threads on a board (optionally filtered to unresolved threads).",
  {
    boardId: z.string().min(1),
    onlyOpen: z.boolean().optional(),
  },
  async ({ boardId, onlyOpen = true }) => {
    const board = (await apiJson(`/api/boards/${encodeURIComponent(boardId)}`)) as {
      version: number;
      document: {
        comments?: Array<{
          id: string;
          targetId?: string;
          author: string;
          text: string;
          resolved: boolean;
          createdAt: string;
        }>;
      };
    };
    const all = board.document.comments ?? [];
    const comments = onlyOpen ? all.filter((c) => !c.resolved) : all;
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            { boardId, version: board.version, total: all.length, returned: comments.length, comments },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  "search_catalog",
  "Offline lookup of valid Cloud/Platform serviceKeys (106 across GCP/AWS/Azure/CF/K8s/AI), symbol/logo icon keys (106), arrow presets (6), System Design Blueprints (8), and PatchOperation schemas/templates. Always call before guessing icon/serviceKey/preset/blueprint values.",
  {
    section: z.enum(["all", "cloud", "symbols", "edgePresets", "ops", "blueprints"]).optional(),
    provider: z.enum(["gcp", "aws", "azure", "cloudflare", "k8s", "ai"]).optional(),
    symbolCategory: z.enum(["logos", "infra", "general", "business", "marketing", "fun"]).optional(),
    query: z.string().max(80).optional(),
    limit: z.number().int().min(1).max(150).optional(),
  },
  async (args) => {
    const data = searchAgentCatalog(args);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "export_board_markdown",
  "Export a board (or single frame) as clean structured Markdown for agent context.",
  { boardId: z.string().min(1), frameId: z.string().min(1).optional() },
  async ({ boardId, frameId }) => {
    const qs = frameId ? `?frame=${encodeURIComponent(frameId)}` : "";
    const md = await apiText(`/api/boards/${encodeURIComponent(boardId)}/export.md${qs}`);
    return { content: [{ type: "text", text: md }] };
  },
);

server.tool(
  "dry_run_patch",
  "Validate PatchOperation[] against the live board WITHOUT creating a proposal or mutating data. Returns valid/errors, impact counts, refMap, and version-match warnings.",
  {
    boardId: z.string().min(1),
    baseVersion: z.number().int().min(1).optional(),
    ops: PatchOperationsArraySchema,
  },
  async ({ boardId, baseVersion, ops }) => {
    const data = await apiJson(
      `/api/boards/${encodeURIComponent(boardId)}/patches/validate`,
      {
        method: "POST",
        body: JSON.stringify({ baseVersion, ops }),
      },
    );
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "create_board",
  "Create a new blank board for drafting.",
  { title: z.string().min(1).max(200) },
  async ({ title }) => {
    requireActor();
    const created = await apiJson("/api/boards", {
      method: "POST",
      body: JSON.stringify({ title }),
    });
    return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
  },
);

server.tool(
  "create_board_from_blueprint",
  "Create a pre-validated 100%-depth System Design Blueprint board (01 Techstack · 02 Full System Master Map · 03 Cache · 04 API · 05 Load Balancer · 06 Database · 07 AI Method · 08 Internal Package). Call search_catalog(section='blueprints') first to inspect trade-offs.",
  {
    blueprintKey: z.enum([
      "sys-techstack",
      "sys-full-architecture",
      "sys-cache-design",
      "sys-api-design",
      "sys-load-balancer",
      "sys-database-design",
      "sys-ai-method",
      "sys-internal-package",
    ]),
  },
  async ({ blueprintKey }) => {
    requireActor();
    const created = (await apiJson(
      `/api/templates/${encodeURIComponent(blueprintKey)}/import`,
      { method: "POST" },
    )) as { id?: string };
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              ...created,
              reviewUrl: created.id ? `${API_URL}/boards/${encodeURIComponent(created.id)}` : undefined,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  "lint_board",
  "Run zero-LLM multi-role linting on a board using one of 5 Depth Lenses: `engineering` (CTO, default), `executive` (CEO), `finance` (CFO), `marketing` (CMO), or `business` (COO). Returns warnings, role-tailored spec recommendations, `depthScore` (0–100), `roleMeta`, and `specTemplates`.",
  {
    boardId: z.string().min(1),
    lens: z.enum(["engineering", "executive", "finance", "marketing", "business"]).optional(),
  },
  async ({ boardId, lens }) => {
    const qs = lens ? `?lens=${encodeURIComponent(lens)}` : "";
    const data = await apiJson(`/api/boards/${encodeURIComponent(boardId)}/lint${qs}`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "propose_patch",
  "Submit typed PatchOperation[] as a PENDING human-review proposal (never mutates the live board directly). Always run dry_run_patch (and lint_board) first. Include `frame.description` and rich `uml.*.data.body` technical specs (endpoints, auth, persistence/indexes, retries, SLAs, source paths) plus protocol-labeled edges so the human can review via Visual PR Mode. Return the reviewUrl.",
  {
    boardId: z.string().min(1),
    baseVersion: z.number().int().min(1),
    summary: z.string().min(1).max(300),
    ops: PatchOperationsArraySchema,
  },
  async ({ boardId, baseVersion, summary, ops }) => {
    const actor = requireActor();
    const created = await apiJson(
      `/api/boards/${encodeURIComponent(boardId)}/proposals`,
      {
        method: "POST",
        body: JSON.stringify({ actor, summary, baseVersion, ops }),
      },
    );
    return { content: [{ type: "text", text: JSON.stringify(created, null, 2) }] };
  },
);

server.tool(
  "list_proposals",
  "List proposals on a board (pending, applied, rejected) with live stale status.",
  {
    boardId: z.string().min(1),
    status: z.enum(["pending", "applied", "rejected"]).optional(),
  },
  async ({ boardId, status }) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const data = await apiJson(
      `/api/boards/${encodeURIComponent(boardId)}/proposals${qs}`,
    );
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "get_proposal",
  "Inspect one proposal's status, impact counts, and optional rejection reason.",
  { boardId: z.string().min(1), proposalId: z.string().min(1) },
  async ({ boardId, proposalId }) => {
    const data = await apiJson(
      `/api/boards/${encodeURIComponent(boardId)}/proposals/${encodeURIComponent(proposalId)}`,
    );
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "list_branches",
  "List 'main' and all feature/agent branches on a board.",
  { boardId: z.string().min(1) },
  async ({ boardId }) => {
    const data = await apiJson(`/api/boards/${encodeURIComponent(boardId)}/branches`);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

server.tool(
  "preview_merge_branches",
  "Run a read-only 3-way semantic graph merge preview between two branches. Returns autoMergedCount, exact node/edge conflicts (with ours vs theirs summaries), and an agentPrompt to help resolve them.",
  {
    boardId: z.string().min(1),
    sourceBranch: z.string().min(1),
    targetBranch: z.string().min(1).optional(),
    resolutions: z.record(z.string(), z.enum(["ours", "theirs"])).optional(),
  },
  async ({ boardId, sourceBranch, targetBranch = "main", resolutions }) => {
    const data = await apiJson(
      `/api/boards/${encodeURIComponent(boardId)}/branches/merge-preview`,
      {
        method: "POST",
        body: JSON.stringify({
          sourceBranch,
          targetBranch,
          ...(resolutions ? { resolutions } : {}),
        }),
      },
    );
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("frameboard-mcp error:", err);
  process.exit(1);
});
