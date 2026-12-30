import {
  type BoardDocument,
  type BoardLens,
  type BoardNode,
  type FrameNode,
  type UmlNode,
} from "./schema.js";

export type UmlKind = UmlNode["kind"];
export type LintCategory = "layout" | "architecture" | "technical-depth";
export type LintSeverity = "warning" | "recommendation";

export const BOARD_LENS_IDS: readonly BoardLens[] = [
  "engineering",
  "executive",
  "finance",
  "marketing",
  "business",
] as const;

export interface RoleLensHints {
  edgeLabel: string;
  frameDescriptionTitle: string;
  frameDescriptionRec: string;
  frameInspectorHint: string;
  subtitleRec: string;
  bodyServiceRec: string;
  bodyDatabaseRec: string;
  bodyDecisionRec: string;
  bodyActorRec: string;
  umlInspectorLabel: string;
  adrNoteTitle: string;
  adrNoteRec: string;
  overcrowdedRec: string;
  orphanRec: string;
  insertSpecLabel: string;
  insertFrameDescLabel: string;
}

export interface RoleLensMeta {
  id: BoardLens;
  roleCode: string;
  label: string;
  shortBadge: string;
  accentColor: string;
  panelTitle: string;
  scoreLabel: string;
  specBadgeLabel: string;
  filterTabLabel: string;
  statTipsLabel: string;
  recommendedSummary: string;
  templates: Record<"frame" | UmlKind, string>;
  hints: RoleLensHints;
}

export const ROLE_LENS_META: Record<BoardLens, RoleLensMeta> = {
  engineering: {
    id: "engineering",
    roleCode: "CTO",
    label: "CTO · Engineering",
    shortBadge: "Tech",
    accentColor: "#2563EB",
    panelTitle: "Architecture & Tech Depth",
    scoreLabel: "Technical Depth Score",
    specBadgeLabel: "TECH SPEC",
    filterTabLabel: "Tech Depth",
    statTipsLabel: "tech-spec tip",
    recommendedSummary:
      "Frame scope, SLAs & provenance · Service endpoints, auth, retries & source path · DB tables, indexes, Tx & backups · Labeled edge protocols.",
    templates: {
      frame: [
        "Scope & Boundary: (what belongs here and what is explicitly excluded)",
        "Invariants / SLAs: (latency target, consistency rule, auth/lock boundary)",
        "Failure Modes & Recovery: (timeouts, degraded fallback, rollback procedure)",
        "Source Provenance: (repo@commit · key directories/routes)",
      ].join("\n"),
      "uml.service": [
        "Endpoints / Contract: (routes, RPC methods, request/response envelope)",
        "Auth & Validation: (token/session scheme, scopes, schema/rate limits)",
        "State & Dependencies: (DB, cache, queues, external APIs)",
        "Failure, Idempotency & Retries: (timeout, backoff, DLQ/idempotency key)",
        "Observability & Source: (logs/metrics/alerts, health check, file path)",
      ].join("\n"),
      "uml.database": [
        "Engine & Topology: (version, primary/replica, pooling, hosting tier)",
        "Key Tables / Indexes / Constraints: (unique keys, FKs, hot queries)",
        "Consistency & Tx Isolation: (ACID/locking strategy, migrations)",
        "Retention, Backup & Encryption: (TTL/archival, RPO/RTO, encryption at rest)",
      ].join("\n"),
      "uml.decision": [
        "Condition / Predicate: (exact rule, threshold, or feature flag evaluated)",
        "Pass Path: (downstream action, status code, emitted event)",
        "Reject / Fallback Path: (error envelope, retry, safe default)",
        "Audit & Override Flag: (env/config guard, who can approve override)",
      ].join("\n"),
      "uml.actor": [
        "Persona / Caller: (human role, CLI, MCP agent, webhook, or cron)",
        "Entrypoint & Auth Scopes: (URL/protocol, cookie/JWT/PAT scope)",
        "Concurrency / UX Constraints: (rate limits, IME/offline, timeout expectations)",
      ].join("\n"),
    },
    hints: {
      edgeLabel:
        "Specify transport, auth, payload, or async/retry behavior (e.g., `HTTPS JSON · JWT`, `SQLAlchemy · Tx`, `ARQ async · retry 3×`).",
      frameDescriptionTitle: "Frame lacks architecture description",
      frameDescriptionRec:
        "Add `frame.data.description` covering: Scope & Boundary, Invariants / SLAs, Failure Modes & Recovery, and Source Provenance (`repo@commit · paths`).",
      frameInspectorHint:
        "Recommended: scope, SLA/invariants, failure boundaries & source repo@commit provenance.",
      subtitleRec:
        "Add a scannable contract line such as `FastAPI · HS256`, `Cloud Run · gRPC`, or `Postgres 16 · WAL`.",
      bodyServiceRec:
        "Document API endpoints/contract, auth & scopes, dependencies, timeout/retry/idempotency rules, observability, and source path.",
      bodyDatabaseRec:
        "Document engine/version, key tables & indexes, transaction isolation, retention, backup/RPO, and encryption.",
      bodyDecisionRec:
        "Document exact predicate/threshold, pass path, reject/fallback envelope, and override/audit guard.",
      bodyActorRec:
        "Document persona/caller, entrypoint & auth scopes, and concurrency/UX constraints.",
      umlInspectorLabel: "Technical Specification",
      adrNoteTitle: "No ADR / failure-mode callout in frame",
      adrNoteRec:
        "Add an ADR `callout` or `doc.markdown` noting key trade-offs, operational gates, SPOF mitigations, and non-goals.",
      overcrowdedRec:
        "Split dense subsystems into focused C4/domain frames (e.g., Context → API Surface → Data & Async Workers) to keep reviews fast.",
      orphanRec:
        "Connect its request/data/event edges with protocol labels, or remove unused placeholder stubs.",
      insertSpecLabel: "Insert Tech Spec Template",
      insertFrameDescLabel: "Insert Description Template",
    },
  },
  executive: {
    id: "executive",
    roleCode: "CEO",
    label: "CEO · Strategy",
    shortBadge: "Exec",
    accentColor: "#7C3AED",
    panelTitle: "Executive Strategy Depth",
    scoreLabel: "Strategy Depth Score",
    specBadgeLabel: "EXEC SPEC",
    filterTabLabel: "Strategy",
    statTipsLabel: "strategy tip",
    recommendedSummary:
      "Objective & KPI · Alternatives compared · Dependencies & sequencing · Risks, owner & stop/kill criteria.",
    templates: {
      frame: [
        "Objective & Decision Needed: (single executive outcome & deadline)",
        "Success KPI & Baseline: (target metric, current baseline, horizon)",
        "Alternatives Compared: (Option A vs Option B vs Do Nothing)",
        "Stop / Kill Criteria & Owner: (what triggers pause/pivot; accountable DRI)",
      ].join("\n"),
      "uml.service": [
        "Strategic Initiative / Bet: (customer job & thesis)",
        "Target Outcome & KPI: (measurable delta & timeframe)",
        "Key Dependencies & Resources: (team, budget, partner, tech gate)",
        "Top Risks & Mitigation: (assumption to test first, owner)",
        "Evidence Status: (verified fact vs hypothesis vs open bet)",
      ].join("\n"),
      "uml.database": [
        "Strategic Asset / Moat: (data, IP, network effect, or distribution)",
        "Compounding Mechanism: (why this strengthens over 12–36 months)",
        "Vulnerability / Copycat Risk: (what erodes this moat)",
        "Governance & Owner: (who stewards quality & access)",
      ].join("\n"),
      "uml.decision": [
        "Go / Pause / Kill Threshold: (exact KPI or evidence gate)",
        "If Go (Scale): (next investment, owner, milestone)",
        "If Stop / Pivot: (reallocation plan, sunk-cost cap)",
        "Approver & Review Date: (executive sign-off cadence)",
      ].join("\n"),
      "uml.actor": [
        "Stakeholder / Decision Maker: (board, buyer, partner, or internal lead)",
        "Core Job / Incentive: (what they optimize for)",
        "Risk / Objection: (primary blocker or trust requirement)",
      ].join("\n"),
    },
    hints: {
      edgeLabel:
        "Label the strategic dependency, handoff, or value transfer (e.g., `unlocks`, `funds`, `depends on`, `KPI feed`).",
      frameDescriptionTitle: "Frame lacks strategic objective & kill criteria",
      frameDescriptionRec:
        "Add `frame.data.description` covering: Objective & Decision Needed, Success KPI, Alternatives Compared, and Stop/Kill Criteria + DRI.",
      frameInspectorHint:
        "Recommended: objective & KPI, alternatives compared, dependencies, and stop/kill criteria.",
      subtitleRec:
        "Add a crisp strategic role line (e.g., `Core bet · Q1–Q2`, `Moat · IP`, `Gate · Board review`).",
      bodyServiceRec:
        "Document the strategic thesis, target KPI, dependencies/resources, top risk, and whether evidence is verified or still a hypothesis.",
      bodyDatabaseRec:
        "Document the strategic asset/moat, compounding mechanism, copycat risk, and accountable owner.",
      bodyDecisionRec:
        "Document the exact Go/Pause/Kill KPI threshold, scale action, pivot fallback, and executive approver + review date.",
      bodyActorRec:
        "Document the stakeholder role, primary incentive, and main objection/risk.",
      umlInspectorLabel: "Strategy Brief (CEO)",
      adrNoteTitle: "No decision brief / alternatives callout in frame",
      adrNoteRec:
        "Add a `callout` comparing >= 2 alternatives, key assumptions, non-goals, and explicit stop/kill criteria.",
      overcrowdedRec:
        "Split dense strategy maps into Executive Narrative frames (`Thesis → Bets → Decision Gates`) so leadership reviews stay under 5 minutes.",
      orphanRec:
        "Link this initiative to its upstream objective or downstream KPI/gate, or remove unowned placeholder items.",
      insertSpecLabel: "Insert Strategy Template",
      insertFrameDescLabel: "Insert Strategy Brief",
    },
  },
  finance: {
    id: "finance",
    roleCode: "CFO",
    label: "CFO · Finance",
    shortBadge: "Fin",
    accentColor: "#059669",
    panelTitle: "Finance & Unit Economics Depth",
    scoreLabel: "Finance Depth Score",
    specBadgeLabel: "FIN SPEC",
    filterTabLabel: "Finance",
    statTipsLabel: "finance tip",
    recommendedSummary:
      "Revenue/COGS/Margin unit economics · Hypotheses vs verified actuals · Budget/burn cap · Payback & sign-off gate.",
    templates: {
      frame: [
        "Financial Scope & Period: (currency, period, cost center / P&L line)",
        "Unit Economics Target: (ARPU/price, COGS, gross margin %, LTV:CAC)",
        "Evidence Status: (verified actual vs quote vs unvalidated hypothesis)",
        "Budget / Burn Cap & Approver: (hard spending ceiling, payback target, CFO gate)",
      ].join("\n"),
      "uml.service": [
        "Revenue / Cost Driver: (pricing tier, fixed vs variable cost)",
        "Unit Economics Formula: (Price − COGS = Contribution Margin)",
        "Monthly / Annual Assumption: (volume, churn, currency, tax/VAT)",
        "Actuals vs Forecast: (source invoice/ledger vs estimate)",
        "Risk, Variance & Cap: (downside sensitivity, hard stop limit)",
      ].join("\n"),
      "uml.database": [
        "Ledger / Financial Record: (bank, invoice, payroll, or revenue table)",
        "Reconciliation Cadence: (daily/monthly close, exact currency rules)",
        "Audit & Controls: (segregation of duties, approval limit, retention)",
        "Data Source / Provenance: (accounting export, Stripe ledger, receipt path)",
      ].join("\n"),
      "uml.decision": [
        "Budget / Margin Gate: (exact payback months, margin %, or spend cap)",
        "Approve Path: (funding tranche unlocked, PO/headcount owner)",
        "Hold / Reject Path: (cost freeze, renegotiate, or scope cut)",
        "Approver & Evidence Required: (quotes, signed LOI, or reconciled actuals)",
      ].join("\n"),
      "uml.actor": [
        "Payer / Cost Center / Vendor: (who pays, who approves, billing terms)",
        "Payment / Contract Terms: (Net 30, prepaid, subscription, rev-share)",
        "Credit /FX / Exposure Limit: (concentration risk, refund policy)",
      ].join("\n"),
    },
    hints: {
      edgeLabel:
        "Label the cash, billing, or cost flow (e.g., `MRR · Net 0`, `COGS / tx`, `Stripe fee`, `budget cap`).",
      frameDescriptionTitle: "Frame lacks financial scope & burn cap",
      frameDescriptionRec:
        "Add `frame.data.description` covering: Currency/Period, Unit Economics Target, Actuals vs Hypotheses, and Budget Cap + Approver.",
      frameInspectorHint:
        "Recommended: currency/period, unit economics, actuals vs hypotheses, and spend/burn cap.",
      subtitleRec:
        "Add a scannable unit line (e.g., `$29/mo · 80% GM`, `Variable COGS`, `Budget ≤ $5k/mo`).",
      bodyServiceRec:
        "Document the revenue/cost formula, fixed vs variable drivers, actuals vs forecast label, currency/tax notes, and downside cap.",
      bodyDatabaseRec:
        "Document ledger source, reconciliation cadence, audit/approval controls, and exact provenance.",
      bodyDecisionRec:
        "Document exact margin/payback/spend-cap threshold, approved tranche, hold fallback, and required evidence.",
      bodyActorRec:
        "Document payer/vendor terms, billing cadence, and credit/FX/refund exposure.",
      umlInspectorLabel: "Finance Spec (CFO)",
      adrNoteTitle: "No assumptions / sensitivity callout in frame",
      adrNoteRec:
        "Add a `callout` separating verified actuals from estimates, stating downside sensitivity and hard spend limits.",
      overcrowdedRec:
        "Split complex P&L maps into focused frames (`Revenue Engine → Cost Structure → Cash & Controls`).",
      orphanRec:
        "Connect this cost/revenue item into a cashflow, ledger, or spend-gate node, or remove unused stubs.",
      insertSpecLabel: "Insert Finance Template",
      insertFrameDescLabel: "Insert Finance Summary",
    },
  },
  marketing: {
    id: "marketing",
    roleCode: "CMO",
    label: "CMO · Marketing",
    shortBadge: "GTM",
    accentColor: "#DB2777",
    panelTitle: "Marketing & GTM Depth",
    scoreLabel: "GTM Depth Score",
    specBadgeLabel: "GTM SPEC",
    filterTabLabel: "GTM",
    statTipsLabel: "GTM tip",
    recommendedSummary:
      "ICP & job-to-be-done · Positioning vs alternative · Channel CAC & budget cap · Funnel metric & experiment stop rule.",
    templates: {
      frame: [
        "ICP & Job-to-be-Done: (exact segment, buyer trigger, pain solved)",
        "Positioning vs Alternative: (why switch from status quo / competitor)",
        "Channel, Budget Cap & CAC Target: (primary channel, spend ceiling, payback)",
        "Experiment Stop Rule & Owner: (test window, kill metric, DRI)",
      ].join("\n"),
      "uml.service": [
        "Campaign / Channel / Funnel Stage: (hook, offer, landing asset)",
        "Target Audience & Trigger: (who sees it & what prompt drives click)",
        "Primary Conversion Metric: (CTR, CVR, qualified leads, activation)",
        "Budget Cap & Target CAC: (test spend, max CPL/CAC, attribution)",
        "Stop Rule & Next Variant: (sample size, win/loss criterion)",
      ].join("\n"),
      "uml.database": [
        "Audience / CRM / Analytics Store: (leads, cohorts, event tracking)",
        "Attribution & UTMs: (source tagging, consent/PDPA rules)",
        "Key Segments & Retention: (active cohorts, churn triggers)",
        "Data Quality & Owner: (dedupe rule, sync cadence, privacy lead)",
      ].join("\n"),
      "uml.decision": [
        "Conversion / CAC Gate: (exact CVR, CPL, or activation threshold)",
        "Scale Path: (increase spend / roll out sequence)",
        "Iterate / Kill Path: (rewrite hook, pause channel, test offer)",
        "Test Window & Owner: (duration, minimum sample, reviewer)",
      ].join("\n"),
      "uml.actor": [
        "ICP Persona / Buyer: (role, industry, urgency, budget authority)",
        "Discovery Channel & Proof Needed: (case study, demo, social proof)",
        "Top Objection: (price, switching cost, trust barrier)",
      ].join("\n"),
    },
    hints: {
      edgeLabel:
        "Label the funnel transition or conversion step (e.g., `CTR → LP`, `signup`, `SQL handoff`, `referral loop`).",
      frameDescriptionTitle: "Frame lacks ICP, positioning & stop rule",
      frameDescriptionRec:
        "Add `frame.data.description` covering: ICP & JTBD, Positioning vs Alternative, Channel Budget/CAC Target, and Experiment Stop Rule.",
      frameInspectorHint:
        "Recommended: ICP & JTBD, positioning vs alternative, CAC/budget cap & stop rule.",
      subtitleRec:
        "Add a crisp funnel/channel line (e.g., `SEO · $0 paid`, `Meta test · ≤ $500`, `CVR target 4%`).",
      bodyServiceRec:
        "Document channel/hook, ICP trigger, primary conversion metric, CAC/budget cap, and experiment stop rule.",
      bodyDatabaseRec:
        "Document CRM/analytics store, UTM/attribution rules, PDPA/consent, and cohort segmentation.",
      bodyDecisionRec:
        "Document exact CVR/CAC gate, scale action, kill/iterate path, and test window/sample size.",
      bodyActorRec:
        "Document ICP persona, discovery channel, proof needed, and top buyer objection.",
      umlInspectorLabel: "GTM Brief (CMO)",
      adrNoteTitle: "No positioning / experiment callout in frame",
      adrNoteRec:
        "Add a `callout` stating tested hypotheses, messaging trade-offs, brand guardrails, and kill metrics.",
      overcrowdedRec:
        "Split GTM maps into crisp stages (`ICP & Positioning → Acquisition Funnel → Activation & Retention`).",
      orphanRec:
        "Connect this channel or asset into the funnel flow with conversion labels, or remove unused drafts.",
      insertSpecLabel: "Insert GTM Template",
      insertFrameDescLabel: "Insert GTM Brief",
    },
  },
  business: {
    id: "business",
    roleCode: "COO",
    label: "COO · Business Ops",
    shortBadge: "Ops",
    accentColor: "#D97706",
    panelTitle: "Business Ops & SLA Depth",
    scoreLabel: "Operations Depth Score",
    specBadgeLabel: "OPS SPEC",
    filterTabLabel: "Ops",
    statTipsLabel: "ops tip",
    recommendedSummary:
      "Customer journey & SLA · Bottleneck & capacity limit · Pricing/contract boundary · Owner & fallback procedure.",
    templates: {
      frame: [
        "Process Scope & Customer Outcome: (start trigger → delivered value)",
        "SLA & Capacity Limits: (response/fulfillment SLA, throughput ceiling)",
        "Pricing / Contract Boundary: (what tier includes vs paid add-on/exclusion)",
        "Owner, Bottleneck & Fallback: (accountable role, manual backup plan)",
      ].join("\n"),
      "uml.service": [
        "Process Step / Tier / Offering: (trigger, input, output deliverable)",
        "SLA & Quality Bar: (turnaround time, acceptance criteria)",
        "Capacity & Bottleneck: (max volume/day, staffing/tooling dependency)",
        "Pricing / Policy Boundary: (included scope, escalation rule)",
        "Owner & Manual Fallback: (DRI role, SOP when delayed/unavailable)",
      ].join("\n"),
      "uml.database": [
        "Operational System of Record: (CRM, ERP, order/ticket ledger)",
        "Key Statuses & Handover Fields: (owner, SLA due date, escalation tag)",
        "Audit & Compliance: (retention period, access role, backup SOP)",
        "Sync Cadence & Source: (manual vs automated update source)",
      ].join("\n"),
      "uml.decision": [
        "SLA / Policy Gate: (eligibility, tier entitlement, approval threshold)",
        "Standard Path: (automated/normal fulfillment & owner)",
        "Escalation / Exception Path: (manual review, refund, credit, fallback)",
        "Approver & Audit Trail: (who approves exceptions & log location)",
      ].join("\n"),
      "uml.actor": [
        "Customer / Ops Role / Partner: (internal or external participant)",
        "Channel & Working Hours: (LINE, email, portal, SLA clock rules)",
        "Expectation / Constraint: (language, handoff artifacts, compliance)",
      ].join("\n"),
    },
    hints: {
      edgeLabel:
        "Label the operational handover, SLA, or value flow (e.g., `order · <2h`, `upgrade`, `escalate`, `invoice`).",
      frameDescriptionTitle: "Frame lacks ops scope, SLA & fallback plan",
      frameDescriptionRec:
        "Add `frame.data.description` covering: Process Scope, SLA & Capacity Limits, Pricing/Contract Boundary, and Owner + Fallback SOP.",
      frameInspectorHint:
        "Recommended: process scope, SLA/capacity, pricing/policy boundary & fallback owner.",
      subtitleRec:
        "Add a crisp ops line (e.g., `SLA < 24h`, `Self-serve · MIT`, `Max 50 orders/day`).",
      bodyServiceRec:
        "Document process trigger/output, SLA target, capacity bottleneck, pricing/policy boundary, and owner + manual fallback.",
      bodyDatabaseRec:
        "Document operational system of record, handover status fields, compliance/retention, and update cadence.",
      bodyDecisionRec:
        "Document exact eligibility/SLA gate, standard fulfillment path, exception escalation, and approver.",
      bodyActorRec:
        "Document customer/ops role, contact channel & working hours, and handover constraints.",
      umlInspectorLabel: "Ops Spec (COO)",
      adrNoteTitle: "No bottleneck / policy-gate callout in frame",
      adrNoteRec:
        "Add a `callout` capturing operational bottlenecks, evidence status, contract boundaries, and fallback SOPs.",
      overcrowdedRec:
        "Split wide ops blueprints into clear journeys (`Acquisition & Tiers → Delivery & Support → Billing & Controls`).",
      orphanRec:
        "Connect this offering or ops step to its upstream trigger and downstream handover, or remove unused stubs.",
      insertSpecLabel: "Insert Ops Template",
      insertFrameDescLabel: "Insert Ops Summary",
    },
  },
};

/**
 * Engineering spec templates exported under the legacy name for full compatibility.
 */
export const TECHNICAL_SPEC_TEMPLATES: Record<"frame" | UmlKind, string> =
  ROLE_LENS_META.engineering.templates;

export function resolveBoardLens(doc: BoardDocument): BoardLens {
  return doc.metadata?.lens ?? "engineering";
}

export function getRoleLensMeta(lens: BoardLens = "engineering"): RoleLensMeta {
  return ROLE_LENS_META[lens] ?? ROLE_LENS_META.engineering;
}

export function getSpecTemplatesForLens(
  lens: BoardLens = "engineering",
): Record<"frame" | UmlKind, string> {
  return getRoleLensMeta(lens).templates;
}

export type LintQuickFix =
  | { kind: "tidy-frame"; frameId: string; mode: "flow-lr" | "grid"; label: string }
  | { kind: "expand-frame"; frameId: string; label: string }
  | { kind: "insert-frame-description-template"; frameId: string; label: string }
  | {
      kind: "insert-uml-spec-template";
      nodeId: string;
      nodeKind: UmlKind;
      label: string;
    }
  | { kind: "clear-broken-drilldown"; nodeId: string; label: string };

export interface BoardLintIssue {
  id: string;
  code:
    | "NODE_OVERLAP"
    | "CLIPPED_IN_FRAME"
    | "OVERCROWDED_FRAME"
    | "ACTOR_DIRECT_TO_DB"
    | "ORPHAN_UML_NODE"
    | "BROKEN_DRILLDOWN_TARGET"
    | "UNLABELED_EDGE"
    | "MISSING_FRAME_DESCRIPTION"
    | "THIN_TECHNICAL_DETAIL"
    | "MISSING_SUBTITLE_CONTRACT"
    | "MISSING_ADR_OR_FAILURE_NOTE"
    | "CACHE_MISSING_GUARD"
    | "DB_MISSING_POOL_OR_BACKUP"
    | "AI_AGENT_MISSING_GUARDRAIL"
    | "ADR_ACCEPTED_WITHOUT_ALTERNATIVES"
    | "EVIDENCE_MISSING_DENOMINATOR"
    | "EVIDENCE_MISSING_PROVENANCE"
    | "ER_MISSING_PRIMARY_KEY";
  category: LintCategory;
  severity: LintSeverity;
  title: string;
  message: string;
  recommendation: string;
  frameId?: string;
  nodeIds?: string[];
  edgeIds?: string[];
  quickFix?: LintQuickFix;
}

export interface BoardLintSummary {
  lens: BoardLens;
  warnings: number;
  recommendations: number;
  total: number;
  depthScore: number;
  breakdown: {
    layout: number;
    architecture: number;
    technicalDepth: number;
  };
}

export interface BoardLintReport {
  summary: BoardLintSummary;
  issues: BoardLintIssue[];
}

function shortNodeName(node: BoardNode): string {
  if (node.kind === "adr.card") return `${node.data.adrNumber}: ${node.data.title}`;
  if (node.kind === "animation.shot") return `${node.data.shotCode}: ${node.data.title}`;
  const d = node.data as { title?: string; label?: string; text?: string; emoji?: string };
  return d.title || d.label || d.text?.slice(0, 28) || d.emoji || node.id;
}

function isSolidDiagramNode(n: BoardNode): boolean {
  return n.kind !== "frame" && n.kind !== "section";
}

function overlapDepth(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): { ox: number; oy: number } {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return { ox, oy };
}

function ratioScore(passed: number, total: number): number {
  if (total <= 0) return 1;
  return Math.max(0, Math.min(1, passed / total));
}

/**
 * Deterministic, zero-LLM multi-role linter (CTO / CEO / CFO / CMO / COO).
 * Flags layout hygiene bugs, structural smells, and thin specs using the active
 * Role Lens (`metadata.lens`, defaulting to `"engineering"`).
 */
export function lintBoard(
  doc: BoardDocument,
  lensOverride?: BoardLens,
): BoardLintReport {
  const lens = lensOverride ?? resolveBoardLens(doc);
  const meta = getRoleLensMeta(lens);
  const issues: BoardLintIssue[] = [];
  const frames = doc.nodes.filter((n): n is FrameNode => n.kind === "frame");
  const frameById = new Map(frames.map((f) => [f.id, f]));
  const nodeById = new Map(doc.nodes.map((n) => [n.id, n]));

  const childrenByScope = new Map<string, BoardNode[]>();
  const solidByFrame = new Map<string, BoardNode[]>();
  for (const n of doc.nodes) {
    if (!isSolidDiagramNode(n)) continue;
    const scopeKey = n.parentId ?? "__root__";
    const list = childrenByScope.get(scopeKey) ?? [];
    list.push(n);
    childrenByScope.set(scopeKey, list);
    if (n.parentId) {
      const fList = solidByFrame.get(n.parentId) ?? [];
      fList.push(n);
      solidByFrame.set(n.parentId, fList);
    }
  }

  // 1. Layout: Node Overlaps (>= 6px on both axes among solid siblings)
  const overlapSeen = new Set<string>();
  for (const [scopeKey, siblings] of childrenByScope.entries()) {
    const parentFrame = scopeKey !== "__root__" ? frameById.get(scopeKey) : undefined;
    for (let i = 0; i < siblings.length; i += 1) {
      for (let j = i + 1; j < siblings.length; j += 1) {
        const a = siblings[i];
        const b = siblings[j];
        const { ox, oy } = overlapDepth(
          { x: a.position.x, y: a.position.y, w: a.size.width, h: a.size.height },
          { x: b.position.x, y: b.position.y, w: b.size.width, h: b.size.height },
        );
        if (ox >= 6 && oy >= 6) {
          const key = `${a.id}:${b.id}`;
          if (overlapSeen.has(key)) continue;
          overlapSeen.add(key);
          issues.push({
            id: `overlap-${a.id}-${b.id}`,
            code: "NODE_OVERLAP",
            category: "layout",
            severity: "warning",
            title: "Overlapping nodes",
            message: `"${shortNodeName(a)}" overlaps "${shortNodeName(b)}" by ${Math.round(ox)}×${Math.round(oy)}px.`,
            recommendation:
              "Separate sibling nodes by >= 24px or run Tidy Flow (L→R) so arrows and labels have clear corridors.",
            frameId: parentFrame?.id,
            nodeIds: [a.id, b.id],
            quickFix:
              parentFrame && !parentFrame.locked
                ? {
                    kind: "tidy-frame",
                    frameId: parentFrame.id,
                    mode: "flow-lr",
                    label: "Tidy Frame (L→R)",
                  }
                : undefined,
          });
        }
      }
    }
  }

  // 2. Layout: Clipped children inside frames (clipContent !== false)
  for (const frame of frames) {
    if (frame.data.clipContent === false) continue;
    const kids = solidByFrame.get(frame.id) ?? [];
    for (const k of kids) {
      const clipped =
        k.position.x < 0 ||
        k.position.y < 40 ||
        k.position.x + k.size.width > frame.size.width ||
        k.position.y + k.size.height > frame.size.height;
      if (!clipped) continue;
      issues.push({
        id: `clip-${frame.id}-${k.id}`,
        code: "CLIPPED_IN_FRAME",
        category: "layout",
        severity: "warning",
        title: "Node clipped by frame boundary",
        message: `"${shortNodeName(k)}" extends outside "${frame.data.title}" (${frame.size.width}×${frame.size.height}px).`,
        recommendation:
          "Expand the frame to keep >= 32px inner padding around every child node, or disable frame clipping if intentional.",
        frameId: frame.id,
        nodeIds: [k.id],
        quickFix: !frame.locked
          ? {
              kind: "expand-frame",
              frameId: frame.id,
              label: "Expand Frame to Fit",
            }
          : undefined,
      });
    }
  }

  // 3. Layout: Overcrowded frame (> 16 solid nodes)
  for (const frame of frames) {
    const kids = solidByFrame.get(frame.id) ?? [];
    if (kids.length > 16) {
      issues.push({
        id: `crowd-${frame.id}`,
        code: "OVERCROWDED_FRAME",
        category: "layout",
        severity: "recommendation",
        title: "Frame density is high",
        message: `"${frame.data.title}" contains ${kids.length} solid nodes (recommended <= 16).`,
        recommendation: meta.hints.overcrowdedRec,
        frameId: frame.id,
        nodeIds: [frame.id],
      });
    }
  }

  // 4 & 5. Architecture: Direct Actor→DB edge (engineering lens only) & Orphan UML nodes
  const connectedNodeIds = new Set<string>();
  for (const edge of doc.edges) {
    connectedNodeIds.add(edge.source);
    connectedNodeIds.add(edge.target);
    const src = nodeById.get(edge.source);
    const dst = nodeById.get(edge.target);
    if (
      lens === "engineering" &&
      src &&
      dst &&
      ((src.kind === "uml.actor" && dst.kind === "uml.database") ||
        (src.kind === "uml.database" && dst.kind === "uml.actor"))
    ) {
      issues.push({
        id: `actor-db-${edge.id}`,
        code: "ACTOR_DIRECT_TO_DB",
        category: "architecture",
        severity: "warning",
        title: "Actor connects directly to Database",
        message: `"${shortNodeName(src)}" connects directly to "${shortNodeName(dst)}" with no API/service boundary.`,
        recommendation:
          "Route actors through an authenticated API gateway or service enforcing validation, RBAC, and audit logging — or document the trusted exception in the node spec.",
        frameId: src.parentId ?? dst.parentId,
        nodeIds: [src.id, dst.id],
        edgeIds: [edge.id],
      });
    }
  }

  for (const n of doc.nodes) {
    if (
      (n.kind === "uml.service" || n.kind === "uml.database" || n.kind === "uml.decision") &&
      !connectedNodeIds.has(n.id)
    ) {
      issues.push({
        id: `orphan-${n.id}`,
        code: "ORPHAN_UML_NODE",
        category: "architecture",
        severity: "recommendation",
        title: "Disconnected UML component",
        message: `"${shortNodeName(n)}" (${n.kind}) has no incoming or outgoing connectors.`,
        recommendation: meta.hints.orphanRec,
        frameId: n.parentId,
        nodeIds: [n.id],
      });
    }
  }

  // 5b. Architecture: Broken or self-referencing C4 drill-down target links
  for (const n of doc.nodes) {
    if (!n.kind.startsWith("uml.") && n.kind !== "card" && n.kind !== "adr.card") continue;
    const targetFrameId = (n.data as { targetFrameId?: string }).targetFrameId;
    if (!targetFrameId) continue;
    const targetFrame = frameById.get(targetFrameId);
    const isSelfParent = targetFrameId === n.parentId;
    if (targetFrame && !isSelfParent) continue;
    const parentFrame = n.parentId ? frameById.get(n.parentId) : undefined;
    const isLocked = Boolean(n.locked || parentFrame?.locked);
    issues.push({
      id: `broken-drilldown-${n.id}`,
      code: "BROKEN_DRILLDOWN_TARGET",
      category: "architecture",
      severity: "warning",
      title: isSelfParent
        ? "Drill-down link points to own frame"
        : "Broken C4 drill-down link",
      message: isSelfParent
        ? `"${shortNodeName(n)}" links back to its own parent frame ("${targetFrameId}").`
        : `"${shortNodeName(n)}" links to missing or non-frame target "${targetFrameId}".`,
      recommendation: isSelfParent
        ? "Point `targetFrameId` to a separate detail frame (C4 L2/L3) or clear the link."
        : "Re-link to an existing detail frame or clear the broken `targetFrameId`.",
      frameId: n.parentId,
      nodeIds: [n.id],
      quickFix: !isLocked
        ? {
            kind: "clear-broken-drilldown",
            nodeId: n.id,
            label: "Clear broken drill-down link",
          }
        : undefined,
    });
  }

  // 6. Role Depth: Unlabeled edges
  let labeledEdges = 0;
  for (const edge of doc.edges) {
    const label = edge.label?.trim() ?? "";
    if (label.length > 0) {
      labeledEdges += 1;
    } else {
      const src = nodeById.get(edge.source);
      const dst = nodeById.get(edge.target);
      issues.push({
        id: `unlabeled-edge-${edge.id}`,
        code: "UNLABELED_EDGE",
        category: "technical-depth",
        severity: "warning",
        title:
          lens === "engineering"
            ? "Connector lacks protocol / contract label"
            : "Connector lacks flow / handoff label",
        message: `Edge ${src ? `"${shortNodeName(src)}"` : edge.source} → ${dst ? `"${shortNodeName(dst)}"` : edge.target} has no label.`,
        recommendation: meta.hints.edgeLabel,
        frameId: src?.parentId ?? dst?.parentId,
        edgeIds: [edge.id],
        nodeIds: [edge.source, edge.target],
      });
    }
  }

  // 7. Role Depth: Frame description missing (< 12 chars) on frames with >= 2 children
  const substantiveFrames = frames.filter((f) => (solidByFrame.get(f.id)?.length ?? 0) >= 2);
  let describedFrames = 0;
  for (const frame of substantiveFrames) {
    const desc = frame.data.description?.trim() ?? "";
    if (desc.length >= 12) {
      describedFrames += 1;
    } else {
      issues.push({
        id: `frame-desc-${frame.id}`,
        code: "MISSING_FRAME_DESCRIPTION",
        category: "technical-depth",
        severity: "recommendation",
        title: meta.hints.frameDescriptionTitle,
        message: `"${frame.data.title}" has no ${meta.roleCode} context description.`,
        recommendation: meta.hints.frameDescriptionRec,
        frameId: frame.id,
        nodeIds: [frame.id],
        quickFix: !frame.locked
          ? {
              kind: "insert-frame-description-template",
              frameId: frame.id,
              label: meta.hints.insertFrameDescLabel,
            }
          : undefined,
      });
    }
  }

  // 8 & 9. Role Depth: UML subtitle contract & deep `body` spec
  const umlSpecNodes = doc.nodes.filter(
    (n): n is UmlNode =>
      n.kind === "uml.service" || n.kind === "uml.database" || n.kind === "uml.decision",
  );
  const umlSubtitleNodes = doc.nodes.filter(
    (n): n is UmlNode => n.kind === "uml.service" || n.kind === "uml.database",
  );
  let deepSpecCount = 0;
  let subtitleCount = 0;

  for (const n of umlSubtitleNodes) {
    const sub = n.data.subtitle?.trim() ?? "";
    if (sub.length > 0) {
      subtitleCount += 1;
    } else {
      issues.push({
        id: `uml-sub-${n.id}`,
        code: "MISSING_SUBTITLE_CONTRACT",
        category: "technical-depth",
        severity: "recommendation",
        title:
          lens === "engineering"
            ? "Missing runtime / protocol subtitle"
            : `Missing ${meta.roleCode} summary subtitle`,
        message: `"${shortNodeName(n)}" (${n.kind}) lacks a short summary subtitle.`,
        recommendation: meta.hints.subtitleRec,
        frameId: n.parentId,
        nodeIds: [n.id],
      });
    }
  }

  for (const n of umlSpecNodes) {
    const body = n.data.body?.trim() ?? "";
    const parentFrame = n.parentId ? frameById.get(n.parentId) : undefined;
    const isLocked = Boolean(n.locked || parentFrame?.locked);
    if (body.length >= 24) {
      deepSpecCount += 1;
      if (lens === "engineering") {
        const metaText = `${n.data.title} ${n.data.subtitle ?? ""} ${n.data.serviceKey ?? ""}`;
        const isCache = /\b(redis|memcached|cache)\b/i.test(metaText);
        if (
          isCache &&
          !/\b(ttl|expir|lru|lfu|evict|invalidat|stampede|jitter|singleflight|maxmemory|rate.?limit|arq|queue)\b/i.test(body)
        ) {
          issues.push({
            id: `cache-guard-${n.id}`,
            code: "CACHE_MISSING_GUARD",
            category: "technical-depth",
            severity: "recommendation",
            title: "Cache lacks TTL / eviction / stampede note",
            message: `"${shortNodeName(n)}" looks like a cache component without TTL, eviction, or invalidation rules in \`data.body\`.`,
            recommendation:
              "Document TTL + jitter, LRU/LFU maxmemory policy, stampede guard (singleflight/mutex), and delete-on-write invalidation ownership.",
            frameId: n.parentId,
            nodeIds: [n.id],
          });
        }
        const isObjectStore =
          /\b(cloud.?storage|object.?store|bucket|gcs|s3|r2|blob|signed.?url)\b/i.test(metaText);
        const looksLikeDbEngine =
          /\b(sql|postgres|mysql|mongo|db|database|dynamo|spanner|cosmos|store|ledger|warehouse|clickhouse|duckdb|sqlite|aurora|rds)\b/i.test(metaText);
        if (
          n.kind === "uml.database" &&
          !isCache &&
          !isObjectStore &&
          looksLikeDbEngine &&
          !/\b(backup|pitr|wal|snapshot|replica|pool|pgbouncer|index|migration|acid|tx|transaction|sqlite|postgres|mysql|encrypt|schema|table|retention|lifecycle|lease)\b/i.test(body)
        ) {
          issues.push({
            id: `db-guard-${n.id}`,
            code: "DB_MISSING_POOL_OR_BACKUP",
            category: "technical-depth",
            severity: "recommendation",
            title: "Database lacks pooling / index / backup note",
            message: `"${shortNodeName(n)}" has no pooling, indexing, migration, or backup/PITR note in \`data.body\`.`,
            recommendation:
              "Specify connection pooling (e.g., PgBouncer), key indexes, Expand & Contract migrations, and tested backup/PITR recovery.",
            frameId: n.parentId,
            nodeIds: [n.id],
          });
        }
        if (
          n.kind === "uml.service" &&
          /\b(ai agent|llm agent|autonomous agent)\b/i.test(`${n.data.title} ${n.data.subtitle ?? ""}`) &&
          !/\b(guardrail|approval|gate|budget|policy|sandbox|eval|human|scope|readonly|least-privilege|propose|token)\b/i.test(body)
        ) {
          issues.push({
            id: `ai-guard-${n.id}`,
            code: "AI_AGENT_MISSING_GUARDRAIL",
            category: "technical-depth",
            severity: "recommendation",
            title: "AI Agent lacks guardrail / approval boundary",
            message: `"${shortNodeName(n)}" is labeled as an AI Agent without guardrail, step-cap, or approval gate details in \`data.body\`.`,
            recommendation:
              "Name the step/cost cap, sandbox scope, human approval gate for mutations, and golden eval regression check.",
            frameId: n.parentId,
            nodeIds: [n.id],
          });
        }
      }
    } else {
      issues.push({
        id: `uml-spec-${n.id}`,
        code: "THIN_TECHNICAL_DETAIL",
        category: "technical-depth",
        severity: "recommendation",
        title:
          lens === "engineering"
            ? "Thin technical specification"
            : `Thin ${meta.roleCode} specification`,
        message: `"${shortNodeName(n)}" (${n.kind}) has no deep ${meta.roleCode} specification in \`data.body\`.`,
        recommendation:
          n.kind === "uml.database"
            ? meta.hints.bodyDatabaseRec
            : n.kind === "uml.decision"
              ? meta.hints.bodyDecisionRec
              : meta.hints.bodyServiceRec,
        frameId: n.parentId,
        nodeIds: [n.id],
        quickFix: !isLocked
          ? {
              kind: "insert-uml-spec-template",
              nodeId: n.id,
              nodeKind: n.kind,
              label: meta.hints.insertSpecLabel,
            }
          : undefined,
      });
    }
  }

  // 10. Role Depth: Frame with >= 4 UML services/databases lacks narrative callout / code / markdown / ADR / evidence note
  for (const frame of frames) {
    const kids = solidByFrame.get(frame.id) ?? [];
    const svcDbCount = kids.filter(
      (k) => k.kind === "uml.service" || k.kind === "uml.database",
    ).length;
    const hasNarrative = kids.some(
      (k) =>
        k.kind === "callout" ||
        k.kind === "code" ||
        k.kind === "doc.markdown" ||
        k.kind === "adr.card" ||
        k.kind === "evidence.card",
    );
    if (svcDbCount >= 4 && !hasNarrative) {
      issues.push({
        id: `adr-note-${frame.id}`,
        code: "MISSING_ADR_OR_FAILURE_NOTE",
        category: "technical-depth",
        severity: "recommendation",
        title: meta.hints.adrNoteTitle,
        message: `"${frame.data.title}" has ${svcDbCount} components without a callout, code contract, ADR card, evidence gate, or spec doc.`,
        recommendation: meta.hints.adrNoteRec,
        frameId: frame.id,
        nodeIds: [frame.id],
      });
    }
  }

  // 11. Astrolab Formal Node Tips (non-blocking; only fire on new v0.8 box kinds)
  for (const n of doc.nodes) {
    if (n.kind === "adr.card") {
      if (n.data.status === "accepted" && n.data.alternatives.length === 0) {
        issues.push({
          id: `adr-alts-${n.id}`,
          code: "ADR_ACCEPTED_WITHOUT_ALTERNATIVES",
          category: "technical-depth",
          severity: "recommendation",
          title: "Accepted ADR lists no alternatives",
          message: `"${shortNodeName(n)}" is marked Accepted without recording alternatives considered.`,
          recommendation:
            "Document at least one rejected option and the reason it was ruled out before locking the decision.",
          frameId: n.parentId,
          nodeIds: [n.id],
        });
      }
    } else if (n.kind === "evidence.card") {
      const hasNum = Boolean(n.data.numerator?.trim());
      const hasDen = Boolean(n.data.denominator?.trim());
      if (hasNum && !hasDen) {
        issues.push({
          id: `ev-denom-${n.id}`,
          code: "EVIDENCE_MISSING_DENOMINATOR",
          category: "technical-depth",
          severity: "recommendation",
          title: "Metric lacks denominator",
          message: `"${shortNodeName(n)}" reports numerator "${n.data.numerator}" without a denominator.`,
          recommendation:
            "Specify the eligible population, period, and counting unit (e.g., `7 / 10 returned items`) so readers can verify rates.",
          frameId: n.parentId,
          nodeIds: [n.id],
        });
      }
      if (
        n.data.claimKind === "observed_fact" &&
        !n.data.source?.trim() &&
        !n.data.observedAt?.trim()
      ) {
        issues.push({
          id: `ev-prov-${n.id}`,
          code: "EVIDENCE_MISSING_PROVENANCE",
          category: "technical-depth",
          severity: "recommendation",
          title: "Observed fact lacks source or date",
          message: `"${shortNodeName(n)}" is tagged Observed Fact without a source or observation date.`,
          recommendation:
            "Record the primary source record and observation date, or switch Claim Kind to Hypothesis / Synthetic Example.",
          frameId: n.parentId,
          nodeIds: [n.id],
        });
      }
    } else if (n.kind === "er.entity") {
      if (!n.data.columns.some((c) => c.pk)) {
        issues.push({
          id: `er-pk-${n.id}`,
          code: "ER_MISSING_PRIMARY_KEY",
          category: "technical-depth",
          severity: "recommendation",
          title: "ER entity lacks primary key",
          message: `"${shortNodeName(n)}" has no column marked PK.`,
          recommendation:
            "Mark a primary key column (e.g., `id uuid PK`) so row identity and foreign-key joins remain unambiguous.",
          frameId: n.parentId,
          nodeIds: [n.id],
        });
      }
    }
  }

  const isEmpty = frames.length === 0 && doc.nodes.length === 0 && doc.edges.length === 0;
  const depthScore = isEmpty
    ? 100
    : Math.round(
        (ratioScore(labeledEdges, doc.edges.length) * 0.25 +
          ratioScore(describedFrames, substantiveFrames.length) * 0.25 +
          ratioScore(subtitleCount, umlSubtitleNodes.length) * 0.2 +
          ratioScore(deepSpecCount, umlSpecNodes.length) * 0.3) *
          100,
      );

  let warnings = 0;
  let recommendations = 0;
  const breakdown = { layout: 0, architecture: 0, technicalDepth: 0 };
  for (const iss of issues) {
    if (iss.severity === "warning") warnings += 1;
    else recommendations += 1;
    if (iss.category === "layout") breakdown.layout += 1;
    else if (iss.category === "architecture") breakdown.architecture += 1;
    else breakdown.technicalDepth += 1;
  }

  // Sort warnings first, then layout -> architecture -> technical-depth.
  const catOrder: Record<LintCategory, number> = {
    layout: 0,
    architecture: 1,
    "technical-depth": 2,
  };
  issues.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "warning" ? -1 : 1;
    return catOrder[a.category] - catOrder[b.category];
  });

  return {
    summary: {
      lens,
      warnings,
      recommendations,
      total: issues.length,
      depthScore,
      breakdown,
    },
    issues,
  };
}
