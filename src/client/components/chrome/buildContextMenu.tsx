import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpToLine,
  BookOpen,
  Box,
  BringToFront,
  CalendarRange,
  CheckCheck,
  CheckSquare,
  ClipboardPaste,
  Code2,
  Columns3,
  Copy,
  Crop,
  Database,
  Download,
  Eraser,
  Eye,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  FolderInput,
  Frame,
  GitBranch,
  Layers,
  LayoutGrid,
  Link2,
  Lock,
  Maximize2,
  MessageSquare,
  Minus,
  MousePointerClick,
  Pencil,
  PlaySquare,
  Play,
  Plus,
  Scale,
  Scissors,
  Search,
  SendToBack,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Table2,
  Trash2,
  Unlock,
  User,
} from "lucide-react";
import type { AlignAxis, ZOrderAction } from "../../../shared/commands.js";
import {
  formatAdrMarkdown,
  formatErSqlDdl,
  formatSequenceMermaid,
  formatStateMermaid,
} from "../../../shared/astrolabFormatters.js";
import { HTML_WIDGET_PRESETS } from "../../../shared/htmlWidgetPresets.js";
import {
  ARROWHEAD_OPTIONS,
  EDGE_COLORS,
  EDGE_ROUTING_OPTIONS,
  resolveEdgeStrokeStyle,
} from "../../../shared/arrowStyles.js";
import type { LayoutMode } from "../../../shared/layout.js";
import {
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  type BoardNode,
  type CardStatus,
  type ChecklistNode,
  type ConnectorEdge,
  type FrameNode,
  type InfraIcon,
  type KanbanNode,
  type NodeKind,
  type PortId,
  type StickyTone,
  type TableNode,
  type UmlNode,
} from "../../../shared/schema.js";
import { INFRA_ICON_OPTIONS } from "../nodes/infraIcons.js";
import { BrandLogoBadge } from "../nodes/infraLogos.js";
import { SYMBOL_CATEGORIES } from "../../../shared/symbols.js";
import { FORMAL_ACCENTS, STICKY_TONES } from "../nodes/registry.js";
import type { ContextMenuEntry } from "./ContextMenu.js";

export type ContextMenuTarget =
  | { kind: "pane"; worldPos: { x: number; y: number } }
  | { kind: "selection"; nodeIds: string[] }
  | { kind: "node"; nodeId: string; worldPos: { x: number; y: number } }
  | { kind: "edge"; edgeId: string }
  | { kind: "checklist-item"; nodeId: string; itemIdx: number; itemId: string }
  | { kind: "kanban-col"; nodeId: string; colId: string }
  | { kind: "kanban-card"; nodeId: string; colId: string; itemId: string }
  | { kind: "table-cell"; nodeId: string; rowIdx: number; colIdx: number };

export interface ContextMenuActions {
  readOnly: boolean;
  nodes: BoardNode[];
  nodesById: ReadonlyMap<string, BoardNode>;
  edges: ConnectorEdge[];
  frames: FrameNode[];
  kanbanNodes: KanbanNode[];
  hasClipboard: boolean;
  isNodeLocked: (node: BoardNode) => boolean;
  onAddComponentAt: (kind: NodeKind, worldPos: { x: number; y: number }, tone?: StickyTone) => void;
  onPasteAt: (worldPos: { x: number; y: number }) => void;
  onCopySelection: (nodeIds: string[]) => void;
  onCutSelection: (nodeIds: string[]) => void;
  onDuplicate: (nodeIds: string[]) => void;
  onDeleteNodes: (nodeIds: string[]) => void;
  onSelectAll: () => void;
  onFitAll: () => void;
  onFocusNode: (nodeId: string) => void;
  onToggleMiniMap: () => void;
  onOpenSpecView: () => void;
  onOpenSearch: () => void;
  onStartPresent: (frameId?: string) => void;
  onOpenCommentsFor: (nodeId: string) => void;
  onCopyText: (text: string, msg: string) => void;
  onCopyFrameLink: (frameId: string) => void;
  onCopyBoardLink: (mode: "edit" | "readonly") => void;
  onDownloadBoardFile: () => void;
  onCopyBoardFilename: () => void;
  onExportFrame: (frameId: string, fmt: "png" | "svg" | "pdf") => void;
  onUpdateNodeData: (id: string, patch: Record<string, unknown>) => void;
  onToggleLock: (id: string, locked: boolean) => void;
  onToggleLockMany: (ids: string[], locked: boolean) => void;
  onTidyFrame: (frameId: string, mode: LayoutMode) => void;
  onClusterStickies: (frameId: string) => void;
  onReparentMany: (ids: string[], parentId: string | undefined) => void;
  onWrapInFrame: (ids: string[]) => void;
  onAlign: (axis: AlignAxis) => void;
  onDistribute: (dir: "horizontal" | "vertical") => void;
  onZOrder: (nodeId: string, action: ZOrderAction) => void;
  onBranch: (sourceId: string, side: PortId) => void;
  onSpawnSibling: (sourceId: string) => void;
  onConvertStickyToCard: (stickyId: string) => void;
  onConvertCardToSticky: (cardId: string) => void;
  onConvertUmlKind: (nodeId: string, nextKind: UmlNode["kind"]) => void;
  onPromoteStickyToKanban: (stickyId: string, kanbanId: string, colId?: string) => void;
  onExtractKanbanCardToSticky: (kanbanId: string, colId: string, itemId: string) => void;
  onSpawnFromChecklistItem: (
    checklistId: string,
    itemId: string,
    targetKind: "sticky" | "card",
  ) => void;
  onTableMutate: (
    tableId: string,
    action:
      | { type: "insertRowAbove"; rowIdx: number }
      | { type: "insertRowBelow"; rowIdx: number }
      | { type: "duplicateRow"; rowIdx: number }
      | { type: "deleteRow"; rowIdx: number }
      | { type: "insertColLeft"; colIdx: number }
      | { type: "insertColRight"; colIdx: number }
      | { type: "deleteCol"; colIdx: number }
      | { type: "clearCell"; rowIdx: number; colIdx: number },
  ) => void;
  onCopySerialized: (node: BoardNode, fmt: "md" | "csv") => void;
  onSetMarkdownMode: (nodeId: string, mode: "preview" | "edit") => void;
  onUpdateEdge: (edgeId: string, patch: Partial<Omit<ConnectorEdge, "id" | "source" | "target">>) => void;
  onReverseEdge: (edgeId: string) => void;
  onInsertNodeMidEdge?: (edgeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onOpenPeek?: (nodeId: string, anchorRect: DOMRect) => void;
  onDrillDown?: (nodeId: string, targetFrameId: string) => void;
  onCreateDetailFrame?: (nodeId: string) => void;
  onUnlinkDetailFrame?: (nodeId: string) => void;
  onNotify: (msg: string) => void;
  makeId: (prefix: string) => string;
}

const FRAME_BG_OPTIONS = [
  { hex: "#FFFFFF", name: "White" },
  { hex: "#F8FAFC", name: "Slate Mist" },
  { hex: "#F0F9FF", name: "Ice Blue" },
  { hex: "#ECFDF5", name: "Soft Mint" },
  { hex: "#FFFBEB", name: "Warm Cream" },
];

const CARD_STATUSES: Array<{ value: CardStatus; label: string }> = [
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
  { value: "note", label: "Spec Note" },
];

function makeAddItemsSubmenu(
  worldPos: { x: number; y: number },
  actions: ContextMenuActions,
  insideFrame = false,
): ContextMenuEntry[] {
  const add = (kind: NodeKind, tone?: StickyTone) => () =>
    actions.onAddComponentAt(kind, worldPos, tone);

  const items: ContextMenuEntry[] = [];
  if (!insideFrame) {
    items.push(
      { kind: "item", id: "add-frame", label: "Frame", icon: <Frame size={13} />, shortcut: "F", onSelect: add("frame") },
      { kind: "separator" },
    );
  }
  items.push(
    {
      kind: "swatches",
      label: "Sticky",
      options: (Object.keys(STICKY_TONES) as StickyTone[]).map((tone) => ({
        key: tone,
        title: `Add ${tone} sticky note`,
        color: STICKY_TONES[tone].bar,
        onSelect: add("sticky", tone),
      })),
    },
    { kind: "item", id: "add-card", label: "Structured Card", icon: <FileText size={13} />, onSelect: add("card") },
    { kind: "separator" },
    { kind: "item", id: "add-uml-service", label: "Service (UML)", icon: <Box size={13} />, onSelect: add("uml.service") },
    { kind: "item", id: "add-uml-decision", label: "Decision (UML)", icon: <GitBranch size={13} />, onSelect: add("uml.decision") },
    { kind: "item", id: "add-uml-database", label: "Database (UML)", icon: <Database size={13} />, onSelect: add("uml.database") },
    { kind: "item", id: "add-uml-actor", label: "Actor (UML)", icon: <User size={13} />, onSelect: add("uml.actor") },
    { kind: "separator" },
    { kind: "item", id: "add-checklist", label: "Checklist", icon: <CheckSquare size={13} />, onSelect: add("checklist") },
    { kind: "item", id: "add-kanban", label: "Mini Kanban", icon: <Columns3 size={13} />, onSelect: add("kanban") },
    { kind: "item", id: "add-table", label: "Editable Table", icon: <Table2 size={13} />, onSelect: add("table") },
    { kind: "item", id: "add-markdown", label: "Markdown Doc", icon: <FileCode2 size={13} />, onSelect: add("doc.markdown") },
    { kind: "separator" },
    { kind: "item", id: "add-code", label: "Code Block", icon: <Code2 size={13} />, onSelect: add("code") },
    { kind: "item", id: "add-callout", label: "Callout / ADR", icon: <MessageSquare size={13} />, onSelect: add("callout") },
    { kind: "item", id: "add-section", label: "Zone / Subnet", icon: <Layers size={13} />, onSelect: add("section") },
    { kind: "item", id: "add-timeline", label: "Timeline / Roadmap", icon: <CalendarRange size={13} />, onSelect: add("timeline") },
    { kind: "separator" },
    {
      kind: "item",
      id: "add-astrolab-suite",
      label: "Astrolab Formal & Play",
      icon: <ShieldCheck size={13} />,
      submenu: [
        { kind: "item", id: "add-html-widget", label: "Interactive HTML / Play", icon: <PlaySquare size={13} />, onSelect: add("html.widget") },
        { kind: "item", id: "add-adr-card", label: "ADR Decision Card", icon: <FileText size={13} />, onSelect: add("adr.card") },
        { kind: "item", id: "add-evidence-card", label: "Evidence & Metric Gate", icon: <Scale size={13} />, onSelect: add("evidence.card") },
        { kind: "item", id: "add-er-entity", label: "ER Data Entity", icon: <Database size={13} />, onSelect: add("er.entity") },
        { kind: "item", id: "add-diagram-sequence", label: "Sequence Stepper", icon: <ArrowLeftRight size={13} />, onSelect: add("diagram.sequence") },
        { kind: "item", id: "add-diagram-state", label: "State Machine Stepper", icon: <GitBranch size={13} />, onSelect: add("diagram.state") },
        { kind: "item", id: "add-animation-shot", label: "Storyboard Shot", icon: <Film size={13} />, onSelect: add("animation.shot") },
      ],
    },
  );
  return items;
}

function makeMoveToFrameSubmenu(
  nodeIds: string[],
  currentParentId: string | undefined,
  actions: ContextMenuActions,
): ContextMenuEntry[] {
  const entries: ContextMenuEntry[] = [
    {
      kind: "item",
      id: "move-root",
      label: "Root Canvas",
      checked: currentParentId === undefined,
      onSelect: () => actions.onReparentMany(nodeIds, undefined),
    },
  ];
  if (actions.frames.length > 0) entries.push({ kind: "separator" });
  for (const f of actions.frames) {
    const locked = Boolean(f.locked);
    entries.push({
      kind: "item",
      id: `move-frame-${f.id}`,
      label: `${String(f.data.order + 1).padStart(2, "0")} — ${f.data.title}${locked ? " (Locked)" : ""}`,
      checked: currentParentId === f.id,
      disabled: locked,
      onSelect: () => actions.onReparentMany(nodeIds, f.id),
    });
  }
  return entries;
}

function makeSharedNodeTail(
  node: BoardNode,
  locked: boolean,
  actions: ContextMenuActions,
): ContextMenuEntry[] {
  const parentLocked = Boolean(node.parentId && actions.nodesById.get(node.parentId)?.locked);
  return [
    { kind: "separator" },
    {
      kind: "item",
      id: "branch-menu",
      label: "Branch / Connect",
      icon: <GitBranch size={13} />,
      disabled: parentLocked,
      submenu: [
        { kind: "item", id: "br-right", label: "Connect Right", icon: <ArrowRight size={13} />, shortcut: "Tab", onSelect: () => actions.onBranch(node.id, "right") },
        { kind: "item", id: "br-bottom", label: "Connect Bottom", icon: <ArrowDown size={13} />, onSelect: () => actions.onBranch(node.id, "bottom") },
        { kind: "item", id: "br-left", label: "Connect Left", icon: <ArrowLeft size={13} />, onSelect: () => actions.onBranch(node.id, "left") },
        { kind: "item", id: "br-top", label: "Connect Top", icon: <ArrowUp size={13} />, onSelect: () => actions.onBranch(node.id, "top") },
        { kind: "separator" },
        { kind: "item", id: "br-sibling", label: "Add Sibling Below", icon: <Plus size={13} />, shortcut: "Enter", onSelect: () => actions.onSpawnSibling(node.id) },
      ],
    },
    {
      kind: "item",
      id: "move-to-frame",
      label: "Move to Frame",
      icon: <FolderInput size={13} />,
      disabled: locked,
      submenu: makeMoveToFrameSubmenu([node.id], node.parentId, actions),
    },
    {
      kind: "item",
      id: "layer-order",
      label: "Arrange (Layer)",
      icon: <Layers size={13} />,
      disabled: locked,
      submenu: [
        { kind: "item", id: "z-front", label: "Bring to Front", icon: <BringToFront size={13} />, onSelect: () => actions.onZOrder(node.id, "front") },
        { kind: "item", id: "z-fwd", label: "Bring Forward", icon: <ArrowUpToLine size={13} />, onSelect: () => actions.onZOrder(node.id, "forward") },
        { kind: "item", id: "z-back", label: "Send Backward", icon: <ArrowDown size={13} />, onSelect: () => actions.onZOrder(node.id, "backward") },
        { kind: "item", id: "z-bottom", label: "Send to Back", icon: <SendToBack size={13} />, onSelect: () => actions.onZOrder(node.id, "back") },
      ],
    },
    { kind: "separator" },
    { kind: "item", id: "copy", label: "Copy", icon: <Copy size={13} />, shortcut: "⌘C", onSelect: () => actions.onCopySelection([node.id]) },
    { kind: "item", id: "cut", label: "Cut", icon: <Scissors size={13} />, shortcut: "⌘X", disabled: locked, onSelect: () => actions.onCutSelection([node.id]) },
    { kind: "item", id: "duplicate", label: "Duplicate", icon: <Copy size={13} />, shortcut: "⌘D", disabled: locked, onSelect: () => actions.onDuplicate([node.id]) },
    { kind: "item", id: "wrap-frame", label: "Wrap in New Frame", icon: <Frame size={13} />, disabled: locked, onSelect: () => actions.onWrapInFrame([node.id]) },
    { kind: "separator" },
    { kind: "item", id: "comment", label: "Add Comment", icon: <MessageSquare size={13} />, onSelect: () => actions.onOpenCommentsFor(node.id) },
    { kind: "item", id: "focus", label: "Focus / Fit Node", icon: <Maximize2 size={13} />, onSelect: () => actions.onFocusNode(node.id) },
    {
      kind: "item",
      id: "lock",
      label: node.locked ? "Unlock Node" : parentLocked ? "Parent Frame Locked" : "Lock Node",
      icon: node.locked ? <Unlock size={13} /> : <Lock size={13} />,
      disabled: !node.locked && parentLocked,
      onSelect: () => actions.onToggleLock(node.id, !node.locked),
    },
    { kind: "separator" },
    { kind: "item", id: "delete", label: "Delete", icon: <Trash2 size={13} />, shortcut: "Del", danger: true, disabled: locked, onSelect: () => actions.onDeleteNodes([node.id]) },
  ];
}

function makePromoteToKanbanSubmenu(
  stickyId: string,
  actions: ContextMenuActions,
): ContextMenuEntry[] {
  const entries: ContextMenuEntry[] = [];
  for (const kb of actions.kanbanNodes) {
    const kbLocked = actions.isNodeLocked(kb);
    entries.push({
      kind: "item",
      id: `prom-kb-${kb.id}`,
      label: `${kb.data.title}${kbLocked ? " (Locked)" : ""}`,
      disabled: kbLocked,
      submenu: kb.data.columns.map((col) => ({
        kind: "item" as const,
        id: `prom-kb-${kb.id}-${col.id}`,
        label: `→ ${col.title} (${col.items.length})`,
        onSelect: () => actions.onPromoteStickyToKanban(stickyId, kb.id, col.id),
      })),
    });
  }
  return entries;
}

export function buildContextMenuEntries(
  target: ContextMenuTarget,
  actions: ContextMenuActions,
): ContextMenuEntry[] {
  // Safe view-only menu for `?view=readonly`
  if (actions.readOnly) {
    const entries: ContextMenuEntry[] = [{ kind: "header", label: "Read-only snapshot" }];
    if (target.kind === "node") {
      const node = actions.nodesById.get(target.nodeId);
      if (node) {
        entries.push({
          kind: "item",
          id: "ro-focus",
          label: `Focus "${node.kind === "frame" ? node.data.title : node.kind}"`,
          icon: <Maximize2 size={13} />,
          onSelect: () => actions.onFocusNode(node.id),
        });
        if (node.kind === "frame") {
          entries.push(
            { kind: "item", id: "ro-copy-frame-link", label: "Copy Frame Link", icon: <Link2 size={13} />, onSelect: () => actions.onCopyFrameLink(node.id) },
            {
              kind: "item",
              id: "ro-export",
              label: "Export Frame",
              icon: <Download size={13} />,
              submenu: [
                { kind: "item", id: "ro-exp-png", label: "PNG (2×)", onSelect: () => actions.onExportFrame(node.id, "png") },
                { kind: "item", id: "ro-exp-svg", label: "SVG (offline fonts)", onSelect: () => actions.onExportFrame(node.id, "svg") },
                { kind: "item", id: "ro-exp-pdf", label: "PDF Print View", onSelect: () => actions.onExportFrame(node.id, "pdf") },
              ],
            },
          );
        }
        if (node.kind === "table") {
          entries.push(
            { kind: "item", id: "ro-copy-csv", label: "Copy Table as CSV", icon: <FileSpreadsheet size={13} />, onSelect: () => actions.onCopySerialized(node, "csv") },
            { kind: "item", id: "ro-copy-md", label: "Copy Table as Markdown", icon: <FileCode2 size={13} />, onSelect: () => actions.onCopySerialized(node, "md") },
          );
        } else if (node.kind === "checklist" || node.kind === "kanban" || node.kind === "doc.markdown") {
          entries.push({
            kind: "item",
            id: "ro-copy-md",
            label: "Copy as Markdown",
            icon: <FileCode2 size={13} />,
            onSelect: () => actions.onCopySerialized(node, "md"),
          });
        }
        entries.push({ kind: "separator" });
      }
    }
    entries.push(
      { kind: "item", id: "ro-fit", label: "Fit All Frames", icon: <Maximize2 size={13} />, onSelect: actions.onFitAll },
      { kind: "item", id: "ro-spec", label: "Open Spec View", icon: <BookOpen size={13} />, onSelect: actions.onOpenSpecView },
      { kind: "item", id: "ro-search", label: "Search Board", icon: <Search size={13} />, shortcut: "⌘K", onSelect: actions.onOpenSearch },
      { kind: "item", id: "ro-present", label: "Start Presentation", icon: <Play size={13} />, onSelect: () => actions.onStartPresent() },
      { kind: "item", id: "ro-download-file", label: "Download .frameboard.json", icon: <Download size={13} />, onSelect: actions.onDownloadBoardFile },
      { kind: "item", id: "ro-copy-link", label: "Copy Read-Only Link", icon: <Eye size={13} />, onSelect: () => actions.onCopyBoardLink("readonly") },
    );
    return entries;
  }

  // --- Empty Canvas ---
  if (target.kind === "pane") {
    return [
      { kind: "header", label: "Canvas" },
      {
        kind: "item",
        id: "add-here",
        label: "Add Here",
        icon: <Plus size={13} />,
        submenu: makeAddItemsSubmenu(target.worldPos, actions, false),
      },
      {
        kind: "item",
        id: "paste",
        label: "Paste Here",
        icon: <ClipboardPaste size={13} />,
        shortcut: "⌘V",
        disabled: !actions.hasClipboard,
        onSelect: () => actions.onPasteAt(target.worldPos),
      },
      { kind: "separator" },
      { kind: "item", id: "select-all", label: "Select All", icon: <MousePointerClick size={13} />, onSelect: actions.onSelectAll },
      { kind: "item", id: "fit-all", label: "Fit All Frames", icon: <Maximize2 size={13} />, onSelect: actions.onFitAll },
      { kind: "item", id: "search", label: "Search Board", icon: <Search size={13} />, shortcut: "⌘K", onSelect: actions.onOpenSearch },
      { kind: "separator" },
      { kind: "item", id: "toggle-minimap", label: "Toggle MiniMap", icon: <Layers size={13} />, onSelect: actions.onToggleMiniMap },
      { kind: "item", id: "spec-view", label: "Open Spec View", icon: <BookOpen size={13} />, onSelect: actions.onOpenSpecView },
      { kind: "item", id: "present", label: "Start Presentation", icon: <Play size={13} />, onSelect: () => actions.onStartPresent() },
      { kind: "separator" },
      { kind: "item", id: "dl-board-file", label: "Download .frameboard.json", icon: <Download size={13} />, onSelect: actions.onDownloadBoardFile },
      { kind: "item", id: "copy-board-filename", label: "Copy File Name", icon: <Copy size={13} />, onSelect: actions.onCopyBoardFilename },
    ];
  }

  // --- Multi-selection ---
  if (target.kind === "selection") {
    const selectedNodes = target.nodeIds
      .map((id) => actions.nodesById.get(id))
      .filter((n): n is BoardNode => Boolean(n));
    const hasFrame = selectedNodes.some((n) => n.kind === "frame");
    const nonFrameIds = selectedNodes.filter((n) => n.kind !== "frame").map((n) => n.id);
    const anyUnlocked = selectedNodes.some((n) => !actions.isNodeLocked(n));
    const allLocked = selectedNodes.length > 0 && !anyUnlocked;

    return [
      { kind: "header", label: `${selectedNodes.length} items selected` },
      {
        kind: "item",
        id: "sel-align",
        label: "Align",
        icon: <AlignStartVertical size={13} />,
        disabled: allLocked,
        submenu: [
          { kind: "item", id: "al-left", label: "Left", icon: <AlignStartVertical size={13} />, onSelect: () => actions.onAlign("left") },
          { kind: "item", id: "al-ch", label: "Center H", icon: <AlignCenterVertical size={13} />, onSelect: () => actions.onAlign("center-h") },
          { kind: "item", id: "al-right", label: "Right", icon: <AlignEndVertical size={13} />, onSelect: () => actions.onAlign("right") },
          { kind: "separator" },
          { kind: "item", id: "al-top", label: "Top", icon: <AlignStartHorizontal size={13} />, onSelect: () => actions.onAlign("top") },
          { kind: "item", id: "al-mv", label: "Middle V", icon: <AlignCenterHorizontal size={13} />, onSelect: () => actions.onAlign("middle-v") },
          { kind: "item", id: "al-bottom", label: "Bottom", icon: <AlignEndHorizontal size={13} />, onSelect: () => actions.onAlign("bottom") },
        ],
      },
      {
        kind: "item",
        id: "sel-dist",
        label: "Distribute",
        icon: <AlignHorizontalDistributeCenter size={13} />,
        disabled: selectedNodes.length < 3 || allLocked,
        submenu: [
          { kind: "item", id: "dist-h", label: "Horizontal", icon: <AlignHorizontalDistributeCenter size={13} />, onSelect: () => actions.onDistribute("horizontal") },
          { kind: "item", id: "dist-v", label: "Vertical", icon: <AlignVerticalDistributeCenter size={13} />, onSelect: () => actions.onDistribute("vertical") },
        ],
      },
      {
        kind: "item",
        id: "sel-wrap",
        label: "Wrap in New Frame",
        icon: <Frame size={13} />,
        disabled: hasFrame || allLocked,
        onSelect: () => actions.onWrapInFrame(nonFrameIds),
      },
      {
        kind: "item",
        id: "sel-move",
        label: "Move All to Frame",
        icon: <FolderInput size={13} />,
        disabled: hasFrame || allLocked,
        submenu: makeMoveToFrameSubmenu(nonFrameIds, undefined, actions),
      },
      { kind: "separator" },
      { kind: "item", id: "sel-copy", label: "Copy All", icon: <Copy size={13} />, shortcut: "⌘C", onSelect: () => actions.onCopySelection(target.nodeIds) },
      { kind: "item", id: "sel-cut", label: "Cut All", icon: <Scissors size={13} />, shortcut: "⌘X", disabled: allLocked, onSelect: () => actions.onCutSelection(target.nodeIds) },
      { kind: "item", id: "sel-dup", label: "Duplicate All", icon: <Copy size={13} />, shortcut: "⌘D", disabled: allLocked, onSelect: () => actions.onDuplicate(target.nodeIds) },
      {
        kind: "item",
        id: "sel-lock",
        label: anyUnlocked ? "Lock All" : "Unlock All",
        icon: anyUnlocked ? <Lock size={13} /> : <Unlock size={13} />,
        onSelect: () => actions.onToggleLockMany(target.nodeIds, anyUnlocked),
      },
      { kind: "separator" },
      { kind: "item", id: "sel-del", label: "Delete All", icon: <Trash2 size={13} />, shortcut: "Del", danger: true, disabled: allLocked, onSelect: () => actions.onDeleteNodes(target.nodeIds) },
    ];
  }

  // --- Connector Edge ---
  if (target.kind === "edge") {
    const edge = actions.edges.find((e) => e.id === target.edgeId);
    if (!edge) return [];
    const strokeStyle = resolveEdgeStrokeStyle(edge);
    const activeColor = (edge.color || "#475569").toUpperCase();
    return [
      { kind: "header", label: edge.label ? `Connector · ${edge.label}` : "Connector" },
      {
        kind: "item",
        id: "edge-style",
        label: "Routing",
        icon: <GitBranch size={13} />,
        submenu: EDGE_ROUTING_OPTIONS.map((opt) => ({
          kind: "item" as const,
          id: `ed-route-${opt.value}`,
          label: opt.label,
          checked: edge.style === opt.value,
          onSelect: () => actions.onUpdateEdge(edge.id, { style: opt.value }),
        })),
      },
      {
        kind: "item",
        id: "edge-arrow-start",
        label: "Start Arrowhead",
        icon: <ArrowLeft size={13} />,
        submenu: ARROWHEAD_OPTIONS.map((opt) => ({
          kind: "item" as const,
          id: `ed-start-${opt.value}`,
          label: opt.label,
          checked: (edge.arrowStart || "none") === opt.value,
          onSelect: () => actions.onUpdateEdge(edge.id, { arrowStart: opt.value }),
        })),
      },
      {
        kind: "item",
        id: "edge-arrow",
        label: "End Arrowhead",
        icon: <ArrowRight size={13} />,
        submenu: ARROWHEAD_OPTIONS.map((opt) => ({
          kind: "item" as const,
          id: `ed-arr-${opt.value}`,
          label: opt.label,
          checked: edge.arrowEnd === opt.value,
          onSelect: () => actions.onUpdateEdge(edge.id, { arrowEnd: opt.value }),
        })),
      },
      {
        kind: "item",
        id: "edge-dash",
        label: "Stroke Style",
        icon: <Minus size={13} />,
        submenu: (["solid", "dashed", "dotted"] as const).map((s) => ({
          kind: "item" as const,
          id: `ed-stroke-${s}`,
          label: s[0].toUpperCase() + s.slice(1),
          checked: strokeStyle === s,
          onSelect: () => actions.onUpdateEdge(edge.id, { strokeStyle: s, dashed: s === "dashed" }),
        })),
      },
      {
        kind: "swatches",
        label: "Color",
        options: EDGE_COLORS.map((c) => ({
          key: c.hex,
          title: `${c.name}${activeColor === c.hex ? " (active)" : ""}`,
          color: c.hex,
          onSelect: () => actions.onUpdateEdge(edge.id, { color: c.hex }),
        })),
      },
      {
        kind: "item",
        id: "edge-animate",
        label: edge.animated ? "Stop Flow Animation" : "Animate Flow",
        icon: <Sparkles size={13} />,
        checked: Boolean(edge.animated),
        onSelect: () => actions.onUpdateEdge(edge.id, { animated: !edge.animated }),
      },
      ...(actions.onInsertNodeMidEdge
        ? ([
            {
              kind: "item",
              id: "edge-insert-mid",
              label: "Insert Block on Arrow",
              icon: <Plus size={13} />,
              onSelect: () => actions.onInsertNodeMidEdge?.(edge.id),
            },
          ] as ContextMenuEntry[])
        : []),
      {
        kind: "item",
        id: "edge-reverse",
        label: "Reverse Direction",
        icon: <ArrowLeftRight size={13} />,
        onSelect: () => actions.onReverseEdge(edge.id),
      },
      { kind: "separator" },
      { kind: "item", id: "edge-del", label: "Delete Connector", icon: <Trash2 size={13} />, shortcut: "Del", danger: true, onSelect: () => actions.onDeleteEdge(edge.id) },
    ];
  }

  // --- Checklist Item Sub-Menu ---
  if (target.kind === "checklist-item") {
    const node = actions.nodesById.get(target.nodeId) as ChecklistNode | undefined;
    if (!node || node.kind !== "checklist") return [];
    const item = node.data.items.find((i) => i.id === target.itemId);
    if (!item) return [];
    const locked = actions.isNodeLocked(node);
    const items = node.data.items;
    const setItems = (next: ChecklistNode["data"]["items"]) =>
      actions.onUpdateNodeData(node.id, { items: next });

    return [
      { kind: "header", label: `Item · ${item.text.slice(0, 26)}` },
      {
        kind: "item",
        id: "chk-toggle",
        label: item.done ? "Mark Incomplete" : "Mark Complete",
        icon: <CheckSquare size={13} />,
        disabled: locked,
        onSelect: () =>
          setItems(items.map((it) => (it.id === item.id ? { ...it, done: !it.done } : it))),
      },
      {
        kind: "item",
        id: "chk-up",
        label: "Move Up",
        icon: <ArrowUp size={13} />,
        disabled: locked || target.itemIdx <= 0,
        onSelect: () => {
          const copy = [...items];
          [copy[target.itemIdx - 1], copy[target.itemIdx]] = [copy[target.itemIdx], copy[target.itemIdx - 1]];
          setItems(copy);
        },
      },
      {
        kind: "item",
        id: "chk-down",
        label: "Move Down",
        icon: <ArrowDown size={13} />,
        disabled: locked || target.itemIdx >= items.length - 1,
        onSelect: () => {
          const copy = [...items];
          [copy[target.itemIdx], copy[target.itemIdx + 1]] = [copy[target.itemIdx + 1], copy[target.itemIdx]];
          setItems(copy);
        },
      },
      { kind: "separator" },
      {
        kind: "item",
        id: "chk-to-sticky",
        label: "Create Sticky from Item",
        icon: <StickyNote size={13} />,
        disabled: Boolean(node.parentId && actions.nodesById.get(node.parentId)?.locked),
        onSelect: () => actions.onSpawnFromChecklistItem(node.id, item.id, "sticky"),
      },
      {
        kind: "item",
        id: "chk-to-card",
        label: "Create Card from Item",
        icon: <FileText size={13} />,
        disabled: Boolean(node.parentId && actions.nodesById.get(node.parentId)?.locked),
        onSelect: () => actions.onSpawnFromChecklistItem(node.id, item.id, "card"),
      },
      { kind: "separator" },
      {
        kind: "item",
        id: "chk-del",
        label: "Delete Item",
        icon: <Trash2 size={13} />,
        danger: true,
        disabled: locked,
        onSelect: () => setItems(items.filter((it) => it.id !== item.id)),
      },
    ];
  }

  // --- Kanban Column Sub-Menu ---
  if (target.kind === "kanban-col") {
    const node = actions.nodesById.get(target.nodeId) as KanbanNode | undefined;
    if (!node || node.kind !== "kanban") return [];
    const colIdx = node.data.columns.findIndex((c) => c.id === target.colId);
    const col = node.data.columns[colIdx];
    if (!col) return [];
    const locked = actions.isNodeLocked(node);
    const setCols = (next: KanbanNode["data"]["columns"]) =>
      actions.onUpdateNodeData(node.id, { columns: next });

    return [
      { kind: "header", label: `Column · ${col.title}` },
      {
        kind: "item",
        id: "kb-col-add-card",
        label: "Add Card Here",
        icon: <Plus size={13} />,
        disabled: locked || col.items.length >= 100,
        onSelect: () =>
          setCols(
            node.data.columns.map((c) =>
              c.id === col.id
                ? { ...c, items: [...c.items, { id: actions.makeId("kc"), title: "New task" }] }
                : c,
            ),
          ),
      },
      {
        kind: "item",
        id: "kb-col-add-right",
        label: "Add Column to Right",
        icon: <Columns3 size={13} />,
        disabled: locked || node.data.columns.length >= 6,
        onSelect: () => {
          const copy = [...node.data.columns];
          copy.splice(colIdx + 1, 0, {
            id: actions.makeId("col"),
            title: `Column ${copy.length + 1}`,
            items: [],
          });
          setCols(copy);
        },
      },
      {
        kind: "item",
        id: "kb-col-left",
        label: "Move Column Left",
        icon: <ArrowLeft size={13} />,
        disabled: locked || colIdx <= 0,
        onSelect: () => {
          const copy = [...node.data.columns];
          [copy[colIdx - 1], copy[colIdx]] = [copy[colIdx], copy[colIdx - 1]];
          setCols(copy);
        },
      },
      {
        kind: "item",
        id: "kb-col-right",
        label: "Move Column Right",
        icon: <ArrowRight size={13} />,
        disabled: locked || colIdx >= node.data.columns.length - 1,
        onSelect: () => {
          const copy = [...node.data.columns];
          [copy[colIdx], copy[colIdx + 1]] = [copy[colIdx + 1], copy[colIdx]];
          setCols(copy);
        },
      },
      { kind: "separator" },
      {
        kind: "item",
        id: "kb-col-del",
        label: "Delete Column",
        icon: <Trash2 size={13} />,
        danger: true,
        disabled: locked || node.data.columns.length <= 1,
        onSelect: () => setCols(node.data.columns.filter((c) => c.id !== col.id)),
      },
    ];
  }

  // --- Kanban Card Sub-Menu ---
  if (target.kind === "kanban-card") {
    const node = actions.nodesById.get(target.nodeId) as KanbanNode | undefined;
    if (!node || node.kind !== "kanban") return [];
    const col = node.data.columns.find((c) => c.id === target.colId);
    const item = col?.items.find((i) => i.id === target.itemId);
    if (!col || !item) return [];
    const locked = actions.isNodeLocked(node);
    const setCols = (next: KanbanNode["data"]["columns"]) =>
      actions.onUpdateNodeData(node.id, { columns: next });

    return [
      { kind: "header", label: `Card · ${item.title.slice(0, 26)}` },
      {
        kind: "item",
        id: "kb-card-move",
        label: "Move to Column",
        icon: <FolderInput size={13} />,
        disabled: locked || node.data.columns.length <= 1,
        submenu: node.data.columns.map((dest) => ({
          kind: "item" as const,
          id: `kb-mv-${dest.id}`,
          label: dest.title,
          checked: dest.id === col.id,
          disabled: dest.id === col.id,
          onSelect: () =>
            setCols(
              node.data.columns.map((c) => {
                if (c.id === col.id) return { ...c, items: c.items.filter((i) => i.id !== item.id) };
                if (c.id === dest.id) return { ...c, items: [...c.items, item] };
                return c;
              }),
            ),
        })),
      },
      {
        kind: "item",
        id: "kb-card-extract",
        label: "Extract to Sticky Note",
        icon: <StickyNote size={13} />,
        disabled: locked,
        onSelect: () => actions.onExtractKanbanCardToSticky(node.id, col.id, item.id),
      },
      { kind: "item", id: "kb-card-copy", label: "Copy Card Text", icon: <Copy size={13} />, onSelect: () => actions.onCopyText(item.title, "Copied card text") },
      { kind: "separator" },
      {
        kind: "item",
        id: "kb-card-del",
        label: "Delete Card",
        icon: <Trash2 size={13} />,
        danger: true,
        disabled: locked,
        onSelect: () =>
          setCols(
            node.data.columns.map((c) =>
              c.id === col.id ? { ...c, items: c.items.filter((i) => i.id !== item.id) } : c,
            ),
          ),
      },
    ];
  }

  // --- Editable Table Cell / Row / Column Sub-Menu ---
  if (target.kind === "table-cell") {
    const node = actions.nodesById.get(target.nodeId) as TableNode | undefined;
    if (!node || node.kind !== "table") return [];
    const locked = actions.isNodeLocked(node);
    const isHeader = target.rowIdx === -1;
    const { headers, rows } = node.data;

    return [
      { kind: "header", label: isHeader ? `Column · ${headers[target.colIdx] || "Header"}` : `Row ${target.rowIdx + 1}, Col ${target.colIdx + 1}` },
      ...(!isHeader
        ? ([
            { kind: "item", id: "tbl-ra", label: "Insert Row Above", icon: <ArrowUp size={13} />, disabled: locked || rows.length >= MAX_TABLE_ROWS, onSelect: () => actions.onTableMutate(node.id, { type: "insertRowAbove", rowIdx: target.rowIdx }) },
            { kind: "item", id: "tbl-rb", label: "Insert Row Below", icon: <ArrowDown size={13} />, disabled: locked || rows.length >= MAX_TABLE_ROWS, onSelect: () => actions.onTableMutate(node.id, { type: "insertRowBelow", rowIdx: target.rowIdx }) },
            { kind: "item", id: "tbl-rdup", label: "Duplicate Row", icon: <Copy size={13} />, disabled: locked || rows.length >= MAX_TABLE_ROWS, onSelect: () => actions.onTableMutate(node.id, { type: "duplicateRow", rowIdx: target.rowIdx }) },
            { kind: "item", id: "tbl-rdel", label: "Delete Row", icon: <Trash2 size={13} />, danger: true, disabled: locked || rows.length <= 1, onSelect: () => actions.onTableMutate(node.id, { type: "deleteRow", rowIdx: target.rowIdx }) },
            { kind: "separator" },
          ] as ContextMenuEntry[])
        : []),
      { kind: "item", id: "tbl-cl", label: "Insert Col Left", icon: <ArrowLeft size={13} />, disabled: locked || headers.length >= MAX_TABLE_COLS, onSelect: () => actions.onTableMutate(node.id, { type: "insertColLeft", colIdx: target.colIdx }) },
      { kind: "item", id: "tbl-cr", label: "Insert Col Right", icon: <ArrowRight size={13} />, disabled: locked || headers.length >= MAX_TABLE_COLS, onSelect: () => actions.onTableMutate(node.id, { type: "insertColRight", colIdx: target.colIdx }) },
      { kind: "item", id: "tbl-cdel", label: "Delete Column", icon: <Trash2 size={13} />, danger: true, disabled: locked || headers.length <= 1, onSelect: () => actions.onTableMutate(node.id, { type: "deleteCol", colIdx: target.colIdx }) },
      { kind: "separator" },
      { kind: "item", id: "tbl-clear", label: "Clear Cell", icon: <Eraser size={13} />, disabled: locked, onSelect: () => actions.onTableMutate(node.id, { type: "clearCell", rowIdx: target.rowIdx, colIdx: target.colIdx }) },
      { kind: "item", id: "tbl-csv", label: "Copy Table as CSV", icon: <FileSpreadsheet size={13} />, onSelect: () => actions.onCopySerialized(node, "csv") },
      { kind: "item", id: "tbl-md", label: "Copy Table as Markdown", icon: <FileCode2 size={13} />, onSelect: () => actions.onCopySerialized(node, "md") },
    ];
  }

  // --- Top-Level Node Menus ---
  const node = actions.nodesById.get(target.nodeId);
  if (!node) return [];
  const locked = actions.isNodeLocked(node);

  // 1) Frame
  if (node.kind === "frame") {
    return [
      { kind: "header", label: `Frame ${String(node.data.order + 1).padStart(2, "0")} · ${node.data.title}` },
      {
        kind: "item",
        id: "frame-add",
        label: "Add Inside Frame",
        icon: <Plus size={13} />,
        disabled: locked,
        submenu: makeAddItemsSubmenu(target.worldPos, actions, true),
      },
      {
        kind: "item",
        id: "frame-tidy",
        label: "Tidy Layout",
        icon: <LayoutGrid size={13} />,
        disabled: locked,
        submenu: [
          { kind: "item", id: "tidy-flow", label: "Flow Left → Right", onSelect: () => actions.onTidyFrame(node.id, "flow-lr") },
          { kind: "item", id: "tidy-grid", label: "Clean Grid", onSelect: () => actions.onTidyFrame(node.id, "grid") },
        ],
      },
      {
        kind: "item",
        id: "frame-cluster",
        label: "Cluster Stickies by Color",
        icon: <Sparkles size={13} />,
        disabled: locked,
        onSelect: () => actions.onClusterStickies(node.id),
      },
      {
        kind: "swatches",
        label: "Fill",
        options: FRAME_BG_OPTIONS.map((bg) => ({
          key: bg.hex,
          title: bg.name,
          color: bg.hex,
          active: node.data.fill.toUpperCase() === bg.hex,
          onSelect: () => {
            if (!locked) actions.onUpdateNodeData(node.id, { fill: bg.hex });
            else actions.onNotify("Frame is locked");
          },
        })),
      },
      {
        kind: "item",
        id: "frame-clip",
        label: node.data.clipContent ? "Allow Overflow (Unclip)" : "Clip Content to Frame",
        icon: <Crop size={13} />,
        disabled: locked,
        onSelect: () => actions.onUpdateNodeData(node.id, { clipContent: !node.data.clipContent }),
      },
      { kind: "separator" },
      {
        kind: "item",
        id: "frame-export",
        label: "Export Frame",
        icon: <Download size={13} />,
        submenu: [
          { kind: "item", id: "exp-png", label: "PNG (2×)", onSelect: () => actions.onExportFrame(node.id, "png") },
          { kind: "item", id: "exp-svg", label: "SVG (offline fonts)", onSelect: () => actions.onExportFrame(node.id, "svg") },
          { kind: "item", id: "exp-pdf", label: "PDF Print View", onSelect: () => actions.onExportFrame(node.id, "pdf") },
        ],
      },
      { kind: "item", id: "frame-link", label: "Copy Frame Link", icon: <Link2 size={13} />, onSelect: () => actions.onCopyFrameLink(node.id) },
      { kind: "item", id: "frame-present", label: "Present from Here", icon: <Play size={13} />, onSelect: () => actions.onStartPresent(node.id) },
      { kind: "item", id: "frame-comment", label: "Add Comment", icon: <MessageSquare size={13} />, onSelect: () => actions.onOpenCommentsFor(node.id) },
      { kind: "separator" },
      { kind: "item", id: "frame-dup", label: "Duplicate Frame + Children", icon: <Copy size={13} />, shortcut: "⌘D", onSelect: () => actions.onDuplicate([node.id]) },
      {
        kind: "item",
        id: "frame-lock",
        label: node.locked ? "Unlock Frame" : "Lock Frame",
        icon: node.locked ? <Unlock size={13} /> : <Lock size={13} />,
        onSelect: () => actions.onToggleLock(node.id, !node.locked),
      },
      { kind: "item", id: "frame-del", label: "Delete Frame (detaches children)", icon: <Trash2 size={13} />, shortcut: "Del", danger: true, disabled: locked, onSelect: () => actions.onDeleteNodes([node.id]) },
    ];
  }

  // 2) UML shapes
  if (node.kind.startsWith("uml.")) {
    const uml = node as UmlNode;
    const tfId = uml.data.targetFrameId;
    const tf = tfId ? actions.frames.find((f) => f.id === tfId) : undefined;
    const drillEntries: ContextMenuEntry[] = [
      ...(actions.onOpenPeek
        ? [
            {
              kind: "item" as const,
              id: "uml-peek",
              label: "Quick Peek Internals",
              icon: <Eye size={13} />,
              onSelect: () => {
                const el = document.querySelector(`[data-testid="uml-node-${uml.id}"]`) as HTMLElement | null;
                const rect = el?.getBoundingClientRect() ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 160, 80);
                actions.onOpenPeek?.(uml.id, rect);
              },
            },
          ]
        : []),
      ...(tf && actions.onDrillDown
        ? [
            {
              kind: "item" as const,
              id: "uml-drill-jump",
              label: `Zoom into Frame ${String(tf.data.order + 1).padStart(2, "0")} ↗`,
              icon: <Maximize2 size={13} />,
              onSelect: () => actions.onDrillDown?.(uml.id, tf.id),
            },
          ]
        : []),
      ...(!tf && !locked && actions.onCreateDetailFrame
        ? [
            {
              kind: "item" as const,
              id: "uml-drill-create",
              label: "Create & Link Detail Frame",
              icon: <Plus size={13} />,
              onSelect: () => actions.onCreateDetailFrame?.(uml.id),
            },
          ]
        : []),
      ...(tf && !locked && actions.onUnlinkDetailFrame
        ? [
            {
              kind: "item" as const,
              id: "uml-drill-unlink",
              label: "Unlink Detail Frame",
              icon: <Eraser size={13} />,
              onSelect: () => actions.onUnlinkDetailFrame?.(uml.id),
            },
          ]
        : []),
    ];
    return [
      { kind: "header", label: `${uml.kind.toUpperCase()} · ${uml.data.title}` },
      ...(drillEntries.length > 0 ? [...drillEntries, { kind: "separator" as const }] : []),
      {
        kind: "item",
        id: "uml-convert",
        label: "Convert Shape",
        icon: <Box size={13} />,
        disabled: locked,
        submenu: (
          [
            { kind: "uml.service", label: "Service", Icon: Box },
            { kind: "uml.decision", label: "Decision", Icon: GitBranch },
            { kind: "uml.database", label: "Database", Icon: Database },
            { kind: "uml.actor", label: "Actor", Icon: User },
          ] as const
        ).map(({ kind, label, Icon }) => ({
          kind: "item" as const,
          id: `uml-kind-${kind}`,
          label,
          icon: <Icon size={13} />,
          checked: uml.kind === kind,
          onSelect: () => actions.onConvertUmlKind(uml.id, kind),
        })),
      },
      {
        kind: "item",
        id: "uml-icon",
        label: `Logos & Symbols (${INFRA_ICON_OPTIONS.length})`,
        icon: <Sparkles size={13} />,
        disabled: locked,
        submenu: SYMBOL_CATEGORIES.map((cat) => ({
          kind: "item" as const,
          id: `uml-cat-${cat.key}`,
          label: cat.label,
          submenu: INFRA_ICON_OPTIONS.filter((o) => o.category === cat.key).map(
            ({ key, label, Icon, isLogo }) => ({
              kind: "item" as const,
              id: `uml-ico-${key}`,
              label,
              icon: isLogo ? <BrandLogoBadge logoKey={key} size={14} /> : <Icon size={13} />,
              checked: (uml.data.icon || "none") === key,
              onSelect: () => actions.onUpdateNodeData(uml.id, { icon: key as InfraIcon }),
            }),
          ),
        })),
      },
      {
        kind: "swatches",
        label: "Accent",
        options: FORMAL_ACCENTS.map((hex) => ({
          key: hex,
          title: hex,
          color: hex,
          active: uml.data.accentColor.toUpperCase() === hex,
          onSelect: () => {
            if (!locked) actions.onUpdateNodeData(uml.id, { accentColor: hex });
          },
        })),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 3) Structured Card
  if (node.kind === "card") {
    const tfId = node.data.targetFrameId;
    const tf = tfId ? actions.frames.find((f) => f.id === tfId) : undefined;
    const cardDrillEntries: ContextMenuEntry[] = [
      ...(actions.onOpenPeek
        ? [
            {
              kind: "item" as const,
              id: "card-peek",
              label: "Quick Peek Internals",
              icon: <Eye size={13} />,
              onSelect: () => {
                const el = document.querySelector(`[data-testid="card-node-${node.id}"]`) as HTMLElement | null;
                const rect = el?.getBoundingClientRect() ?? new DOMRect(window.innerWidth / 2, window.innerHeight / 2, 200, 120);
                actions.onOpenPeek?.(node.id, rect);
              },
            },
          ]
        : []),
      ...(tf && actions.onDrillDown
        ? [
            {
              kind: "item" as const,
              id: "card-drill-jump",
              label: `Zoom into Frame ${String(tf.data.order + 1).padStart(2, "0")} ↗`,
              icon: <Maximize2 size={13} />,
              onSelect: () => actions.onDrillDown?.(node.id, tf.id),
            },
          ]
        : []),
      ...(!tf && !locked && actions.onCreateDetailFrame
        ? [
            {
              kind: "item" as const,
              id: "card-drill-create",
              label: "Create & Link Detail Frame",
              icon: <Plus size={13} />,
              onSelect: () => actions.onCreateDetailFrame?.(node.id),
            },
          ]
        : []),
      ...(tf && !locked && actions.onUnlinkDetailFrame
        ? [
            {
              kind: "item" as const,
              id: "card-drill-unlink",
              label: "Unlink Detail Frame",
              icon: <Eraser size={13} />,
              onSelect: () => actions.onUnlinkDetailFrame?.(node.id),
            },
          ]
        : []),
    ];
    return [
      { kind: "header", label: `Card · ${node.data.title}` },
      ...(cardDrillEntries.length > 0 ? [...cardDrillEntries, { kind: "separator" as const }] : []),
      {
        kind: "item",
        id: "card-status",
        label: "Set Status",
        icon: <CheckSquare size={13} />,
        disabled: locked,
        submenu: CARD_STATUSES.map((st) => ({
          kind: "item" as const,
          id: `card-st-${st.value}`,
          label: st.label,
          checked: (node.data.status || "note") === st.value,
          onSelect: () => actions.onUpdateNodeData(node.id, { status: st.value }),
        })),
      },
      {
        kind: "item",
        id: "card-to-sticky",
        label: "Convert to Sticky Note",
        icon: <StickyNote size={13} />,
        disabled: locked,
        onSelect: () => actions.onConvertCardToSticky(node.id),
      },
      {
        kind: "item",
        id: "card-copy-md",
        label: "Copy as Markdown",
        icon: <FileCode2 size={13} />,
        onSelect: () =>
          actions.onCopyText(
            `### ${node.data.title}\n\n${node.data.body || ""}`.trim(),
            "Copied card Markdown",
          ),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 4) Sticky Note
  if (node.kind === "sticky") {
    return [
      { kind: "header", label: `Sticky · ${(node.data.text || "empty").slice(0, 22)}` },
      {
        kind: "swatches",
        label: "Tone",
        options: (Object.keys(STICKY_TONES) as StickyTone[]).map((tone) => ({
          key: tone,
          title: tone,
          color: STICKY_TONES[tone].bar,
          active: node.data.tone === tone,
          onSelect: () => {
            if (!locked) actions.onUpdateNodeData(node.id, { tone });
          },
        })),
      },
      {
        kind: "item",
        id: "sticky-to-card",
        label: "Convert to Structured Card",
        icon: <FileText size={13} />,
        disabled: locked,
        onSelect: () => actions.onConvertStickyToCard(node.id),
      },
      ...(actions.kanbanNodes.length > 0
        ? [
            {
              kind: "item" as const,
              id: "sticky-to-kanban",
              label: "Promote to Kanban",
              icon: <Columns3 size={13} />,
              disabled: locked,
              submenu: makePromoteToKanbanSubmenu(node.id, actions),
            },
          ]
        : []),
      ...(node.parentId
        ? [
            {
              kind: "item" as const,
              id: "sticky-cluster",
              label: "Cluster Frame Stickies",
              icon: <Sparkles size={13} />,
              disabled: locked,
              onSelect: () => actions.onClusterStickies(node.parentId!),
            },
          ]
        : []),
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 5) Checklist
  if (node.kind === "checklist") {
    const items = node.data.items;
    const doneCount = items.filter((i) => i.done).length;
    return [
      { kind: "header", label: `Checklist · ${node.data.title} (${doneCount}/${items.length})` },
      {
        kind: "item",
        id: "chk-add",
        label: "Add Item",
        icon: <Plus size={13} />,
        disabled: locked || items.length >= 200,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            items: [...items, { id: actions.makeId("chk"), text: "New task", done: false }],
          }),
      },
      {
        kind: "item",
        id: "chk-all-done",
        label: "Check All",
        icon: <CheckCheck size={13} />,
        disabled: locked || items.length === 0 || doneCount === items.length,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            items: items.map((i) => ({ ...i, done: true })),
          }),
      },
      {
        kind: "item",
        id: "chk-uncheck",
        label: "Uncheck All",
        icon: <CheckSquare size={13} />,
        disabled: locked || doneCount === 0,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            items: items.map((i) => ({ ...i, done: false })),
          }),
      },
      {
        kind: "item",
        id: "chk-clear-done",
        label: `Clear Completed (${doneCount})`,
        icon: <Eraser size={13} />,
        disabled: locked || doneCount === 0,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            items: items.filter((i) => !i.done),
          }),
      },
      {
        kind: "item",
        id: "chk-md",
        label: "Copy as Markdown",
        icon: <FileCode2 size={13} />,
        onSelect: () => actions.onCopySerialized(node, "md"),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 6) Mini Kanban
  if (node.kind === "kanban") {
    return [
      { kind: "header", label: `Kanban · ${node.data.title}` },
      {
        kind: "item",
        id: "kb-add-col",
        label: "Add Column",
        icon: <Columns3 size={13} />,
        disabled: locked || node.data.columns.length >= 6,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            columns: [
              ...node.data.columns,
              {
                id: actions.makeId("col"),
                title: `Column ${node.data.columns.length + 1}`,
                items: [],
              },
            ],
          }),
      },
      {
        kind: "item",
        id: "kb-md",
        label: "Copy as Markdown",
        icon: <FileCode2 size={13} />,
        onSelect: () => actions.onCopySerialized(node, "md"),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 7) Editable Table
  if (node.kind === "table") {
    return [
      { kind: "header", label: `Table · ${node.data.title}` },
      {
        kind: "item",
        id: "tbl-add-row",
        label: "Add Row",
        icon: <Plus size={13} />,
        disabled: locked || node.data.rows.length >= MAX_TABLE_ROWS,
        onSelect: () =>
          actions.onTableMutate(node.id, {
            type: "insertRowBelow",
            rowIdx: node.data.rows.length - 1,
          }),
      },
      {
        kind: "item",
        id: "tbl-add-col",
        label: "Add Column",
        icon: <Columns3 size={13} />,
        disabled: locked || node.data.headers.length >= MAX_TABLE_COLS,
        onSelect: () =>
          actions.onTableMutate(node.id, {
            type: "insertColRight",
            colIdx: node.data.headers.length - 1,
          }),
      },
      { kind: "item", id: "tbl-csv-top", label: "Copy as CSV", icon: <FileSpreadsheet size={13} />, onSelect: () => actions.onCopySerialized(node, "csv") },
      { kind: "item", id: "tbl-md-top", label: "Copy as Markdown Table", icon: <FileCode2 size={13} />, onSelect: () => actions.onCopySerialized(node, "md") },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 8) Emoji Stamp
  if (node.kind === "emoji") {
    return [
      { kind: "header", label: `Emoji · ${node.data.emoji}` },
      {
        kind: "item",
        id: "em-swap",
        label: "Swap Reaction",
        icon: <Sparkles size={13} />,
        disabled: locked,
        submenu: ["🚀", "👍", "🔥", "🎉", "❤️", "✅", "⚠️", "🤔", "☕", "😂", "💡", "👑"].map((em) => ({
          kind: "item" as const,
          id: `em-${em}`,
          label: em,
          checked: node.data.emoji === em,
          onSelect: () => actions.onUpdateNodeData(node.id, { emoji: em }),
        })),
      },
      { kind: "item", id: "em-copy", label: "Copy Emoji", icon: <Copy size={13} />, onSelect: () => actions.onCopyText(node.data.emoji, `Copied ${node.data.emoji}`) },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 9) Media / GIF
  if (node.kind === "media") {
    return [
      { kind: "header", label: `${node.data.mimeType === "image/gif" ? "GIF" : "Image"} · ${node.data.caption || node.data.alt}` },
      {
        kind: "item",
        id: "med-fit-contain",
        label: "Fit: Contain (no crop)",
        checked: (node.data.fit || "contain") === "contain",
        disabled: locked,
        onSelect: () => actions.onUpdateNodeData(node.id, { fit: "contain" }),
      },
      {
        kind: "item",
        id: "med-fit-cover",
        label: "Fit: Cover (fill frame)",
        checked: node.data.fit === "cover",
        disabled: locked,
        onSelect: () => actions.onUpdateNodeData(node.id, { fit: "cover" }),
      },
      ...(!node.data.src.startsWith("data:")
        ? [{ kind: "item" as const, id: "med-copy-url", label: "Copy Image URL", icon: <Link2 size={13} />, onSelect: () => actions.onCopyText(node.data.src, "Copied image URL") }]
        : []),
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 10) Code Block
  if (node.kind === "code") {
    return [
      { kind: "header", label: `Code · ${node.data.title}` },
      { kind: "item", id: "code-copy", label: "Copy Code", icon: <Copy size={13} />, onSelect: () => actions.onCopyText(node.data.code, "Copied code snippet") },
      {
        kind: "item",
        id: "code-lang",
        label: "Language",
        icon: <Code2 size={13} />,
        disabled: locked,
        submenu: (["ts", "js", "py", "go", "rust", "sql", "json", "yaml", "bash", "text"] as const).map((lang) => ({
          kind: "item" as const,
          id: `code-l-${lang}`,
          label: lang.toUpperCase(),
          checked: node.data.language === lang,
          onSelect: () => actions.onUpdateNodeData(node.id, { language: lang }),
        })),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 11) Callout / ADR
  if (node.kind === "callout") {
    return [
      { kind: "header", label: `Callout · ${node.data.title}` },
      {
        kind: "item",
        id: "call-tone",
        label: "Tone",
        disabled: locked,
        submenu: (["info", "tip", "warning", "danger", "note"] as const).map((tone) => ({
          kind: "item" as const,
          id: `call-t-${tone}`,
          label: tone.toUpperCase(),
          checked: node.data.tone === tone,
          onSelect: () => actions.onUpdateNodeData(node.id, { tone }),
        })),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 12) Section / Zone
  if (node.kind === "section") {
    return [
      { kind: "header", label: `Zone · ${node.data.label}` },
      {
        kind: "swatches",
        label: "Tint",
        options: [
          { key: "blue", title: "Blue (VPC)", color: "#EFF6FF", border: "#93C5FD" },
          { key: "green", title: "Green (Public)", color: "#ECFDF5", border: "#6EE7B7" },
          { key: "amber", title: "Amber (DMZ)", color: "#FFFBEB", border: "#FCD34D" },
          { key: "rose", title: "Rose (Restricted)", color: "#FFF1F2", border: "#FDA4AF" },
          { key: "slate", title: "Slate (Neutral)", color: "#F1F5F9", border: "#94A3B8" },
        ].map((z) => ({
          key: z.key,
          title: z.title,
          color: z.border,
          active: node.data.tint.toUpperCase() === z.color,
          onSelect: () => {
            if (!locked) actions.onUpdateNodeData(node.id, { tint: z.color, borderColor: z.border });
          },
        })),
      },
      {
        kind: "item",
        id: "sec-dash",
        label: node.data.dashed ? "Switch to Solid Border" : "Switch to Dashed Border",
        disabled: locked,
        onSelect: () => actions.onUpdateNodeData(node.id, { dashed: !node.data.dashed }),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13) Timeline
  if (node.kind === "timeline") {
    return [
      { kind: "header", label: `Timeline · ${node.data.title}` },
      {
        kind: "item",
        id: "tl-add",
        label: "Add Milestone",
        icon: <Plus size={13} />,
        disabled: locked || node.data.milestones.length >= 12,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            milestones: [
              ...node.data.milestones,
              { id: actions.makeId("ms"), title: "Milestone", date: `W${node.data.milestones.length + 1}`, status: "planned" },
            ],
          }),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13b) Interactive HTML Widget
  if (node.kind === "html.widget") {
    return [
      { kind: "header", label: `HTML Widget · ${node.data.title}` },
      {
        kind: "item",
        id: "html-preset-menu",
        label: "Switch Interactive Preset",
        icon: <PlaySquare size={13} />,
        disabled: locked,
        submenu: HTML_WIDGET_PRESETS.map((p) => ({
          kind: "item",
          id: `html-preset-${p.id}`,
          label: `${p.label} (${p.badge})`,
          onSelect: () =>
            actions.onUpdateNodeData(node.id, {
              preset: p.id,
              title: p.label,
              description: p.description,
              html: p.html,
            }),
        })),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13c) ADR Decision Card
  if (node.kind === "adr.card") {
    return [
      { kind: "header", label: `${node.data.adrNumber} · ${node.data.title}` },
      {
        kind: "item",
        id: "adr-status-menu",
        label: "Set ADR Status",
        icon: <FileText size={13} />,
        disabled: locked,
        submenu: (["proposed", "accepted", "deprecated", "superseded"] as const).map((status) => ({
          kind: "item",
          id: `adr-st-${status}`,
          label: status.charAt(0).toUpperCase() + status.slice(1),
          checked: node.data.status === status,
          onSelect: () => actions.onUpdateNodeData(node.id, { status }),
        })),
      },
      {
        kind: "item",
        id: "adr-copy-md",
        label: "Copy ADR Markdown",
        icon: <Copy size={13} />,
        onSelect: () => {
          navigator.clipboard?.writeText(formatAdrMarkdown(node.data)).catch(() => {});
        },
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13d) Evidence & Metric Gate
  if (node.kind === "evidence.card") {
    return [
      { kind: "header", label: `Evidence · ${node.data.title}` },
      {
        kind: "item",
        id: "ev-claim-menu",
        label: "Set Claim Kind",
        icon: <Scale size={13} />,
        disabled: locked,
        submenu: (["observed_fact", "hypothesis", "synthetic_example", "unknown"] as const).map((claimKind) => ({
          kind: "item",
          id: `ev-claim-${claimKind}`,
          label: claimKind.replace(/_/g, " "),
          checked: node.data.claimKind === claimKind,
          onSelect: () => actions.onUpdateNodeData(node.id, { claimKind }),
        })),
      },
      {
        kind: "item",
        id: "ev-gate-menu",
        label: "Set Gate Decision",
        icon: <CheckCheck size={13} />,
        disabled: locked,
        submenu: (["pending", "continue", "stop", "defer", "revise"] as const).map((gate) => ({
          kind: "item",
          id: `ev-gate-${gate}`,
          label: gate.charAt(0).toUpperCase() + gate.slice(1),
          checked: node.data.gate === gate,
          onSelect: () => actions.onUpdateNodeData(node.id, { gate }),
        })),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13e) ER Data Entity
  if (node.kind === "er.entity") {
    return [
      { kind: "header", label: `ER Table · ${node.data.title}` },
      {
        kind: "item",
        id: "er-add-column",
        label: "Add Column",
        icon: <Plus size={13} />,
        disabled: locked,
        onSelect: () =>
          actions.onUpdateNodeData(node.id, {
            columns: [
              ...node.data.columns,
              {
                id: `col_${Math.random().toString(36).slice(2, 8)}`,
                name: `col_${node.data.columns.length + 1}`,
                dataType: "text",
                pk: false,
                fk: false,
                unique: false,
                nullable: true,
                indexed: false,
              },
            ],
          }),
      },
      {
        kind: "item",
        id: "er-copy-ddl",
        label: "Copy SQL DDL",
        icon: <Copy size={13} />,
        onSelect: () => {
          navigator.clipboard?.writeText(formatErSqlDdl(node.data)).catch(() => {});
        },
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13f) Sequence Diagram
  if (node.kind === "diagram.sequence") {
    return [
      { kind: "header", label: `Sequence · ${node.data.title}` },
      {
        kind: "item",
        id: "seq-copy-mmd",
        label: "Copy Mermaid sequenceDiagram",
        icon: <Copy size={13} />,
        onSelect: () => {
          navigator.clipboard?.writeText(formatSequenceMermaid(node.data)).catch(() => {});
        },
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13g) State Diagram
  if (node.kind === "diagram.state") {
    return [
      { kind: "header", label: `State · ${node.data.title}` },
      {
        kind: "item",
        id: "state-copy-mmd",
        label: "Copy Mermaid stateDiagram-v2",
        icon: <Copy size={13} />,
        onSelect: () => {
          navigator.clipboard?.writeText(formatStateMermaid(node.data)).catch(() => {});
        },
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 13h) Animation Shot
  if (node.kind === "animation.shot") {
    return [
      { kind: "header", label: `${node.data.shotCode} · ${node.data.title}` },
      {
        kind: "item",
        id: "shot-status-menu",
        label: "Set Shot Status",
        icon: <Film size={13} />,
        disabled: locked,
        submenu: (["idea", "board", "animatic", "rendered", "approved"] as const).map((status) => ({
          kind: "item",
          id: `shot-st-${status}`,
          label: status.charAt(0).toUpperCase() + status.slice(1),
          checked: node.data.status === status,
          onSelect: () => actions.onUpdateNodeData(node.id, { status }),
        })),
      },
      {
        kind: "item",
        id: "shot-ratio-menu",
        label: "Set Aspect Ratio",
        icon: <Crop size={13} />,
        disabled: locked,
        submenu: (["16:9", "9:16", "1:1", "4:3"] as const).map((aspectRatio) => ({
          kind: "item",
          id: `shot-ratio-${aspectRatio}`,
          label: aspectRatio,
          checked: node.data.aspectRatio === aspectRatio,
          onSelect: () => actions.onUpdateNodeData(node.id, { aspectRatio }),
        })),
      },
      ...makeSharedNodeTail(node, locked, actions),
    ];
  }

  // 14) Markdown Doc
  return [
    { kind: "header", label: `Markdown · ${node.data.title}` },
    {
      kind: "item",
      id: "md-edit",
      label: "Edit Markdown",
      icon: <Pencil size={13} />,
      disabled: locked,
      onSelect: () => actions.onSetMarkdownMode(node.id, "edit"),
    },
    {
      kind: "item",
      id: "md-preview",
      label: "Preview Rendered",
      icon: <Eye size={13} />,
      onSelect: () => actions.onSetMarkdownMode(node.id, "preview"),
    },
    {
      kind: "item",
      id: "md-copy",
      label: "Copy Raw Markdown",
      icon: <FileCode2 size={13} />,
      onSelect: () => actions.onCopySerialized(node, "md"),
    },
    {
      kind: "item",
      id: "md-spec",
      label: "Open Full Spec View",
      icon: <BookOpen size={13} />,
      onSelect: actions.onOpenSpecView,
    },
    ...makeSharedNodeTail(node, locked, actions),
  ];
}
