import { z } from "zod";
import { SYMBOL_KEYS } from "./symbols.js";

export const SCHEMA_VERSION = 2 as const;
export const SUPPORTED_SCHEMA_VERSIONS = [1, 2] as const;
export const MAX_BOARD_BYTES = 5 * 1024 * 1024;
export const FRAME_HEADER_HEIGHT = 40;
export const MAX_TABLE_COLS = 20;
export const MAX_TABLE_ROWS = 50;

const finiteNumber = z.number().refine(Number.isFinite, {
  message: "Must be a finite number",
});

const positiveFinite = finiteNumber.refine((n) => n > 0, {
  message: "Must be greater than 0",
});

const idString = z.string().min(1).max(120);
const colorString = z.string().regex(/^#[0-9a-fA-F]{6}$/, {
  message: "Expected 6-digit hex color (e.g. #CBD5E1)",
});

export const PositionSchema = z.object({
  x: finiteNumber,
  y: finiteNumber,
});

export const SizeSchema = z.object({
  width: positiveFinite,
  height: positiveFinite,
});

export const ViewportSchema = z.object({
  x: finiteNumber,
  y: finiteNumber,
  zoom: finiteNumber.refine((zVal) => zVal >= 0.1 && zVal <= 4.0, {
    message: "Zoom must be between 0.1 and 4.0",
  }),
});

export const FrameDataSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  fill: colorString.default("#FFFFFF"),
  borderColor: colorString.default("#CBD5E1"),
  clipContent: z.boolean().default(true),
  order: z.number().int().finite().min(0).default(0),
});

export const InfraIconSchema = z.enum(SYMBOL_KEYS);

export const MAX_MEDIA_BYTES = 1_500_000;

/**
 * Allows safe HTTPS direct image/GIF URLs, localhost HTTP dev URLs, or base64
 * data URIs strictly limited to gif/png/jpeg/webp (blocks SVG/HTML XSS).
 */
export function isSafeMediaSrc(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (/^\/api\/media\/[a-f0-9]{64}$/.test(s)) return true;
  if (/^data:image\/(gif|png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) {
    return true;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const EmojiDataSchema = z.object({
  emoji: z.string().min(1).max(16),
  label: z.string().max(60).optional(),
  bgTint: colorString.optional(),
});

export const MediaDataSchema = z.object({
  src: z
    .string()
    .min(1)
    .max(2_200_000)
    .refine(isSafeMediaSrc, {
      message: "Media source must be an https:// image/GIF URL or base64 gif/png/jpeg/webp data URI.",
    }),
  alt: z.string().max(120).default("GIF / Image"),
  mimeType: z
    .enum(["image/gif", "image/png", "image/jpeg", "image/webp"])
    .default("image/gif"),
  fit: z.enum(["contain", "cover"]).default("contain"),
  caption: z.string().max(200).optional(),
});

// --- Extended Formal Diagram & Planning Components ---
export const CodeLanguageSchema = z.enum([
  "ts",
  "js",
  "py",
  "go",
  "rust",
  "sql",
  "json",
  "yaml",
  "bash",
  "text",
]);

export const CodeDataSchema = z.object({
  title: z.string().min(1).max(200),
  language: CodeLanguageSchema.default("ts"),
  code: z.string().max(20000).default(""),
});

export const CalloutToneSchema = z.enum(["info", "tip", "warning", "danger", "note"]);

export const CalloutDataSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(5000).default(""),
  tone: CalloutToneSchema.default("info"),
});

export const SectionDataSchema = z.object({
  label: z.string().min(1).max(160),
  tint: colorString.default("#EFF6FF"),
  borderColor: colorString.default("#93C5FD"),
  dashed: z.boolean().default(true),
  icon: InfraIconSchema.optional(),
  provider: z.enum(["gcp", "aws", "azure", "cloudflare", "k8s", "ai"]).optional(),
  subtitle: z.string().max(120).optional(),
  items: z.array(z.string().min(1).max(60)).max(20).optional(),
});

export const TimelineMilestoneSchema = z.object({
  id: idString,
  title: z.string().min(1).max(120),
  date: z.string().max(40).default(""),
  status: z.enum(["planned", "active", "done", "blocked"]).default("planned"),
});

export const TimelineDataSchema = z.object({
  title: z.string().min(1).max(200),
  milestones: z.array(TimelineMilestoneSchema).min(1).max(12),
});

export const HtmlWidgetPresetSchema = z.enum([
  "flow-player",
  "quorum-calc",
  "workflow-review",
  "ui-prototype",
  "blank",
]);

/**
 * Allows safe HTTPS video URLs or localhost HTTP dev URLs for storyboard shot playback.
 * Explicitly blocks javascript:, data:, blob:, file:, and relative unvalidated URIs.
 */
export function isSafeVideoSrc(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const HtmlWidgetDataSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(400).optional(),
  html: z.string().max(60_000).default(""),
  preset: HtmlWidgetPresetSchema.optional(),
  accentColor: colorString.default("#2563EB"),
});

// --- Astrolab Formal & Interactive Box Suite (v0.8) ---
export const AdrStatusSchema = z.enum([
  "proposed",
  "accepted",
  "deprecated",
  "superseded",
]);

export const AdrConsequenceSchema = z.object({
  id: idString,
  polarity: z.enum(["positive", "negative", "neutral"]),
  text: z.string().min(1).max(400),
});

export const AdrAlternativeSchema = z.object({
  id: idString,
  option: z.string().min(1).max(120),
  reasonRejected: z.string().max(400).default(""),
});

export const AdrCardDataSchema = z.object({
  adrNumber: z.string().min(1).max(24).default("ADR-001"),
  title: z.string().min(1).max(200),
  status: AdrStatusSchema.default("proposed"),
  supersededBy: z.string().max(60).optional(),
  date: z.string().max(40).optional(),
  owner: z.string().max(80).optional(),
  context: z.string().max(3000).default(""),
  decision: z.string().max(3000).default(""),
  consequences: z.array(AdrConsequenceSchema).max(30).default([]),
  alternatives: z.array(AdrAlternativeSchema).max(15).default([]),
  references: z.array(z.string().max(300)).max(15).default([]),
  targetFrameId: idString.optional(),
});

export const EvidenceClaimKindSchema = z.enum([
  "observed_fact",
  "hypothesis",
  "synthetic_example",
  "unknown",
]);

export const EvidencePanelRoleSchema = z.enum([
  "evidence",
  "trial",
  "economics",
  "decision",
  "handoff",
  "offer",
]);

export const EvidenceGateSchema = z.enum([
  "pending",
  "continue",
  "stop",
  "defer",
  "revise",
]);

export const EvidenceCardDataSchema = z.object({
  title: z.string().min(1).max(200),
  claimKind: EvidenceClaimKindSchema.default("hypothesis"),
  panelRole: EvidencePanelRoleSchema.default("evidence"),
  metricLabel: z.string().max(120).optional(),
  numerator: z.string().max(60).optional(),
  denominator: z.string().max(80).optional(),
  period: z.string().max(80).optional(),
  observedAt: z.string().max(40).optional(),
  owner: z.string().max(80).optional(),
  source: z.string().max(300).optional(),
  reversingAssumption: z.string().max(600).optional(),
  gate: EvidenceGateSchema.default("pending"),
  gateRule: z.string().max(600).optional(),
  notes: z.string().max(3000).default(""),
});

export const ErColumnSchema = z.object({
  id: idString,
  name: z.string().min(1).max(80),
  dataType: z.string().min(1).max(60),
  pk: z.boolean().default(false),
  fk: z.boolean().default(false),
  unique: z.boolean().default(false),
  nullable: z.boolean().default(false),
  indexed: z.boolean().default(false),
  ref: z.string().max(100).optional(),
});

export const ErEntityDataSchema = z.object({
  title: z.string().min(1).max(120),
  schemaName: z.string().max(60).optional(),
  accentColor: colorString.default("#0F766E"),
  notes: z.string().max(1500).optional(),
  columns: z.array(ErColumnSchema).min(1).max(40),
});

export const SequenceParticipantSchema = z.object({
  id: idString,
  name: z.string().min(1).max(60),
  role: z.string().max(60).optional(),
  color: colorString.optional(),
});

export const SequenceMessageKindSchema = z.enum([
  "sync",
  "async",
  "reply",
  "timeout",
  "error",
]);

export const SequenceMessageSchema = z.object({
  id: idString,
  from: idString,
  to: idString,
  label: z.string().min(1).max(160),
  kind: SequenceMessageKindSchema.default("sync"),
  latency: z.string().max(40).optional(),
  note: z.string().max(400).optional(),
});

export const SequenceDiagramDataSchema = z.object({
  title: z.string().min(1).max(200),
  correlationId: z.string().max(80).optional(),
  accentColor: colorString.default("#2563EB"),
  participants: z.array(SequenceParticipantSchema).min(2).max(8),
  messages: z.array(SequenceMessageSchema).min(1).max(30),
});

export const StateItemKindSchema = z.enum([
  "initial",
  "normal",
  "terminal",
  "error",
]);

export const StateItemSchema = z.object({
  id: idString,
  label: z.string().min(1).max(60),
  kind: StateItemKindSchema.default("normal"),
  owner: z.string().max(60).optional(),
});

export const StateTransitionSchema = z.object({
  id: idString,
  from: idString,
  to: idString,
  event: z.string().min(1).max(100),
  guard: z.string().max(120).optional(),
  recovery: z.string().max(160).optional(),
});

export const StateDiagramDataSchema = z.object({
  title: z.string().min(1).max(200),
  entityName: z.string().max(80).optional(),
  accentColor: colorString.default("#7C3AED"),
  states: z.array(StateItemSchema).min(2).max(12),
  transitions: z.array(StateTransitionSchema).min(1).max(30),
});

export const AnimationAspectRatioSchema = z.enum(["16:9", "9:16", "1:1", "4:3"]);

export const AnimationShotStatusSchema = z.enum([
  "idea",
  "board",
  "animatic",
  "rendered",
  "approved",
]);

export const AnimationShotDataSchema = z.object({
  shotCode: z.string().min(1).max(32).default("SH-01"),
  title: z.string().min(1).max(200),
  durationSec: finiteNumber
    .refine((n) => n >= 0.1 && n <= 600, {
      message: "durationSec must be 0.1..600",
    })
    .default(3.0),
  fps: z.number().int().min(1).max(120).default(24),
  aspectRatio: AnimationAspectRatioSchema.default("16:9"),
  lookStyle: z.string().max(80).optional(),
  posterSrc: z
    .string()
    .max(2_200_000)
    .refine(isSafeMediaSrc, { message: "Invalid poster image source." })
    .optional(),
  videoSrc: z
    .string()
    .max(2000)
    .refine(isSafeVideoSrc, {
      message: "Video source must be https:// or localhost http:// URL.",
    })
    .optional(),
  cameraCue: z.string().max(300).default(""),
  actionCue: z.string().max(800).default(""),
  audioCue: z.string().max(400).default(""),
  carryOverState: z.string().max(400).default(""),
  status: AnimationShotStatusSchema.default("board"),
});

export const UmlDataSchema = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(300).optional(),
  accentColor: colorString.default("#2563EB"),
  body: z.string().max(4000).optional(),
  icon: InfraIconSchema.optional(),
  provider: z.enum(["gcp", "aws", "azure", "cloudflare", "k8s", "ai"]).optional(),
  serviceKey: z.string().max(80).optional(),
  serviceLabel: z.string().max(80).optional(),
  serviceCategory: z.string().max(40).optional(),
  targetFrameId: idString.optional(),
  insideItems: z.array(z.string().min(1).max(60)).max(20).optional(),
});

export const CardStatusSchema = z.enum([
  "todo",
  "in_progress",
  "review",
  "done",
  "note",
]);

export const CardDataSchema = z.object({
  title: z.string().min(1).max(200),
  body: z.string().max(10000).default(""),
  status: CardStatusSchema.optional(),
  tag: z.string().max(60).optional(),
  targetFrameId: idString.optional(),
  insideItems: z.array(z.string().min(1).max(60)).max(20).optional(),
});

export const StickyToneSchema = z.enum([
  "amber",
  "sky",
  "emerald",
  "rose",
  "slate",
]);

export const StickyDataSchema = z.object({
  text: z.string().max(4000).default(""),
  tone: StickyToneSchema.default("amber"),
});

// --- Slice 2C Formal Structured Component Schemas ---
export const ChecklistItemSchema = z.object({
  id: idString,
  text: z.string().max(500),
  done: z.boolean().default(false),
});

export const ChecklistDataSchema = z.object({
  title: z.string().min(1).max(200),
  items: z.array(ChecklistItemSchema).max(200).default([]),
});

export const KanbanCardItemSchema = z.object({
  id: idString,
  title: z.string().min(1).max(300),
  tag: z.string().max(40).optional(),
});

export const KanbanColumnSchema = z.object({
  id: idString,
  title: z.string().min(1).max(80),
  items: z.array(KanbanCardItemSchema).max(100).default([]),
});

export const KanbanDataSchema = z.object({
  title: z.string().min(1).max(200),
  columns: z.array(KanbanColumnSchema).min(1).max(6),
});

export const TableDataSchema = z
  .object({
    title: z.string().min(1).max(200),
    headers: z.array(z.string().max(200)).min(1).max(MAX_TABLE_COLS),
    rows: z
      .array(z.array(z.string().max(1000)).min(1).max(MAX_TABLE_COLS))
      .max(MAX_TABLE_ROWS),
  })
  .refine(
    (tbl) => tbl.rows.every((r) => r.length === tbl.headers.length),
    { message: "Every table row must match header column count." },
  );

export const MarkdownDocDataSchema = z.object({
  title: z.string().min(1).max(200),
  markdown: z.string().max(30000).default(""),
});

const BaseNodeFields = {
  id: idString,
  parentId: idString.optional(),
  position: PositionSchema,
  size: SizeSchema,
  zIndex: finiteNumber.optional(),
  locked: z.boolean().optional(),
};

export const FrameNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("frame"),
  data: FrameDataSchema,
});

export const UmlNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.enum(["uml.service", "uml.decision", "uml.database", "uml.actor"]),
  data: UmlDataSchema,
});

export const CardNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("card"),
  data: CardDataSchema,
});

export const StickyNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("sticky"),
  data: StickyDataSchema,
});

export const ChecklistNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("checklist"),
  data: ChecklistDataSchema,
});

export const KanbanNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("kanban"),
  data: KanbanDataSchema,
});

export const TableNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("table"),
  data: TableDataSchema,
});

export const MarkdownDocNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("doc.markdown"),
  data: MarkdownDocDataSchema,
});

export const EmojiNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("emoji"),
  data: EmojiDataSchema,
});

export const MediaNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("media"),
  data: MediaDataSchema,
});

export const CodeNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("code"),
  data: CodeDataSchema,
});

export const CalloutNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("callout"),
  data: CalloutDataSchema,
});

export const SectionNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("section"),
  data: SectionDataSchema,
});

export const TimelineNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("timeline"),
  data: TimelineDataSchema,
});

export const HtmlWidgetNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("html.widget"),
  data: HtmlWidgetDataSchema,
});

export const AdrCardNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("adr.card"),
  data: AdrCardDataSchema,
});

export const EvidenceCardNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("evidence.card"),
  data: EvidenceCardDataSchema,
});

export const ErEntityNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("er.entity"),
  data: ErEntityDataSchema,
});

export const SequenceDiagramNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("diagram.sequence"),
  data: SequenceDiagramDataSchema,
});

export const StateDiagramNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("diagram.state"),
  data: StateDiagramDataSchema,
});

export const AnimationShotNodeSchema = z.object({
  ...BaseNodeFields,
  kind: z.literal("animation.shot"),
  data: AnimationShotDataSchema,
});

export const BoardNodeSchema = z.discriminatedUnion("kind", [
  FrameNodeSchema,
  UmlNodeSchema,
  CardNodeSchema,
  StickyNodeSchema,
  ChecklistNodeSchema,
  KanbanNodeSchema,
  TableNodeSchema,
  MarkdownDocNodeSchema,
  EmojiNodeSchema,
  MediaNodeSchema,
  CodeNodeSchema,
  CalloutNodeSchema,
  SectionNodeSchema,
  TimelineNodeSchema,
  HtmlWidgetNodeSchema,
  AdrCardNodeSchema,
  EvidenceCardNodeSchema,
  ErEntityNodeSchema,
  SequenceDiagramNodeSchema,
  StateDiagramNodeSchema,
  AnimationShotNodeSchema,
]);

export const PortIdSchema = z.enum(["top", "right", "bottom", "left"]);

export const EdgeRoutingSchema = z.enum(["orthogonal", "step", "curved", "straight"]);
export const ArrowHeadSchema = z.enum([
  "none",
  "arrow",
  "open",
  "diamond",
  "filled-diamond",
  "dot",
  "er-one",
  "er-one-only",
  "er-zero-one",
  "er-many",
  "er-zero-many",
]);
export const EdgeStrokeStyleSchema = z.enum(["solid", "dashed", "dotted"]);

export const ConnectorEdgeSchema = z.object({
  id: idString,
  source: idString,
  sourcePort: PortIdSchema,
  target: idString,
  targetPort: PortIdSchema,
  style: EdgeRoutingSchema.default("orthogonal"),
  arrowStart: ArrowHeadSchema.optional(),
  arrowEnd: ArrowHeadSchema.default("arrow"),
  strokeStyle: EdgeStrokeStyleSchema.optional(),
  strokeWidth: z.number().finite().min(1).max(6).optional(),
  color: colorString.optional(),
  animated: z.boolean().optional(),
  label: z.string().max(200).optional(),
  dashed: z.boolean().optional(),
});

export const CommentThreadSchema = z.object({
  id: idString,
  targetId: idString.optional(), // Frame or node ID (undefined = board-level)
  author: z.string().min(1).max(80),
  text: z.string().min(1).max(2000),
  resolved: z.boolean().default(false),
  createdAt: z.string().min(1).max(60),
});

export const VotingSessionSchema = z.object({
  active: z.boolean().default(false),
  maxVotesPerPerson: z.number().int().finite().min(1).max(20).default(3),
  /** Map of voterName -> array of target node IDs (may repeat for multi-dot voting). */
  votesByVoter: z.record(z.string(), z.array(idString)).default({}),
});

export const TimerStateSchema = z.object({
  running: z.boolean().default(false),
  durationMs: z.number().int().finite().min(1000).max(24 * 3600 * 1000).default(300000),
  remainingMs: z.number().int().finite().min(0).max(24 * 3600 * 1000).default(300000),
  endsAt: z.string().nullable().default(null), // ISO-8601 UTC when running
});

export const BoardLensSchema = z.enum([
  "engineering",
  "executive",
  "finance",
  "marketing",
  "business",
]);
export type BoardLens = z.infer<typeof BoardLensSchema>;

export const BoardDocumentSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: idString,
  title: z.string().transform((s) => s.trim()).pipe(z.string().min(1).max(200)),
  viewport: ViewportSchema,
  nodes: z.array(BoardNodeSchema),
  edges: z.array(ConnectorEdgeSchema),
  comments: z.array(CommentThreadSchema).optional(),
  voting: VotingSessionSchema.optional(),
  timer: TimerStateSchema.optional(),
  metadata: z
    .object({
      createdFrom: z.string().max(100).optional(),
      migratedFromVersion: z.number().int().optional(),
      lens: BoardLensSchema.optional(),
      tags: z
        .array(
          z
            .string()
            .transform((s) => s.trim().toLowerCase())
            .pipe(z.string().min(1).max(32)),
        )
        .max(20)
        .optional(),
      group: z
        .string()
        .transform((s) => s.trim())
        .pipe(z.string().min(1).max(60))
        .optional(),
      author: z.string().max(80).optional(),
    })
    .optional(),
});

export type Position = z.infer<typeof PositionSchema>;
export type Size = z.infer<typeof SizeSchema>;
export type Viewport = z.infer<typeof ViewportSchema>;
export type FrameNode = z.infer<typeof FrameNodeSchema>;
export type UmlNode = z.infer<typeof UmlNodeSchema>;
export type CardNode = z.infer<typeof CardNodeSchema>;
export type StickyNode = z.infer<typeof StickyNodeSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type ChecklistNode = z.infer<typeof ChecklistNodeSchema>;
export type KanbanCardItem = z.infer<typeof KanbanCardItemSchema>;
export type KanbanColumn = z.infer<typeof KanbanColumnSchema>;
export type KanbanNode = z.infer<typeof KanbanNodeSchema>;
export type TableNode = z.infer<typeof TableNodeSchema>;
export type MarkdownDocNode = z.infer<typeof MarkdownDocNodeSchema>;
export type EmojiNode = z.infer<typeof EmojiNodeSchema>;
export type MediaNode = z.infer<typeof MediaNodeSchema>;
export type CodeLanguage = z.infer<typeof CodeLanguageSchema>;
export type CodeNode = z.infer<typeof CodeNodeSchema>;
export type CalloutTone = z.infer<typeof CalloutToneSchema>;
export type CalloutNode = z.infer<typeof CalloutNodeSchema>;
export type SectionNode = z.infer<typeof SectionNodeSchema>;
export type TimelineMilestone = z.infer<typeof TimelineMilestoneSchema>;
export type TimelineNode = z.infer<typeof TimelineNodeSchema>;
export type HtmlWidgetPresetId = z.infer<typeof HtmlWidgetPresetSchema>;
export type HtmlWidgetNode = z.infer<typeof HtmlWidgetNodeSchema>;
export type AdrStatus = z.infer<typeof AdrStatusSchema>;
export type AdrConsequence = z.infer<typeof AdrConsequenceSchema>;
export type AdrAlternative = z.infer<typeof AdrAlternativeSchema>;
export type AdrCardNode = z.infer<typeof AdrCardNodeSchema>;
export type EvidenceClaimKind = z.infer<typeof EvidenceClaimKindSchema>;
export type EvidencePanelRole = z.infer<typeof EvidencePanelRoleSchema>;
export type EvidenceGate = z.infer<typeof EvidenceGateSchema>;
export type EvidenceCardNode = z.infer<typeof EvidenceCardNodeSchema>;
export type ErColumn = z.infer<typeof ErColumnSchema>;
export type ErEntityNode = z.infer<typeof ErEntityNodeSchema>;
export type SequenceParticipant = z.infer<typeof SequenceParticipantSchema>;
export type SequenceMessageKind = z.infer<typeof SequenceMessageKindSchema>;
export type SequenceMessage = z.infer<typeof SequenceMessageSchema>;
export type SequenceDiagramNode = z.infer<typeof SequenceDiagramNodeSchema>;
export type StateItemKind = z.infer<typeof StateItemKindSchema>;
export type StateItem = z.infer<typeof StateItemSchema>;
export type StateTransition = z.infer<typeof StateTransitionSchema>;
export type StateDiagramNode = z.infer<typeof StateDiagramNodeSchema>;
export type AnimationAspectRatio = z.infer<typeof AnimationAspectRatioSchema>;
export type AnimationShotStatus = z.infer<typeof AnimationShotStatusSchema>;
export type AnimationShotNode = z.infer<typeof AnimationShotNodeSchema>;
export type BoardNode = z.infer<typeof BoardNodeSchema>;
export type NodeKind = BoardNode["kind"];
export type PortId = z.infer<typeof PortIdSchema>;
export type EdgeRouting = z.infer<typeof EdgeRoutingSchema>;
export type ArrowHead = z.infer<typeof ArrowHeadSchema>;
export type EdgeStrokeStyle = z.infer<typeof EdgeStrokeStyleSchema>;
export type ConnectorEdge = z.infer<typeof ConnectorEdgeSchema>;
export type CardStatus = z.infer<typeof CardStatusSchema>;
export type StickyTone = z.infer<typeof StickyToneSchema>;
export type InfraIcon = z.infer<typeof InfraIconSchema>;
export type CommentThread = z.infer<typeof CommentThreadSchema>;
export type VotingSession = z.infer<typeof VotingSessionSchema>;
export type TimerState = z.infer<typeof TimerStateSchema>;
export type BoardDocument = z.infer<typeof BoardDocumentSchema>;

export type ValidationResult =
  | { ok: true; value: BoardDocument }
  | { ok: false; status: 400 | 422; error: string; details: string };

/**
 * Pure lossless migration from Slice 1 (schemaVersion: 1) to Slice 2C (schemaVersion: 2).
 * Preserves all node IDs, positions, sizes, parentId links, edges, and Thai/English text verbatim.
 */
export function migrateV1ToV2(rawV1: Record<string, unknown>): Record<string, unknown> {
  const cloned = structuredClone(rawV1);
  const existingMeta =
    typeof cloned.metadata === "object" && cloned.metadata !== null && !Array.isArray(cloned.metadata)
      ? (cloned.metadata as Record<string, unknown>)
      : {};
  return {
    ...cloned,
    schemaVersion: SCHEMA_VERSION,
    metadata: {
      ...existingMeta,
      migratedFromVersion: 1,
    },
  };
}

export function validateBoardDocument(input: unknown): ValidationResult {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return {
      ok: false,
      status: 400,
      error: "INVALID_DOCUMENT",
      details: "Board document must be a JSON object.",
    };
  }

  let candidate = input as Record<string, unknown>;
  const maybeVersion = candidate.schemaVersion;
  if (maybeVersion === 1) {
    candidate = migrateV1ToV2(candidate);
  } else if (maybeVersion !== SCHEMA_VERSION) {
    return {
      ok: false,
      status: 422,
      error: "UNSUPPORTED_SCHEMA_VERSION",
      details: `Expected schemaVersion 1 or ${SCHEMA_VERSION}, received ${String(maybeVersion)}.`,
    };
  }

  const parsed = BoardDocumentSchema.safeParse(candidate);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      status: 400,
      error: "INVALID_DOCUMENT",
      details: `${first?.path.join(".") || "document"}: ${first?.message || "Invalid payload"}`,
    };
  }

  const doc = parsed.data;
  const nodesById = new Map<string, BoardNode>();
  for (const node of doc.nodes) {
    if (nodesById.has(node.id)) {
      return {
        ok: false,
        status: 400,
        error: "DUPLICATE_NODE_ID",
        details: `Duplicate node id "${node.id}".`,
      };
    }
    nodesById.set(node.id, node);
  }

  // Enforce locked Q4: 1-level frame containment only.
  for (const node of doc.nodes) {
    if (node.parentId === undefined) continue;
    if (node.kind === "frame") {
      return {
        ok: false,
        status: 400,
        error: "NESTED_FRAME_DISALLOWED",
        details: `Frame "${node.id}" cannot set parentId (1-level containment only).`,
      };
    }
    if (node.parentId === node.id) {
      return {
        ok: false,
        status: 400,
        error: "INVALID_PARENT",
        details: `Node "${node.id}" cannot be its own parent.`,
      };
    }
    const parent = nodesById.get(node.parentId);
    if (!parent) {
      return {
        ok: false,
        status: 400,
        error: "DANGLING_PARENT_ID",
        details: `Node "${node.id}" references missing parentId "${node.parentId}".`,
      };
    }
    if (parent.kind !== "frame") {
      return {
        ok: false,
        status: 400,
        error: "INVALID_PARENT_KIND",
        details: `Node "${node.id}" parent "${node.parentId}" must have kind "frame", got "${parent.kind}".`,
      };
    }
  }

  const edgeIds = new Set<string>();
  for (const edge of doc.edges) {
    if (edgeIds.has(edge.id)) {
      return {
        ok: false,
        status: 400,
        error: "DUPLICATE_EDGE_ID",
        details: `Duplicate edge id "${edge.id}".`,
      };
    }
    edgeIds.add(edge.id);
    if (!nodesById.has(edge.source)) {
      return {
        ok: false,
        status: 400,
        error: "DANGLING_EDGE_SOURCE",
        details: `Edge "${edge.id}" references missing source node "${edge.source}".`,
      };
    }
    if (!nodesById.has(edge.target)) {
      return {
        ok: false,
        status: 400,
        error: "DANGLING_EDGE_TARGET",
        details: `Edge "${edge.id}" references missing target node "${edge.target}".`,
      };
    }
  }

  return { ok: true, value: doc };
}

export function createBlankBoard(id: string, title: string): BoardDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    id,
    title: title.trim(),
    viewport: { x: 0, y: 0, zoom: 1 },
    nodes: [],
    edges: [],
    metadata: { createdFrom: "blank" },
  };
}
