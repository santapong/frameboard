import {
  ARROWHEAD_OPTIONS,
  EDGE_COLORS,
  EDGE_ROUTING_OPTIONS,
  EDGE_STYLE_PRESETS,
} from "./arrowStyles.js";
import { searchBlueprints, SYSTEM_DESIGN_BLUEPRINTS } from "./blueprints/index.js";
import { lintBoard, resolveBoardLens } from "./boardLint.js";
import { CLOUD_PROVIDERS, CLOUD_SERVICES, type CloudProviderId } from "./cloudCatalog.js";
import type { BoardDocument, BoardNode, FrameNode } from "./schema.js";
import { SYMBOL_CATEGORIES, SYMBOL_LIST, type SymbolCategory } from "./symbols.js";

export type CatalogSection = "all" | "cloud" | "symbols" | "edgePresets" | "ops" | "blueprints";

export interface CatalogQuery {
  section?: CatalogSection;
  provider?: CloudProviderId;
  symbolCategory?: SymbolCategory;
  query?: string;
  limit?: number;
}

const PATCH_OPS_CHEATSHEET = [
  {
    op: "addFrame",
    required: ["ref", "title"],
    optional: ["description", "position", "size", "fill", "clipContent"],
    note: "Creates a top-level Frame (1-level containment only; never nest frames). Always pass description with scope, SLA/invariants, failure boundaries, and source provenance.",
  },
  {
    op: "addNode",
    required: ["ref", "kind", "data"],
    optional: ["parentRefOrId", "targetFrameRefOrId", "position", "size", "cloudServiceKey"],
    note: "Use cloudServiceKey (e.g. 'gcp:cloud-run') on uml.* nodes to auto-fill cloud metadata. Use targetFrameRefOrId on uml.*, card, or adr.card nodes to link a C4 detail frame atomically.",
  },
  {
    op: "connect",
    required: ["sourceRefOrId", "sourcePort", "targetRefOrId", "targetPort"],
    optional: ["ref", "preset", "style", "arrowStart", "arrowEnd", "strokeStyle", "strokeWidth", "color", "animated", "label", "dashed"],
    note: "preset applies one of 6 semantic styles (explicit style fields override preset).",
  },
  {
    op: "updateNode",
    required: ["nodeId", "dataPatch"],
    optional: ["targetFrameRefOrId"],
    note: "Merges fields into node.data; resolves patch refs or live node IDs. Pass targetFrameRefOrId (string or null to unlink) on uml.* / card nodes.",
  },
  {
    op: "updateEdge",
    required: ["edgeId"],
    optional: ["preset", "reverse", "label", "style", "arrowStart", "arrowEnd", "strokeStyle", "strokeWidth", "color", "animated", "dashed"],
    note: "Restyles, relabels, or reverses an existing/just-created connector.",
  },
  {
    op: "insertNodeOnEdge",
    required: ["edgeId", "ref", "kind", "data"],
    optional: ["size", "cloudServiceKey"],
    note: "Splits A -> B into A -> ref -> B preserving frame containment and arrow style.",
  },
  { op: "moveNode", required: ["nodeId", "position"], optional: [], note: "Moves a node within its parent frame or root canvas." },
  { op: "reparentNode", required: ["nodeId"], optional: ["newParentId"], note: "Moves node between frames or root canvas (null/omitted = root)." },
  { op: "deleteNode", required: ["nodeId"], optional: [], note: "Deletes node (deleting a frame detaches children to root)." },
  { op: "deleteEdge", required: ["edgeId"], optional: [], note: "Deletes a connector." },
  {
    op: "tidyFrame",
    required: ["frameRefOrId", "mode"],
    optional: [],
    note: "mode: 'flow-lr' (connected architecture L->R) or 'grid' (stickies/cards).",
  },
] as const;

const NODE_DATA_TEMPLATES: Record<string, Record<string, unknown>> = {
  "uml.service": {
    title: "Auth API",
    subtitle: "JWT / Session",
    accentColor: "#2563EB",
    icon: "logo-gcp",
    body: "Endpoints: POST /auth/login, GET /auth/me\nAuth: HS256 httpOnly cookie + rate limit 60 req/min\nFailure/Retries: 5s timeout, circuit-breaker on OAuth\nSource: backend/app/routers/auth.py",
  },
  "uml.database": {
    title: "Primary DB",
    subtitle: "PostgreSQL 16",
    accentColor: "#059669",
    icon: "logo-postgres",
    body: "Topology: Primary + read replica, PgBouncer pool\nTables/Indexes: users(email UNIQUE), sessions(expires_at)\nConsistency: READ COMMITTED, Alembic migrations\nBackup/Encryption: Daily PITR, AES-256 at rest",
  },
  "uml.decision": {
    title: "Valid Token?",
    subtitle: "200 vs 401",
    accentColor: "#D97706",
    body: "Predicate: Signature valid AND not expired/revoked\nPass: Forward principal + scopes\nReject: 401 UNAUTHORIZED JSON envelope",
  },
  "uml.actor": {
    title: "End User",
    subtitle: "Web / Mobile",
    accentColor: "#475569",
    body: "Caller: Authenticated browser/mobile session\nConstraints: Thai+EN IME, mobile reconnect retry",
  },
  card: { title: "Task Title", body: "Concise notes", status: "todo", tag: "v1" },
  sticky: { text: "Idea or risk note", tone: "amber" },
  checklist: { title: "Launch Gate", items: [{ id: "i1", text: "Verify tests", done: false }] },
  kanban: { title: "Sprint", columns: [{ id: "c1", title: "To Do", items: [{ id: "k1", title: "Item" }] }] },
  table: { title: "Comparison", headers: ["Option", "Note"], rows: [["A", "Fast"]] },
  "doc.markdown": { title: "Spec", markdown: "## Context\n- Decision here" },
  code: { title: "Handler", language: "ts", code: "export const ok = true;" },
  callout: { title: "ADR-001", body: "Choose MIT dependency.", tone: "note" },
  section: { label: "Private VPC", tint: "#EFF6FF", borderColor: "#93C5FD", dashed: true },
  timeline: { title: "Roadmap", milestones: [{ id: "m1", title: "Alpha", date: "W1", status: "active" }] },
  "html.widget": {
    title: "Interactive Prototype",
    description: "Runs in strict sandbox (allow-scripts, CSP default-src 'none', no parent/API access).",
    preset: "flow-player",
    accentColor: "#2563EB",
    html: "<button onclick=\"this.textContent='Clicked!'\">Click me</button>",
  },
  "adr.card": {
    adrNumber: "ADR-001",
    title: "Use PostgreSQL for primary store",
    status: "proposed",
    context: "Need ACID transactions, JSONB attributes, and team familiarity.",
    decision: "Adopt PostgreSQL with PgBouncer connection pooling.",
    consequences: [
      { id: "c1", polarity: "positive", text: "Strong consistency for orders/ledger" },
      { id: "c2", polarity: "negative", text: "Requires migration discipline" },
    ],
    alternatives: [
      { id: "a1", option: "MongoDB", reasonRejected: "Relational joins required for billing" },
    ],
    references: ["https://www.postgresql.org/docs/current/"],
  },
  "evidence.card": {
    title: "Loan Return Readiness",
    claimKind: "synthetic_example",
    panelRole: "evidence",
    metricLabel: "Ready to reissue",
    numerator: "7",
    denominator: "10 returned items",
    period: "2026-Q4 sample",
    gate: "pending",
    reversingAssumption: "Unidentified case belongs to depot rather than spare shelf",
    gateRule: "Continue if verified readiness >= 80%",
    notes: "Separate observed facts from proposals and synthetic examples.",
  },
  "er.entity": {
    title: "orders",
    schemaName: "public",
    accentColor: "#0F766E",
    columns: [
      { id: "col1", name: "id", dataType: "uuid", pk: true, fk: false, unique: true, nullable: false, indexed: false },
      { id: "col2", name: "user_id", dataType: "uuid", pk: false, fk: true, unique: false, nullable: false, indexed: true, ref: "users.id" },
      { id: "col3", name: "status", dataType: "text", pk: false, fk: false, unique: false, nullable: false, indexed: true },
    ],
  },
  "diagram.sequence": {
    title: "Idempotent Order Retry",
    correlationId: "req_ord_42",
    accentColor: "#2563EB",
    participants: [
      { id: "client", name: "Client" },
      { id: "api", name: "Order API" },
      { id: "db", name: "Postgres" },
    ],
    messages: [
      { id: "m1", from: "client", to: "api", label: "POST /orders (Idempotency-Key)", kind: "sync" },
      { id: "m2", from: "api", to: "db", label: "INSERT OR GET", kind: "sync", latency: "12ms" },
      { id: "m3", from: "api", to: "client", label: "timeout after 2s", kind: "timeout", note: "Safe to retry with same key" },
    ],
  },
  "diagram.state": {
    title: "Payment Order Lifecycle",
    entityName: "PaymentOrder",
    accentColor: "#7C3AED",
    states: [
      { id: "created", label: "Created", kind: "initial" },
      { id: "pending", label: "Pending", kind: "normal" },
      { id: "settled", label: "Settled", kind: "terminal" },
      { id: "failed", label: "Failed", kind: "error" },
    ],
    transitions: [
      { id: "t1", from: "created", to: "pending", event: "submit" },
      { id: "t2", from: "pending", to: "settled", event: "ack", guard: "signature ok" },
      { id: "t3", from: "pending", to: "failed", event: "timeout", recovery: "manual reconcile" },
    ],
  },
  "animation.shot": {
    shotCode: "SH-01",
    title: "Opening Reveal",
    durationSec: 3.0,
    fps: 24,
    aspectRatio: "16:9",
    lookStyle: "Paper Cut",
    cameraCue: "Medium wide, slow push-in",
    actionCue: "Hero opens sketchbook; title card pops in on beat 2.",
    audioCue: "SFX page flip + warm kalimba sting",
    carryOverState: "Sketchbook open flat on center desk",
    status: "board",
  },
  emoji: { emoji: "🚀", label: "Ship" },
  media: { src: "https://example.com/demo.gif", alt: "Demo", caption: "Optional", fit: "contain" },
};

/**
 * Offline searchable catalog of Cloud services, brand/symbol icons, arrow presets,
 * and PatchOperation schemas so AI agents never have to guess valid keys.
 */
export function searchAgentCatalog(input: CatalogQuery = {}) {
  const section: CatalogSection = input.section ?? "all";
  const q = input.query?.trim().toLowerCase() ?? "";
  const limit = Math.min(Math.max(input.limit ?? 40, 1), 150);

  const out: Record<string, unknown> = {
    query: q || null,
    counts: {
      cloudProviders: CLOUD_PROVIDERS.length,
      cloudServices: CLOUD_SERVICES.length,
      symbols: SYMBOL_LIST.length,
      edgePresets: EDGE_STYLE_PRESETS.length,
      patchOps: PATCH_OPS_CHEATSHEET.length,
      blueprints: SYSTEM_DESIGN_BLUEPRINTS.length,
    },
  };

  if (section === "all" || section === "cloud") {
    const filtered = CLOUD_SERVICES.filter((s) => {
      if (input.provider && s.provider !== input.provider) return false;
      if (!q) return true;
      return (
        s.key.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.provider.toLowerCase().includes(q)
      );
    });
    out.cloud = {
      providers: CLOUD_PROVIDERS.map((p) => ({ id: p.id, name: p.name, shortName: p.shortName, logoKey: p.logoKey })),
      totalMatches: filtered.length,
      services: filtered.slice(0, limit).map((s) => ({
        key: s.key,
        provider: s.provider,
        name: s.name,
        category: s.category,
        role: s.role,
        suggestedKind: s.suggestedKind,
      })),
    };
  }

  if (section === "all" || section === "symbols") {
    const filtered = SYMBOL_LIST.filter((s) => {
      if (input.symbolCategory && s.category !== input.symbolCategory) return false;
      if (!q) return true;
      return (
        s.key.toLowerCase().includes(q) ||
        s.label.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    });
    out.symbols = {
      categories: SYMBOL_CATEGORIES,
      totalMatches: filtered.length,
      items: filtered.slice(0, limit),
    };
  }

  if (section === "all" || section === "edgePresets") {
    out.edgePresets = {
      presets: EDGE_STYLE_PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
        patch: p.patch,
      })),
      routingOptions: EDGE_ROUTING_OPTIONS,
      arrowheads: ARROWHEAD_OPTIONS,
      colors: EDGE_COLORS,
    };
  }

  if (section === "all" || section === "ops") {
    out.ops = {
      operations: PATCH_OPS_CHEATSHEET,
      nodeDataTemplates: NODE_DATA_TEMPLATES,
    };
  }

  if (section === "all" || section === "blueprints") {
    const matched = searchBlueprints(q || undefined);
    out.blueprints = {
      totalMatches: matched.length,
      createTool: "create_board_from_blueprint",
      items: matched.slice(0, limit).map((bp) => ({
        key: bp.key,
        number: bp.number,
        category: bp.category,
        title: bp.title,
        titleTh: bp.titleTh,
        badge: bp.badge,
        summary: bp.summary,
        principles: bp.principles,
        astrolabRefs: bp.astrolabRefs,
      })),
    };
  }

  return out;
}

function summarizeTitle(node: BoardNode): string {
  switch (node.kind) {
    case "frame":
    case "uml.service":
    case "uml.decision":
    case "uml.database":
    case "uml.actor":
    case "card":
    case "checklist":
    case "kanban":
    case "table":
    case "doc.markdown":
    case "code":
    case "callout":
    case "timeline":
    case "html.widget":
    case "evidence.card":
    case "er.entity":
    case "diagram.sequence":
    case "diagram.state":
      return node.data.title;
    case "adr.card":
      return `${node.data.adrNumber}: ${node.data.title}`;
    case "animation.shot":
      return `${node.data.shotCode}: ${node.data.title}`;
    case "section":
      return node.data.label;
    case "sticky":
      return node.data.text.slice(0, 60).replace(/\s+/g, " ");
    case "emoji":
      return `${node.data.emoji}${node.data.label ? ` ${node.data.label}` : ""}`;
    case "media":
      return node.data.caption || node.data.alt;
  }
}

function compactNode(node: BoardNode) {
  const base: Record<string, unknown> = {
    id: node.id,
    kind: node.kind,
    title: summarizeTitle(node),
  };
  if (node.locked) base.locked = true;
  if (node.kind.startsWith("uml.")) {
    const d = node.data as {
      subtitle?: string;
      body?: string;
      provider?: string;
      serviceKey?: string;
      serviceLabel?: string;
      targetFrameId?: string;
      insideItems?: string[];
    };
    if (d.subtitle) base.subtitle = d.subtitle;
    base.hasTechSpec = Boolean(d.body?.trim());
    if (d.serviceKey) {
      base.cloudService = { provider: d.provider, key: d.serviceKey, label: d.serviceLabel };
    }
    if (d.targetFrameId) base.targetFrameId = d.targetFrameId;
    if (d.insideItems?.length) base.insideItems = d.insideItems;
  } else if (node.kind === "card" || node.kind === "adr.card") {
    const d = node.data as { targetFrameId?: string; insideItems?: string[] };
    if (d.targetFrameId) base.targetFrameId = d.targetFrameId;
    if (d.insideItems?.length) base.insideItems = d.insideItems;
  }
  return base;
}

/**
 * Compact, token-efficient outline of a board for AI agents before calling get_board
 * or proposing patches.
 */
export function buildBoardOutline(
  doc: BoardDocument,
  meta: { version: number; updatedAt?: string; pendingProposalCount?: number },
) {
  const frames = (doc.nodes.filter((n) => n.kind === "frame") as FrameNode[]).sort(
    (a, b) => a.data.order - b.data.order,
  );
  const childrenByFrame = new Map<string, BoardNode[]>();
  const rootNodes: BoardNode[] = [];
  for (const n of doc.nodes) {
    if (n.kind === "frame") continue;
    if (n.parentId) {
      const list = childrenByFrame.get(n.parentId) ?? [];
      list.push(n);
      childrenByFrame.set(n.parentId, list);
    } else {
      rootNodes.push(n);
    }
  }

  const comments = doc.comments ?? [];
  const openComments = comments.filter((c) => !c.resolved);

  return {
    boardId: doc.id,
    title: doc.title,
    schemaVersion: doc.schemaVersion,
    version: meta.version,
    ...(meta.updatedAt ? { updatedAt: meta.updatedAt } : {}),
    counts: {
      frames: frames.length,
      nodes: doc.nodes.length,
      edges: doc.edges.length,
      pendingProposals: meta.pendingProposalCount ?? 0,
      openComments: openComments.length,
    },
    lens: resolveBoardLens(doc),
    lintSummary: lintBoard(doc).summary,
    frames: frames.map((f) => {
      const kids = childrenByFrame.get(f.id) ?? [];
      return {
        id: f.id,
        order: f.data.order,
        title: f.data.title,
        ...(f.data.description ? { description: f.data.description } : {}),
        locked: Boolean(f.locked),
        childCount: kids.length,
        children: kids.map(compactNode),
      };
    }),
    rootNodes: rootNodes.map(compactNode),
    edges: doc.edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourcePort: e.sourcePort,
      target: e.target,
      targetPort: e.targetPort,
      ...(e.label ? { label: e.label } : {}),
      style: e.style,
      arrowStart: e.arrowStart ?? "none",
      arrowEnd: e.arrowEnd,
      ...(e.strokeStyle ? { strokeStyle: e.strokeStyle } : {}),
      ...(e.color ? { color: e.color } : {}),
      ...(e.animated ? { animated: true } : {}),
    })),
    openComments: openComments.slice(0, 20).map((c) => ({
      id: c.id,
      targetId: c.targetId ?? null,
      author: c.author,
      text: c.text.slice(0, 200),
      createdAt: c.createdAt,
    })),
  };
}
