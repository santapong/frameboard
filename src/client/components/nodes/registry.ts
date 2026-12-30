import { getHtmlWidgetPreset } from "../../../shared/htmlWidgetPresets.js";
import type {
  BoardNode,
  NodeKind,
  Position,
  StickyTone,
} from "../../../shared/schema.js";

export interface NodeTemplate {
  kind: NodeKind;
  label: string;
  defaultSize: { width: number; height: number };
  create: (id: string, position: Position, frameCount: number) => BoardNode;
}

export const STICKY_TONES: Record<
  StickyTone,
  { bg: string; border: string; bar: string; ink: string }
> = {
  amber: { bg: "#FFFBEB", border: "#FDE68A", bar: "#F59E0B", ink: "#451A03" },
  sky: { bg: "#F0F9FF", border: "#BAE6FD", bar: "#0284C7", ink: "#0C4A6E" },
  emerald: { bg: "#ECFDF5", border: "#A7F3D0", bar: "#059669", ink: "#064E3B" },
  rose: { bg: "#FFF1F2", border: "#FECDD3", bar: "#E11D48", ink: "#881337" },
  slate: { bg: "#F8FAFC", border: "#CBD5E1", bar: "#475569", ink: "#0F172A" },
};

export const FORMAL_ACCENTS = [
  "#2563EB",
  "#0F766E",
  "#475569",
  "#7C3AED",
  "#B45309",
  "#BE123C",
];

export const NODE_REGISTRY: Record<NodeKind, NodeTemplate> = {
  frame: {
    kind: "frame",
    label: "Frame",
    defaultSize: { width: 560, height: 380 },
    create: (id, position, frameCount) => ({
      id,
      kind: "frame",
      position,
      size: { width: 560, height: 380 },
      data: {
        title: `Frame ${frameCount + 1}`,
        fill: "#FFFFFF",
        borderColor: "#CBD5E1",
        clipContent: true,
        order: frameCount,
      },
    }),
  },
  "uml.service": {
    kind: "uml.service",
    label: "Service",
    defaultSize: { width: 196, height: 92 },
    create: (id, position) => ({
      id,
      kind: "uml.service",
      position,
      size: { width: 196, height: 92 },
      data: {
        title: "Service Node",
        subtitle: "API / Worker",
        accentColor: "#2563EB",
      },
    }),
  },
  "uml.decision": {
    kind: "uml.decision",
    label: "Decision",
    defaultSize: { width: 170, height: 112 },
    create: (id, position) => ({
      id,
      kind: "uml.decision",
      position,
      size: { width: 170, height: 112 },
      data: {
        title: "Condition?",
        subtitle: "Yes / No",
        accentColor: "#B45309",
      },
    }),
  },
  "uml.database": {
    kind: "uml.database",
    label: "Database",
    defaultSize: { width: 184, height: 96 },
    create: (id, position) => ({
      id,
      kind: "uml.database",
      position,
      size: { width: 184, height: 96 },
      data: {
        title: "SQLite Store",
        subtitle: "WAL Mode",
        accentColor: "#0F766E",
      },
    }),
  },
  "uml.actor": {
    kind: "uml.actor",
    label: "Actor",
    defaultSize: { width: 176, height: 84 },
    create: (id, position) => ({
      id,
      kind: "uml.actor",
      position,
      size: { width: 176, height: 84 },
      data: {
        title: "User / Team",
        subtitle: "External Role",
        accentColor: "#475569",
      },
    }),
  },
  card: {
    kind: "card",
    label: "Card",
    defaultSize: { width: 236, height: 148 },
    create: (id, position) => ({
      id,
      kind: "card",
      position,
      size: { width: 236, height: 148 },
      data: {
        title: "Structured Card",
        body: "Key decision or spec detail.",
        status: "todo",
        tag: "spec",
      },
    }),
  },
  sticky: {
    kind: "sticky",
    label: "Sticky",
    defaultSize: { width: 184, height: 132 },
    create: (id, position) => ({
      id,
      kind: "sticky",
      position,
      size: { width: 184, height: 132 },
      data: {
        text: "Note / idea",
        tone: "amber",
      },
    }),
  },
  checklist: {
    kind: "checklist",
    label: "Checklist",
    defaultSize: { width: 268, height: 224 },
    create: (id, position) => ({
      id,
      kind: "checklist",
      position,
      size: { width: 268, height: 224 },
      data: {
        title: "Action Checklist",
        items: [
          { id: generateId("chk"), text: "Define scope & acceptance", done: true },
          { id: generateId("chk"), text: "Review architecture frame", done: false },
          { id: generateId("chk"), text: "Verify Thai IME & export", done: false },
        ],
      },
    }),
  },
  kanban: {
    kind: "kanban",
    label: "Kanban",
    defaultSize: { width: 560, height: 280 },
    create: (id, position) => ({
      id,
      kind: "kanban",
      position,
      size: { width: 560, height: 280 },
      data: {
        title: "Sprint Mini Kanban",
        columns: [
          { id: generateId("col"), title: "To Do", items: [{ id: generateId("kc"), title: "Spec review" }] },
          { id: generateId("col"), title: "Doing", items: [{ id: generateId("kc"), title: "Slice 2C widgets" }] },
          { id: generateId("col"), title: "Done", items: [{ id: generateId("kc"), title: "MCP proposals" }] },
        ],
      },
    }),
  },
  table: {
    kind: "table",
    label: "Table",
    defaultSize: { width: 420, height: 204 },
    create: (id, position) => ({
      id,
      kind: "table",
      position,
      size: { width: 420, height: 204 },
      data: {
        title: "Comparison Table",
        headers: ["Option", "License", "Status"],
        rows: [
          ["@xyflow/react", "MIT", "Selected"],
          ["tldraw", "Source-available", "Backup"],
        ],
      },
    }),
  },
  "doc.markdown": {
    kind: "doc.markdown",
    label: "Markdown Doc",
    defaultSize: { width: 340, height: 256 },
    create: (id, position) => ({
      id,
      kind: "doc.markdown",
      position,
      size: { width: 340, height: 256 },
      data: {
        title: "Spec Note (MD)",
        markdown:
          "## Overview\n- Write concise **spec notes**\n- Keep `version` guards intact\n\n```text\nPUT /api/boards/:id -> 409 on stale\n```",
      },
    }),
  },
  emoji: {
    kind: "emoji",
    label: "Emoji",
    defaultSize: { width: 96, height: 96 },
    create: (id, position) => ({
      id,
      kind: "emoji",
      position,
      size: { width: 96, height: 96 },
      data: {
        emoji: "🚀",
      },
    }),
  },
  media: {
    kind: "media",
    label: "GIF / Image",
    defaultSize: { width: 260, height: 200 },
    create: (id, position) => ({
      id,
      kind: "media",
      position,
      size: { width: 260, height: 200 },
      data: {
        src: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
        alt: "GIF / Image",
        mimeType: "image/gif",
        fit: "contain",
      },
    }),
  },
  code: {
    kind: "code",
    label: "Code Block",
    defaultSize: { width: 340, height: 210 },
    create: (id, position) => ({
      id,
      kind: "code",
      position,
      size: { width: 340, height: 210 },
      data: {
        title: "API Payload",
        language: "json",
        code: '{\n  "status": "ok",\n  "version": 2\n}',
      },
    }),
  },
  callout: {
    kind: "callout",
    label: "Callout / ADR",
    defaultSize: { width: 320, height: 112 },
    create: (id, position) => ({
      id,
      kind: "callout",
      position,
      size: { width: 320, height: 112 },
      data: {
        title: "Design Constraint",
        body: "Keep 1-level Frame containment so exports and diffs stay clean.",
        tone: "info",
      },
    }),
  },
  section: {
    kind: "section",
    label: "Zone / Subnet",
    defaultSize: { width: 420, height: 260 },
    create: (id, position) => ({
      id,
      kind: "section",
      position,
      size: { width: 420, height: 260 },
      zIndex: 2,
      data: {
        label: "VPC Private Subnet",
        tint: "#EFF6FF",
        borderColor: "#93C5FD",
        dashed: true,
      },
    }),
  },
  timeline: {
    kind: "timeline",
    label: "Timeline",
    defaultSize: { width: 560, height: 168 },
    create: (id, position) => ({
      id,
      kind: "timeline",
      position,
      size: { width: 560, height: 168 },
      data: {
        title: "Release Roadmap",
        milestones: [
          { id: generateId("ms"), title: "Spec", date: "Week 1", status: "done" },
          { id: generateId("ms"), title: "Build", date: "Week 2", status: "active" },
          { id: generateId("ms"), title: "QA & Ship", date: "Week 3", status: "planned" },
        ],
      },
    }),
  },
  "html.widget": {
    kind: "html.widget",
    label: "Interactive HTML",
    defaultSize: { width: 420, height: 320 },
    create: (id, position) => {
      const p = getHtmlWidgetPreset("flow-player");
      return {
        id,
        kind: "html.widget",
        position,
        size: { width: 420, height: 320 },
        data: {
          title: p.label,
          description: p.description,
          preset: p.id,
          accentColor: "#2563EB",
          html: p.html,
        },
      };
    },
  },
  "adr.card": {
    kind: "adr.card",
    label: "ADR Decision Card",
    defaultSize: { width: 380, height: 320 },
    create: (id, position) => ({
      id,
      kind: "adr.card",
      position,
      size: { width: 380, height: 320 },
      data: {
        adrNumber: "ADR-001",
        title: "Use PostgreSQL for primary database",
        status: "proposed",
        date: "2026-12-30",
        owner: "Architecture",
        context:
          "Need strong ACID transactions for orders/ledger, JSONB attributes, and team familiarity.",
        decision: "Adopt PostgreSQL 16 as primary store with PgBouncer pooling.",
        consequences: [
          { id: generateId("con"), polarity: "positive", text: "ACID compliance for financial records" },
          { id: generateId("con"), polarity: "negative", text: "Vertical scaling ceiling needs read replicas" },
          { id: generateId("con"), polarity: "neutral", text: "Requires migration discipline from SQLite dev" },
        ],
        alternatives: [
          { id: generateId("alt"), option: "MySQL", reasonRejected: "Less rich JSON indexing & CTE ergonomics" },
          { id: generateId("alt"), option: "MongoDB", reasonRejected: "Orders & inventory require relational joins" },
        ],
        references: ["https://www.postgresql.org/docs/current/"],
      },
    }),
  },
  "evidence.card": {
    kind: "evidence.card",
    label: "Evidence & Metric Gate",
    defaultSize: { width: 360, height: 300 },
    create: (id, position) => ({
      id,
      kind: "evidence.card",
      position,
      size: { width: 360, height: 300 },
      data: {
        title: "Loan Return Readiness",
        claimKind: "synthetic_example",
        panelRole: "evidence",
        metricLabel: "Ready to reissue",
        numerator: "7",
        denominator: "10 returned items",
        period: "Astrolab worked example",
        owner: "Operations",
        source: "decision-whiteboard.md",
        reversingAssumption: "Unidentified case belongs to depot rather than spare shelf.",
        gate: "pending",
        gateRule: "Continue if verified readiness >= 80% on matched cutoff.",
        notes: "Separate dated observations, proposals, synthetic examples, and unknowns.",
      },
    }),
  },
  "er.entity": {
    kind: "er.entity",
    label: "ER Data Entity",
    defaultSize: { width: 300, height: 240 },
    create: (id, position) => ({
      id,
      kind: "er.entity",
      position,
      size: { width: 300, height: 240 },
      data: {
        title: "orders",
        schemaName: "public",
        accentColor: "#0F766E",
        notes: "Transactional order header with idempotency key.",
        columns: [
          { id: generateId("col"), name: "id", dataType: "uuid", pk: true, fk: false, unique: true, nullable: false, indexed: false },
          { id: generateId("col"), name: "user_id", dataType: "uuid", pk: false, fk: true, unique: false, nullable: false, indexed: true, ref: "users.id" },
          { id: generateId("col"), name: "idempotency_key", dataType: "text", pk: false, fk: false, unique: true, nullable: false, indexed: true },
          { id: generateId("col"), name: "status", dataType: "text", pk: false, fk: false, unique: false, nullable: false, indexed: true },
          { id: generateId("col"), name: "total_cents", dataType: "bigint", pk: false, fk: false, unique: false, nullable: false, indexed: false },
        ],
      },
    }),
  },
  "diagram.sequence": {
    kind: "diagram.sequence",
    label: "Sequence Stepper",
    defaultSize: { width: 460, height: 320 },
    create: (id, position) => ({
      id,
      kind: "diagram.sequence",
      position,
      size: { width: 460, height: 320 },
      data: {
        title: "Idempotent Checkout & Timeout Retry",
        correlationId: "req_ord_8f2a",
        accentColor: "#2563EB",
        participants: [
          { id: "client", name: "Client", role: "Web/App" },
          { id: "api", name: "Order API", role: "Gateway" },
          { id: "db", name: "Postgres", role: "Primary" },
        ],
        messages: [
          { id: generateId("msg"), from: "client", to: "api", label: "POST /orders (Key=abc)", kind: "sync", latency: "14ms", note: "Caller attaches durable Idempotency-Key." },
          { id: generateId("msg"), from: "api", to: "db", label: "INSERT ON CONFLICT", kind: "sync", latency: "8ms", note: "Unique constraint guards duplicate charges." },
          { id: generateId("msg"), from: "api", to: "client", label: "Network timeout (2s)", kind: "timeout", note: "Outcome unknown — client retries safely." },
          { id: generateId("msg"), from: "client", to: "api", label: "RETRY POST /orders (Key=abc)", kind: "async", note: "Same key replays stored response." },
          { id: generateId("msg"), from: "api", to: "client", label: "200 OK (existing order)", kind: "reply", latency: "5ms", note: "Exactly-once state transition preserved." },
        ],
      },
    }),
  },
  "diagram.state": {
    kind: "diagram.state",
    label: "State Machine Stepper",
    defaultSize: { width: 440, height: 300 },
    create: (id, position) => ({
      id,
      kind: "diagram.state",
      position,
      size: { width: 440, height: 300 },
      data: {
        title: "Payment Order Lifecycle",
        entityName: "PaymentOrder",
        accentColor: "#7C3AED",
        states: [
          { id: "created", label: "Created", kind: "initial", owner: "Checkout" },
          { id: "pending", label: "Pending", kind: "normal", owner: "Gateway" },
          { id: "retrying", label: "Retrying", kind: "normal", owner: "Worker" },
          { id: "settled", label: "Settled", kind: "terminal", owner: "Ledger" },
          { id: "failed", label: "Failed", kind: "error", owner: "Ops" },
        ],
        transitions: [
          { id: generateId("tr"), from: "created", to: "pending", event: "submit" },
          { id: generateId("tr"), from: "pending", to: "settled", event: "ack", guard: "hmac ok" },
          { id: generateId("tr"), from: "pending", to: "retrying", event: "timeout", recovery: "backoff 2×" },
          { id: generateId("tr"), from: "retrying", to: "settled", event: "reconcile_ok" },
          { id: generateId("tr"), from: "retrying", to: "failed", event: "max_retries", recovery: "alert ops" },
        ],
      },
    }),
  },
  "animation.shot": {
    kind: "animation.shot",
    label: "Storyboard Shot",
    defaultSize: { width: 360, height: 340 },
    create: (id, position) => ({
      id,
      kind: "animation.shot",
      position,
      size: { width: 360, height: 340 },
      data: {
        shotCode: "SH-01",
        title: "Opening Reveal",
        durationSec: 3.0,
        fps: 24,
        aspectRatio: "16:9",
        lookStyle: "Paper Cut",
        cameraCue: "Medium wide, slow 4% push-in",
        actionCue: "Hero opens sketchbook on desk; title pops on beat 2.",
        audioCue: "SFX page flip + warm kalimba sting",
        carryOverState: "Sketchbook flat open, center frame, warm rim light",
        status: "board",
      },
    }),
  },
};

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
