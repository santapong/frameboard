import type { BlueprintCategory } from "../../../shared/blueprints/index.js";

export interface DocSectionMeta {
  id: string;
  number: string;
  eyebrow: string;
  title: string;
  titleTh: string;
  summary: string;
  whenToUse: string[];
  antiPatterns: string[];
  verifyChecklist: string[];
  astrolabRefs: string[];
}

export const DOC_SECTIONS: readonly DocSectionMeta[] = [
  {
    id: "quickstart",
    number: "01",
    eyebrow: "01 / QUICKSTART & MENTAL MODEL",
    title: "Quickstart & Formal Frame Model",
    titleTh: "เริ่มต้นใช้งานและโครงสร้าง Frameboard",
    summary:
      "Frameboard stores self-hosted boards as schema-validated .frameboard.json (schemaVersion 2) with 1-level Frames, formal UML/planning nodes, Git-friendly branches, and human-reviewed AI proposals.",
    whenToUse: [
      "Architecture specs that must stay diffable, reviewable, and exportable to SVG/PDF/Markdown.",
      "Collaborative human + AI agent planning where agents draft proposals and humans approve.",
      "Keeping business, executive, finance, marketing, and CTO diagrams in one multi-lens workspace.",
    ],
    antiPatterns: [
      "Nesting frames inside frames (keep strict 1-level containment; link C4 details via targetFrameId).",
      "Skipping Frame descriptions or edge protocol labels on production diagrams.",
      "Treating an unapproved AI draft proposal as merged architecture state.",
    ],
    verifyChecklist: [
      "Every board passes schemaVersion 2 validation and lint_board with 0 warnings.",
      "Every substantive frame names Scope, Invariants/SLAs, Failure Boundary, and Source.",
      "Branch merge preview checked cleanly before integrating concurrent agent edits.",
    ],
    astrolabRefs: ["astrolab/patterns/delivery", "astrolab-architecture/master"],
  },
  {
    id: "c4-expand",
    number: "02",
    eyebrow: "02 / C4 HIERARCHY & VISUAL EXPAND",
    title: "In-Place Visual Sub-Canvas Lens",
    titleTh: "ขยายดูไส้ในด้วย Visual Sub-Canvas Lens",
    summary:
      "Click ▸ Inside on any UML or Card node to inspect the real internal diagram (nodes + edges) floating over softly dimmed Frame 00 — zero layout shift, zero JSON diff noise — and click Edit Full Frame ↗ when you need full editing.",
    whenToUse: [
      "Reviewing Frame 00 Master Maps without losing spatial context of upstream/downstream callers.",
      "Keeping complex systems readable in presentations while preserving full internal detail.",
      "Editing component internals cleanly inside a dedicated Detail Frame with Alt+← back navigation.",
    ],
    antiPatterns: [
      "Physically expanding nodes inside Frame 00 and pushing sibling boxes or clipping edges.",
      "Duplicating the same internal service graph across multiple frames instead of linking targetFrameId.",
      "Leaving broken drill-down links after deleting a frame (lint flags BROKEN_DRILLDOWN_TARGET).",
    ],
    verifyChecklist: [
      "Linked nodes expose clean eyebrow text (service provider) + footer ▸ Inside pill.",
      "Clicking an internal node inside the Visual Lens reveals its spec strip inline.",
      "Read-only share links (?view=readonly) keep Visual Lens active with edit/unlink hidden.",
    ],
    astrolabRefs: ["astrolab-architecture/09_views", "astrolab-architecture/master/review.md"],
  },
  {
    id: "playbook",
    number: "03",
    eyebrow: "03 / SYSTEM DESIGN PLAYBOOK",
    title: "8 System Design Blueprints",
    titleTh: "แม่แบบ System Design 8 ชุด (100% Depth)",
    summary:
      "Each blueprint pairs concise decision principles with a live SVG preview of its actual Frame 00 diagram and 1-click board creation — pre-validated at 100% engineering depth with 0 warnings.",
    whenToUse: [
      "Kickstarting a new architecture board with boring-tech defaults and failure guards baked in.",
      "Auditing existing Cache, API, Load Balancer, Database, AI Agent, or Package boundaries.",
      "Teaching teams shared architectural vocabulary across both TH and EN contexts.",
    ],
    antiPatterns: [
      "Copying a blueprint blindly without adjusting SLOs, bottlenecks, or host envelopes to real load.",
      "Omitting failure counterexamples (timeouts, cache loss, replica lag, approval gate breaches).",
      "Skipping verification checks listed in the right-hand Print Room inspector.",
    ],
    verifyChecklist: [
      "All 8 blueprints pass validateBoardDocument and score 100% / 0 warnings / 0 tips.",
      "Adapted blueprint replaces placeholder SLOs and file paths with actual repo evidence.",
      "Every domain guard (TTL/jitter, pooler/PITR, AI approval boundary) verified before approval.",
    ],
    astrolabRefs: [
      "astrolab-architecture/01_request",
      "astrolab-architecture/02_retry",
      "astrolab-architecture/04_boundaries",
      "astrolab-architecture/05_replication",
      "astrolab-architecture/08_overload",
    ],
  },
  {
    id: "mcp",
    number: "04",
    eyebrow: "04 / AI AGENTS & FRAMEBOARD-MCP",
    title: "16-Tool Bounded MCP Workflow",
    titleTh: "ทำงานร่วมกับ AI Agent ผ่าน frameboard-mcp",
    summary:
      "frameboard-mcp talks strictly over HTTP (never opens SQLite directly), isolates agent drafts into human-reviewed Visual PR proposals, and ships 8 System Design Blueprints via search_catalog and create_board_from_blueprint.",
    whenToUse: [
      "Letting coding agents inspect outlines, run lint checks, insert blueprints, and submit Visual PR proposals.",
      "Keeping destructive or approval actions (apply, reject, delete, restore) strictly human-only.",
      "Auditing every agent mutation via scoped Bearer fb_pat_ tokens and audit logs.",
    ],
    antiPatterns: [
      "Calling get_board repeatedly when get_board_outline gives compact IDs at a fraction of the tokens.",
      "Guessing icon/serviceKey/preset keys instead of querying search_catalog first.",
      "Bypassing dry_run_patch and lint_board before submitting propose_patch.",
    ],
    verifyChecklist: [
      "FRAMEBOARD_MCP_ACTOR or scoped FRAMEBOARD_TOKEN configured before write/propose calls.",
      "search_catalog(section='blueprints') inspected prior to create_board_from_blueprint.",
      "Human reviewer checks Visual PR diff and approves/rejects inside the browser UI.",
    ],
    astrolabRefs: ["astrolab-architecture/04_boundaries", "skills/frameboard/SKILL.md"],
  },
  {
    id: "astrolab",
    number: "05",
    eyebrow: "05 / ASTROLAB INTEGRATION & SHORTCUTS",
    title: "Astrolab ICM + Keyboard Cheat Sheet",
    titleTh: "เชื่อม Astrolab ICM และคีย์ลัดหลัก",
    summary:
      "Separation of concerns: Astrolab owns architecture reasoning, ADR trade-offs, design_math.py calculations, and check_frame_map.py verification; Frameboard owns visual canvases, living blueprints, Visual PR Mode, and MCP tools.",
    whenToUse: [
      "Computing quorum overlap/fault tolerance with design_math.py before finalizing DB topology.",
      "Verifying numbered Frame 00–N maps offline with check_frame_map.py before human handoff.",
      "Speeding up daily canvas review and drill-down navigation with keyboard shortcuts.",
    ],
    antiPatterns: [
      "Conflating Astrolab methodology docs with live board runtime state.",
      "Treating a 100% structural depth score as proof that runtime SLAs or business demand are met.",
      "Editing frozen evaluator files or skipping read-back verification after proposals.",
    ],
    verifyChecklist: [
      "design_math.py used for quorum/retry calculations instead of mental math.",
      "check_frame_map.py passes cleanly on numbered multi-frame Master Maps.",
      "External frameboard skill synced with v0.6 blueprint keys and Visual Lens guidance.",
    ],
    astrolabRefs: [
      "astrolab-architecture/scripts/design_math.py",
      "astrolab-architecture/scripts/check_frame_map.py",
    ],
  },
  {
    id: "astrolab-boxes",
    number: "06",
    eyebrow: "06 / ASTROLAB FORMAL & PLAY BOXES",
    title: "6 Formal & Playable Box Styles (24 NodeKinds)",
    titleTh: "กล่องทางการและ Playable 6 สไตล์ใหม่จาก Astrolab",
    summary:
      "Use structured native boxes whenever data should be linted, diffed, exported to ADR Markdown / SQL DDL / Mermaid, or stepped cleanly without writing raw HTML. Reserve html.widget for bespoke calculators and prototypes.",
    whenToUse: [
      "adr.card — lasting architecture decisions with status, +/- consequences, and rejected alternatives.",
      "evidence.card — separate observed facts, hypotheses, synthetic examples, and unknowns with denominator + Stop/Continue gates.",
      "er.entity + Crow's Foot edges (er-1-to-n / er-m-to-n) — typed PK/FK/UQ/IDX schemas with 1-click SQL DDL export.",
      "diagram.sequence & diagram.state — interactive step-by-step lifelines and lifecycle walkers with Mermaid export.",
      "animation.shot — timed storyboard beats or muted video preview with camera/action/audio cues and carry-over state.",
    ],
    antiPatterns: [
      "Putting raw HTML inside html.widget when a structured adr.card, er.entity, or diagram.sequence is easier to diff and lint.",
      "Marking an evidence.card as Observed Fact without source/date or reporting a numerator without its denominator.",
      "Connecting ER entities without primary keys or semantic cardinality arrowheads.",
    ],
    verifyChecklist: [
      "Accepted ADRs record rejected alternatives and trade-offs.",
      "Sequence/State steppers and Animation shots stay playable in ?view=readonly share links.",
      "Exporting a Frame to SVG/PNG/PDF renders clean static cards and Crow's Foot markers.",
    ],
    astrolabRefs: [
      "astrolab-architecture/references/architecture-designer/references/adr-template.md",
      "patterns/research/decision-whiteboard.md",
      "astrolab-animation/SKILL.md",
    ],
  },
] as const;

export const BLUEPRINT_CATEGORY_LABELS: Record<"all" | BlueprintCategory, string> = {
  all: "All (8)",
  architecture: "Architecture",
  infrastructure: "Infrastructure",
  "ai-packages": "AI & Packages",
};

export const MCP_TOOLS_TABLE: ReadonlyArray<{
  tool: string;
  access: "read" | "propose" | "catalog";
  purpose: string;
}> = [
  { tool: "list_boards", access: "read", purpose: "List boards with version & pending proposal counts" },
  { tool: "get_board_outline", access: "read", purpose: "Token-efficient structure, locks, cloud badges & drill links" },
  { tool: "get_board", access: "read", purpose: "Fetch full BoardDocument (use outline first)" },
  { tool: "get_frame", access: "read", purpose: "Read one Frame, its children, and connected edges" },
  { tool: "get_comments", access: "read", purpose: "Read human review comment threads" },
  { tool: "export_board_markdown", access: "read", purpose: "Structured Markdown export for agent context" },
  { tool: "list_proposals / get_proposal", access: "read", purpose: "Inspect pending, applied, or rejected Visual PRs" },
  { tool: "list_branches", access: "read", purpose: "List main and feature/agent branches" },
  { tool: "preview_merge_branches", access: "read", purpose: "3-way semantic graph merge conflict preview" },
  { tool: "lint_board", access: "catalog", purpose: "Zero-LLM 5-lens Depth Lint + Cache/DB/AI guards" },
  { tool: "search_catalog", access: "catalog", purpose: "Offline cloud (106), icons (106), presets (8), blueprints (8)" },
  { tool: "dry_run_patch", access: "catalog", purpose: "Validate PatchOperation[] without mutating board" },
  { tool: "create_board", access: "propose", purpose: "Create a blank draft board" },
  { tool: "create_board_from_blueprint", access: "propose", purpose: "Instantiate any 100%-depth System Design Blueprint" },
  { tool: "propose_patch", access: "propose", purpose: "Submit typed patches for human Visual PR approval" },
];

export const KEYBOARD_SHORTCUTS: ReadonlyArray<{ keys: string; action: string }> = [
  { keys: "/", action: "Focus live search inside /docs" },
  { keys: "Ctrl/Cmd + K", action: "Search nodes & frames on active canvas" },
  { keys: "Alt + ←", action: "Return from zoomed Detail Frame to parent Frame" },
  { keys: "Esc", action: "Close Visual Sub-Canvas Lens, menus, or clear search" },
  { keys: "Ctrl/Cmd + Z", action: "Undo canvas edit (Ctrl+Shift+Z to Redo)" },
  { keys: "Tab (on node)", action: "Quick-branch a connected node to the right" },
];
