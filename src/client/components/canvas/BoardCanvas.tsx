import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeTypes,
  type Node,
  type NodeChange,
  type NodeTypes,
} from "@xyflow/react";
import {
  AlertTriangle,
  ArrowUpRight,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowLeftRight,
  ArrowRight,
  Box,
  CalendarRange,
  CheckSquare,
  Cloud,
  Code2,
  Columns3,
  Copy,
  Database,
  FileCode2,
  FileText,
  Film,
  Frame,
  GitBranch,
  GitPullRequest,
  Hand,
  History,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Lock,
  MessageSquare,
  MousePointer2,
  PlaySquare,
  Plus,
  Scale,
  Shapes,
  Smile,
  StickyNote,
  Table2,
  Trash2,
  User,
} from "lucide-react";
import {
  addEdge as cmdAddEdge,
  addNode as cmdAddNode,
  alignNodes as cmdAlignNodes,
  branchNodeOnSide as cmdBranchNodeOnSide,
  changeNodeZOrder as cmdChangeNodeZOrder,
  clusterStickiesByColor as cmdClusterStickiesByColor,
  convertCardToSticky as cmdConvertCardToSticky,
  convertStickyToCard as cmdConvertStickyToCard,
  convertUmlKind as cmdConvertUmlKind,
  createDetailFrameForNode as cmdCreateDetailFrameForNode,
  deleteEdge as cmdDeleteEdge,
  deleteNode as cmdDeleteNode,
  distributeNodes as cmdDistributeNodes,
  duplicateNodes as cmdDuplicateNodes,
  extractKanbanCardToSticky as cmdExtractKanbanCardToSticky,
  insertNodeOnEdge as cmdInsertNodeOnEdge,
  isNodeLocked,
  moveNode as cmdMoveNode,
  promoteStickyToKanban as cmdPromoteStickyToKanban,
  reparentNode as cmdReparentNode,
  resizeNode as cmdResizeNode,
  reverseEdge as cmdReverseEdge,
  serializeChecklistMarkdown,
  serializeKanbanMarkdown,
  serializeTableCsv,
  serializeTableMarkdown,
  setNodeLocked as cmdSetNodeLocked,
  spawnSiblingNode as cmdSpawnSiblingNode,
  tableMutate as cmdTableMutate,
  updateEdge as cmdUpdateEdge,
  updateNodeData as cmdUpdateNodeData,
  wrapSelectionInFrame as cmdWrapSelectionInFrame,
  type AlignAxis,
  type TableMutation,
  type ZOrderAction,
} from "../../../shared/commands.js";
import {
  findFrameAtPoint,
  getNodeCenterWorld,
  getWorldPosition,
  indexNodes,
  sortFramesFirst,
} from "../../../shared/coordinates.js";
import { toFrameboardFilename } from "../../../shared/fileFormat.js";
import {
  CLOUD_PROVIDER_BY_ID,
  type CloudServiceEntry,
} from "../../../shared/cloudCatalog.js";
import {
  ARROWHEAD_OPTIONS,
  EDGE_COLORS,
  EDGE_ROUTING_OPTIONS,
  resolveEdgeStrokeStyle,
} from "../../../shared/arrowStyles.js";
import { tidyFrame, type LayoutMode } from "../../../shared/layout.js";
import {
  FRAME_HEADER_HEIGHT,
  isSafeVideoSrc,
  type ArrowHead,
  type BoardNode,
  type CardNode,
  type CardStatus,
  type ChecklistNode,
  type ConnectorEdge,
  type EdgeRouting,
  type EdgeStrokeStyle,
  type BoardLens,
  type FrameNode,
  type InfraIcon,
  type KanbanNode,
  type NodeKind,
  type PortId,
  type StickyTone,
  type TableNode,
  type TimerState,
  type UmlNode,
} from "../../../shared/schema.js";
import {
  getRoleLensMeta,
  getSpecTemplatesForLens,
  lintBoard,
  resolveBoardLens,
  type LintQuickFix,
} from "../../../shared/boardLint.js";
import { computeProposalVisualDiff } from "../../../shared/proposalDiff.js";
import { HTML_WIDGET_PRESETS } from "../../../shared/htmlWidgetPresets.js";
import {
  buildObstacleRects,
  pickBestPorts,
  portAnchor,
  routeObstacleAvoidingEdge,
  type LabelRect,
  type RoutedEdgeResult,
} from "../../../shared/edgeRouter.js";
import {
  exportFrameAsPdf,
  exportFrameAsPng,
  exportFrameAsSvg,
} from "../../export/frameExporter.js";
import { useBoardStore } from "../../store/useBoardStore.js";
import { ContextMenu } from "../chrome/ContextMenu.js";
import {
  buildContextMenuEntries,
  type ContextMenuTarget,
} from "../chrome/buildContextMenu.js";
import { DrawioMenubar } from "../chrome/DrawioMenubar.js";
import { DrilldownBreadcrumb, type DrillCrumb } from "../chrome/DrilldownBreadcrumb.js";
import { LintPopover } from "../chrome/LintPopover.js";
import { NodePeekPopover } from "../chrome/NodePeekPopover.js";
import type { ProposalItem } from "../chrome/ProposalDrawer.js";
import { SearchModal } from "../chrome/SearchModal.js";
import { ShortcutsModal } from "../chrome/ShortcutsModal.js";
import { usePresence, type BoardLiveEvent } from "../../hooks/usePresence.js";
import { RemoteCursors } from "./RemoteCursors.js";

const BranchModal = lazy(() =>
  import("../chrome/BranchModal.js").then((m) => ({ default: m.BranchModal })),
);

const SpecDocView = lazy(() =>
  import("../chrome/SpecDocView.js").then((m) => ({ default: m.SpecDocView })),
);
const HistoryDrawer = lazy(() =>
  import("../chrome/HistoryDrawer.js").then((m) => ({ default: m.HistoryDrawer })),
);
const ProposalDrawer = lazy(() =>
  import("../chrome/ProposalDrawer.js").then((m) => ({ default: m.ProposalDrawer })),
);
const IntegrationsModal = lazy(() =>
  import("../chrome/IntegrationsModal.js").then((m) => ({ default: m.IntegrationsModal })),
);
import {
  EmojiMediaPopover,
  fileToMediaPayload,
} from "../chrome/EmojiMediaPopover.js";
import { CloudServicePicker } from "../chrome/CloudServicePicker.js";
import { EdgeStyleBar } from "../chrome/EdgeStyleBar.js";
import { SmartConnectPopover } from "../chrome/SmartConnectPopover.js";
import { InsideItemsInput, UmlInspectorSection } from "../chrome/UmlInspectorSection.js";
import { WorkshopDrawer, type WorkshopSubTab } from "../chrome/WorkshopDrawer.js";
import { ZoomBar } from "../chrome/ZoomBar.js";
import { AlignmentGuides, type GuideLines } from "./AlignmentGuides.js";
import { ConnectorEdgeComponent } from "../edges/ConnectorEdge.js";
import { ConnectorMarkerDefs } from "../edges/ConnectorMarkerDefs.js";
import { CalloutNodeComponent, CALLOUT_TONES } from "../nodes/CalloutNode.js";
import { CardNodeComponent } from "../nodes/CardNode.js";
import type { FrameReferenceMeta } from "../nodes/FrameNode.js";
import type { DrillTargetMeta } from "../nodes/UmlNode.js";
import { ChecklistNodeComponent } from "../nodes/ChecklistNode.js";
import { CodeNodeComponent } from "../nodes/CodeNode.js";
import { EmojiNodeComponent } from "../nodes/EmojiNode.js";
import { FrameNodeComponent } from "../nodes/FrameNode.js";
import type { BranchHandlers } from "../nodes/GhostBranchButtons.js";
import { KanbanNodeComponent } from "../nodes/KanbanNode.js";
import { MarkdownDocNodeComponent } from "../nodes/MarkdownDocNode.js";
import { MediaNodeComponent } from "../nodes/MediaNode.js";
import { SectionNodeComponent } from "../nodes/SectionNode.js";
import { TimelineNodeComponent } from "../nodes/TimelineNode.js";
import { HtmlWidgetNodeComponent } from "../nodes/HtmlWidgetNode.js";
import { AdrCardNodeComponent } from "../nodes/AdrCardNode.js";
import { EvidenceCardNodeComponent } from "../nodes/EvidenceCardNode.js";
import { ErEntityNodeComponent } from "../nodes/ErEntityNode.js";
import { SequenceDiagramNodeComponent } from "../nodes/SequenceDiagramNode.js";
import { StateDiagramNodeComponent } from "../nodes/StateDiagramNode.js";
import { AnimationShotNodeComponent } from "../nodes/AnimationShotNode.js";
import {
  FORMAL_ACCENTS,
  NODE_REGISTRY,
  STICKY_TONES,
  generateId,
} from "../nodes/registry.js";

const INSPECTOR_TITLES: Record<string, string> = {
  frame: "Frame",
  "uml.service": "Service",
  "uml.database": "Database",
  "uml.decision": "Decision",
  "uml.actor": "Actor",
  card: "Card",
  sticky: "Sticky Note",
  checklist: "Checklist",
  kanban: "Mini Kanban",
  table: "Table",
  "doc.markdown": "Markdown Doc",
  code: "Code Block",
  callout: "Callout / ADR",
  section: "Service Group / Zone",
  timeline: "Timeline",
  "html.widget": "Interactive HTML",
  "adr.card": "ADR Decision Card",
  "evidence.card": "Evidence & Metric Gate",
  "er.entity": "ER Data Entity",
  "diagram.sequence": "Sequence Stepper",
  "diagram.state": "State Machine Stepper",
  "animation.shot": "Storyboard Shot",
  emoji: "Emoji Stamp",
  media: "GIF / Image",
};
import { StickyNodeComponent } from "../nodes/StickyNode.js";
import { TableNodeComponent } from "../nodes/TableNode.js";
import { UmlNodeComponent } from "../nodes/UmlNode.js";

const nodeTypes: NodeTypes = {
  frame: FrameNodeComponent,
  "uml.service": UmlNodeComponent,
  "uml.decision": UmlNodeComponent,
  "uml.database": UmlNodeComponent,
  "uml.actor": UmlNodeComponent,
  card: CardNodeComponent,
  sticky: StickyNodeComponent,
  checklist: ChecklistNodeComponent,
  kanban: KanbanNodeComponent,
  table: TableNodeComponent,
  "doc.markdown": MarkdownDocNodeComponent,
  emoji: EmojiNodeComponent,
  media: MediaNodeComponent,
  code: CodeNodeComponent,
  callout: CalloutNodeComponent,
  section: SectionNodeComponent,
  timeline: TimelineNodeComponent,
  "html.widget": HtmlWidgetNodeComponent,
  "adr.card": AdrCardNodeComponent,
  "evidence.card": EvidenceCardNodeComponent,
  "er.entity": ErEntityNodeComponent,
  "diagram.sequence": SequenceDiagramNodeComponent,
  "diagram.state": StateDiagramNodeComponent,
  "animation.shot": AnimationShotNodeComponent,
};

const edgeTypes: EdgeTypes = {
  connector: ConnectorEdgeComponent,
};

const DRAG_MIME = "application/x-frameboard-node";

type DrawerTab = "frames" | "templates" | "history" | "proposals" | "workshop" | null;
type RailPopover = "sticky" | "shapes" | "cloud" | "components" | "emoji" | null;

function computeClipPath(
  node: BoardNode,
  nodesById: ReadonlyMap<string, BoardNode>,
  draggingNodeId: string | null,
): string | undefined {
  if (!node.parentId || node.id === draggingNodeId) return undefined;
  const parent = nodesById.get(node.parentId);
  if (!parent || parent.kind !== "frame" || !parent.data.clipContent) {
    return undefined;
  }
  const top = Math.max(0, FRAME_HEADER_HEIGHT - node.position.y);
  const left = Math.max(0, -node.position.x);
  const right = Math.max(0, node.position.x + node.size.width - parent.size.width);
  const bottom = Math.max(0, node.position.y + node.size.height - parent.size.height);
  if (top === 0 && left === 0 && right === 0 && bottom === 0) return undefined;
  return `inset(${top}px ${right}px ${bottom}px ${left}px)`;
}

function normalizePort(handleId: string | null | undefined, fallback: PortId): PortId {
  if (
    handleId === "top" ||
    handleId === "right" ||
    handleId === "bottom" ||
    handleId === "left"
  ) {
    return handleId;
  }
  return fallback;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface InnerProps {
  boardId: string;
  initialFrameId?: string;
  onBack: () => void;
  onOpenBoard: (id: string) => void;
  onOpenDocs?: (section?: string) => void;
}

function BoardWorkspaceInner({
  boardId,
  initialFrameId,
  onBack,
  onOpenBoard,
  onOpenDocs,
}: InnerProps) {
  const [activeBranch, setActiveBranch] = useState<string>(
    () => new URLSearchParams(window.location.search).get("branch") || "main",
  );
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const store = useBoardStore(boardId, activeBranch);
  const rf = useReactFlow();

  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dropTargetFrameId, setDropTargetFrameId] = useState<string | null>(null);
  const [livePositions, setLivePositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [liveSizes, setLiveSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const resizingIdsRef = useRef<Set<string>>(new Set());
  const livePositionsRef = useRef<Record<string, { x: number; y: number }>>({});
  livePositionsRef.current = livePositions;
  const [toast, setToast] = useState<string | null>(null);
  const [activeFrameId, setActiveFrameId] = useState<string | null>(
    initialFrameId ?? null,
  );
  const initialProposalId = useMemo(
    () => new URLSearchParams(window.location.search).get("proposal"),
    [],
  );
  // Default collapsed (Miro full-bleed canvas!) unless ?proposal= deep link is present.
  const [drawerTab, setDrawerTab] = useState<DrawerTab>(() =>
    initialProposalId ? "proposals" : null,
  );
  const [railPopover, setRailPopover] = useState<RailPopover>(null);
  const [toolMode, setToolMode] = useState<"select" | "pan">("select");
  const [lastStickyTone, setLastStickyTone] = useState<StickyTone>("amber");
  const [pendingProposals, setPendingProposals] = useState<number>(0);
  const [proposalRefreshKey, setProposalRefreshKey] = useState(0);
  const [previewProposal, setPreviewProposal] = useState<ProposalItem | null>(null);
  const [excludedOpIndices, setExcludedOpIndices] = useState<Set<number>>(() => new Set());
  const [diffSelectedId, setDiffSelectedId] = useState<string | null>(null);
  const [lintOpen, setLintOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [spacePanning, setSpacePanning] = useState(false);
  const [workshopSubTab, setWorkshopSubTab] = useState<WorkshopSubTab>("comments");
  const [guides, setGuides] = useState<GuideLines>({ vertical: [], horizontal: [] });
  const [presentingIndex, setPresentingIndex] = useState<number | null>(null);
  const [specMode, setSpecMode] = useState(false);
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const [targetKanbanId, setTargetKanbanId] = useState<string>("");
  const handleBoardEvent = useCallback((ev: BoardLiveEvent) => {
    if (ev.type === "proposal.created") {
      setProposalRefreshKey((k) => k + 1);
      setToast(`New AI PR from ${ev.actor || "agent"}: ${(ev.summary || "Proposal").slice(0, 72)}`);
    } else if (ev.type === "proposal.resolved") {
      setProposalRefreshKey((k) => k + 1);
    }
  }, []);
  const presence = usePresence(boardId, presentingIndex === null, handleBoardEvent);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    target: ContextMenuTarget;
  } | null>(null);
  const [mdModeMap, setMdModeMap] = useState<
    Record<string, { mode: "preview" | "edit"; seq: number }>
  >({});
  const [hasClipboard, setHasClipboard] = useState(false);
  const [branchPicker, setBranchPicker] = useState<{
    sourceId: string;
    side: PortId;
    x: number;
    y: number;
    dropWorldPos?: { x: number; y: number };
  } | null>(null);
  const [wireDrag, setWireDrag] = useState<{
    sourceId: string;
    side: PortId;
    sx: number;
    sy: number;
    cx: number;
    cy: number;
  } | null>(null);
  const [aimWire, setAimWire] = useState<{
    sourceId: string;
    side: PortId;
    sx: number;
    sy: number;
    cx: number;
    cy: number;
  } | null>(null);
  const defaultEdgeStyleRef = useRef<
    Partial<Omit<ConnectorEdge, "id" | "source" | "target" | "sourcePort" | "targetPort" | "label">>
  >({
    style: "orthogonal",
    arrowStart: "none",
    arrowEnd: "arrow",
    strokeStyle: "solid",
    strokeWidth: 2,
    color: "#475569",
    animated: false,
  });
  const readOnly = useMemo(
    () => new URLSearchParams(window.location.search).get("view") === "readonly",
    [],
  );

  // Server-authoritative timer state
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(300000);
  const focusedInitialRef = useRef(false);
  const clipboardRef = useRef<{
    nodes: BoardNode[];
    edges: ConnectorEdge[];
    origin: { x: number; y: number };
  } | null>(null);
  const altDragRef = useRef<{
    id: string;
    snapshot: BoardNode;
    altHeld: boolean;
  } | null>(null);

  const selectedNodeId = selectedNodeIds.length === 1 ? selectedNodeIds[0] : null;
  const presenting = presentingIndex !== null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const doc = store.doc;

  const frames = useMemo<FrameNode[]>(() => {
    if (!doc) return [];
    return (doc.nodes.filter((n) => n.kind === "frame") as FrameNode[]).sort(
      (a, b) => a.data.order - b.data.order,
    );
  }, [doc]);

  const nodesById = useMemo(
    () => (doc ? indexNodes(doc.nodes) : new Map<string, BoardNode>()),
    [doc],
  );

  const kanbanNodes = useMemo<KanbanNode[]>(
    () => (doc ? (doc.nodes.filter((n) => n.kind === "kanban") as KanbanNode[]) : []),
    [doc],
  );

  const openCommentsCount = useMemo(
    () => (doc?.comments ?? []).filter((c) => !c.resolved).length,
    [doc?.comments],
  );

  // Hybrid C4 Drill-Down & Node Quick-Peek state (Choice 1A)
  const [peekState, setPeekState] = useState<{ nodeId: string; anchorRect: DOMRect } | null>(null);
  const [drillStack, setDrillStack] = useState<DrillCrumb[]>([]);
  const [pulsingNodeId, setPulsingNodeId] = useState<string | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setPeekState(null);
    setDrillStack([]);
    setPulsingNodeId(null);
  }, [boardId]);

  const pulseNode = useCallback((nodeId: string) => {
    setPulsingNodeId(nodeId);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setPulsingNodeId((prev) => (prev === nodeId ? null : prev));
    }, 1500);
  }, []);

  const drillTargetByNodeId = useMemo(() => {
    const map = new Map<string, DrillTargetMeta>();
    if (!doc) return map;
    const frameById = new Map(frames.map((f) => [f.id, f]));
    const countByFrame = new Map<string, number>();
    for (const n of doc.nodes) {
      if (n.parentId && n.kind !== "frame" && n.kind !== "section") {
        countByFrame.set(n.parentId, (countByFrame.get(n.parentId) ?? 0) + 1);
      }
    }
    for (const n of doc.nodes) {
      if (!n.kind.startsWith("uml.") && n.kind !== "card") continue;
      const tfId = (n.data as { targetFrameId?: string }).targetFrameId;
      if (!tfId || tfId === n.parentId) continue;
      const tf = frameById.get(tfId);
      if (!tf) continue;
      map.set(n.id, {
        frameId: tf.id,
        orderLabel: String(tf.data.order + 1).padStart(2, "0"),
        title: tf.data.title,
        childCount: countByFrame.get(tf.id) ?? 0,
      });
    }
    return map;
  }, [doc, frames]);

  const connectedSidesByNodeId = useMemo(() => {
    const map = new Map<string, Set<PortId>>();
    for (const e of doc?.edges ?? []) {
      let s = map.get(e.source);
      if (!s) {
        s = new Set();
        map.set(e.source, s);
      }
      s.add(e.sourcePort);
      let t = map.get(e.target);
      if (!t) {
        t = new Set();
        map.set(e.target, t);
      }
      t.add(e.targetPort);
    }
    return map;
  }, [doc?.edges]);

  const referencedByFrameId = useMemo(() => {
    const map = new Map<string, FrameReferenceMeta[]>();
    if (!doc) return map;
    for (const n of doc.nodes) {
      if (!n.kind.startsWith("uml.") && n.kind !== "card") continue;
      const tfId = (n.data as { targetFrameId?: string }).targetFrameId;
      if (!tfId || tfId === n.parentId) continue;
      const list = map.get(tfId) ?? [];
      list.push({
        nodeId: n.id,
        nodeTitle: (n.data as { title?: string }).title ?? n.id,
        parentFrameId: n.parentId,
      });
      map.set(tfId, list);
    }
    return map;
  }, [doc]);

  const handleOpenPeek = useCallback((nodeId: string, anchorRect: DOMRect) => {
    setPeekState({ nodeId, anchorRect });
  }, []);

  const formatFrameLabel = (f: FrameNode) => {
    const t = f.data.title.trim();
    if (/^(?:Frame\s+)?\d{2}\s/.test(t)) return t;
    return `${String(f.data.order + 1).padStart(2, "0")} · ${t}`;
  };

  const handleDrillDown = useCallback(
    (sourceNodeId: string, targetFrameId: string, focusChildId?: string) => {
      const src = nodesById.get(sourceNodeId);
      const tf = nodesById.get(targetFrameId);
      if (!src || !tf || tf.kind !== "frame") return;
      const fromFrame = src.parentId ? (nodesById.get(src.parentId) as FrameNode | undefined) : undefined;
      const fromFrameLabel = fromFrame ? formatFrameLabel(fromFrame) : "Canvas";
      const toFrameLabel = formatFrameLabel(tf);
      const fromNodeTitle = (src.data as { title?: string }).title ?? src.id;

      setDrillStack((prev) => {
        const existingIdx = prev.findIndex((c) => c.toFrameId === tf.id);
        if (existingIdx >= 0) return prev.slice(0, existingIdx + 1);
        return [
          ...prev,
          {
            fromFrameId: fromFrame?.id,
            fromFrameTitle: fromFrameLabel,
            fromNodeId: src.id,
            fromNodeTitle,
            toFrameId: tf.id,
            toFrameTitle: toFrameLabel,
          },
        ];
      });
      setActiveFrameId(tf.id);
      setSelectedEdgeId(null);
      setSelectedNodeIds(focusChildId ? [focusChildId] : []);
      const url = new URL(window.location.href);
      url.searchParams.set("frame", tf.id);
      window.history.replaceState({}, "", url.toString());
      window.requestAnimationFrame(() => {
        void rf.fitView({ nodes: [{ id: focusChildId ?? tf.id }], padding: focusChildId ? 0.28 : 0.14, duration: 280 });
        if (focusChildId) pulseNode(focusChildId);
      });
    },
    [nodesById, pulseNode, rf],
  );

  const returnToCrumb = useCallback(
    (crumb: DrillCrumb) => {
      const targetId = crumb.fromFrameId ?? crumb.fromNodeId;
      setActiveFrameId(crumb.fromFrameId ?? null);
      setSelectedEdgeId(null);
      setSelectedNodeIds([crumb.fromNodeId]);
      const url = new URL(window.location.href);
      if (crumb.fromFrameId) url.searchParams.set("frame", crumb.fromFrameId);
      else url.searchParams.delete("frame");
      window.history.replaceState({}, "", url.toString());
      window.requestAnimationFrame(() => {
        void rf.fitView({ nodes: [{ id: targetId }], padding: 0.16, duration: 260 });
        pulseNode(crumb.fromNodeId);
      });
    },
    [pulseNode, rf],
  );

  const handleDrillBack = useCallback(() => {
    setDrillStack((prev) => {
      if (prev.length === 0) return prev;
      const top = prev[prev.length - 1]!;
      returnToCrumb(top);
      return prev.slice(0, -1);
    });
  }, [returnToCrumb]);

  const handleJumpToCrumb = useCallback(
    (index: number) => {
      setDrillStack((prev) => {
        const target = prev[index];
        if (!target) return prev;
        returnToCrumb(target);
        return prev.slice(0, index);
      });
    },
    [returnToCrumb],
  );

  const handleJumpToParentNode = useCallback(
    (nodeId: string, parentFrameId?: string) => {
      const fitId = parentFrameId ?? nodeId;
      setActiveFrameId(parentFrameId ?? null);
      setSelectedNodeIds([nodeId]);
      setSelectedEdgeId(null);
      window.requestAnimationFrame(() => {
        void rf.fitView({ nodes: [{ id: fitId }], padding: 0.16, duration: 260 });
        pulseNode(nodeId);
      });
    },
    [pulseNode, rf],
  );

  const handleCreateDetailFrame = useCallback(
    (sourceNodeId: string) => {
      if (!doc || readOnly) return;
      const res = cmdCreateDetailFrameForNode(doc, sourceNodeId);
      if (!res.ok || !res.createdFrameId) {
        if (!res.ok) showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      const src = nodesById.get(sourceNodeId);
      const newFrame = res.doc.nodes.find((n) => n.id === res.createdFrameId) as FrameNode | undefined;
      if (src && newFrame) {
        const fromFrame = src.parentId ? (nodesById.get(src.parentId) as FrameNode | undefined) : undefined;
        setDrillStack((prev) => [
          ...prev,
          {
            fromFrameId: fromFrame?.id,
            fromFrameTitle: fromFrame ? formatFrameLabel(fromFrame) : "Canvas",
            fromNodeId: src.id,
            fromNodeTitle: (src.data as { title?: string }).title ?? src.id,
            toFrameId: newFrame.id,
            toFrameTitle: formatFrameLabel(newFrame),
          },
        ]);
        setActiveFrameId(newFrame.id);
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        window.requestAnimationFrame(() => {
          void rf.fitView({ nodes: [{ id: newFrame.id }], padding: 0.14, duration: 280 });
        });
        showToast(`Created detail frame "${newFrame.data.title}"`);
      }
    },
    [doc, nodesById, readOnly, rf, showToast, store],
  );

  const handleUnlinkDetailFrame = useCallback(
    (sourceNodeId: string) => {
      if (!doc || readOnly) return;
      const res = cmdUpdateNodeData(doc, sourceNodeId, (node) => {
        const { targetFrameId: _old, ...restData } = node.data as Record<string, unknown>;
        return { ...node, data: restData } as BoardNode;
      });
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      showToast("Unlinked detail frame");
    },
    [doc, readOnly, showToast, store],
  );

  // Sync timer from server & tick locally against endsAt UTC.
  const syncTimer = useCallback(async () => {
    try {
      const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/timer`);
      if (!res.ok) return;
      const data = (await res.json()) as { timer: TimerState };
      setTimer(data.timer);
      setRemainingMs(data.timer.remainingMs);
    } catch {
      // Ignore transient poll errors.
    }
  }, [boardId]);

  useEffect(() => {
    void syncTimer();
  }, [syncTimer, store.version]);

  useEffect(() => {
    if (!timer?.running || !timer.endsAt) {
      setRemainingMs(timer?.remainingMs ?? 300000);
      return;
    }
    const endMs = new Date(timer.endsAt).getTime();
    const tick = () => setRemainingMs(Math.max(0, endMs - Date.now()));
    tick();
    const iv = window.setInterval(tick, 500);
    const poll = window.setInterval(() => void syncTimer(), 5000);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(poll);
    };
  }, [timer?.running, timer?.endsAt, timer?.remainingMs, syncTimer]);

  const handleTimerAction = useCallback(
    async (action: "start" | "pause" | "reset", durationMs?: number) => {
      try {
        const res = await fetch(`/api/boards/${encodeURIComponent(boardId)}/timer`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action, durationMs }),
        });
        const body = (await res.json().catch(() => ({}))) as {
          timer?: TimerState;
          version?: number;
          serverNow?: string;
          message?: string;
        };
        if (!res.ok || !body.timer) {
          showToast(body.message || "Timer update failed");
          return;
        }
        setTimer(body.timer);
        setRemainingMs(body.timer.remainingMs);
        // Zero-flash sync: updates version without setting loading=true or remounting drawers!
        if (activeBranch === "main" && typeof body.version === "number") {
          store.applyExternalVersion(body.version, body.serverNow, body.timer);
        }
      } catch {
        showToast("Network error updating timer");
      }
    },
    [activeBranch, boardId, showToast, store],
  );

  // Check pending AI proposal count on board load / version change.
  useEffect(() => {
    let active = true;
    fetch(`/api/boards/${encodeURIComponent(boardId)}/proposals?status=pending`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { proposals?: unknown[] } | null) => {
        if (active && data && Array.isArray(data.proposals)) {
          setPendingProposals(data.proposals.length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [boardId, store.version, proposalRefreshKey]);

  useEffect(() => {
    setPreviewProposal(null);
    setExcludedOpIndices(new Set());
    setDiffSelectedId(null);
  }, [activeBranch, boardId]);

  const handleSetPreviewProposal = useCallback((proposal: ProposalItem | null) => {
    setPreviewProposal(proposal);
    setExcludedOpIndices(new Set());
    setDiffSelectedId(null);
  }, []);

  const handleTogglePreviewOp = useCallback((opIdx: number) => {
    setExcludedOpIndices((prev) => {
      const next = new Set(prev);
      if (next.has(opIdx)) next.delete(opIdx);
      else next.add(opIdx);
      return next;
    });
  }, []);

  // Focus ?frame=<id> once loaded.
  useEffect(() => {
    if (!doc || focusedInitialRef.current || !initialFrameId) return;
    const frame = nodesById.get(initialFrameId);
    if (frame && frame.kind === "frame") {
      focusedInitialRef.current = true;
      window.setTimeout(() => {
        void rf.fitView({ nodes: [{ id: frame.id }], padding: 0.16, duration: 250 });
      }, 60);
    }
  }, [doc, initialFrameId, nodesById, rf]);

  const focusFramePreviewNodesRef = useRef<Map<string, BoardNode>>(new Map());

  const focusNode = useCallback(
    (nodeId: string, select = true) => {
      const node = nodesById.get(nodeId) ?? focusFramePreviewNodesRef.current.get(nodeId);
      if (!node) return;
      if (node.kind === "frame") {
        setActiveFrameId(node.id);
        setSelectedNodeIds(select ? [node.id] : []);
        const url = new URL(window.location.href);
        url.searchParams.set("frame", node.id);
        window.history.replaceState({}, "", url.toString());
      } else {
        setSelectedNodeIds(select ? [node.id] : []);
      }
      setSelectedEdgeId(null);
      window.requestAnimationFrame(() => {
        void rf.fitView({ nodes: [{ id: nodeId }], padding: 0.24, duration: 240 });
      });
    },
    [nodesById, rf],
  );

  const focusFrame = useCallback(
    (frameId: string) => focusNode(frameId, false),
    [focusNode],
  );

  // Presentation mode controller
  const startPresentation = useCallback(
    (startFrameId?: string) => {
      if (frames.length === 0) {
        showToast("Add at least one frame to present");
        return;
      }
      const startIdx = startFrameId
        ? Math.max(0, frames.findIndex((f) => f.id === startFrameId))
        : 0;
      setCtxMenu(null);
      setDrawerTab(null);
      setRailPopover(null);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setPresentingIndex(startIdx);
      window.requestAnimationFrame(() => {
        void rf.fitView({ nodes: [{ id: frames[startIdx].id }], padding: 0.08, duration: 260 });
      });
    },
    [frames, rf, showToast],
  );

  const goPresentSlide = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= frames.length) return;
      setPresentingIndex(nextIdx);
      void rf.fitView({ nodes: [{ id: frames[nextIdx].id }], padding: 0.08, duration: 260 });
    },
    [frames, rf],
  );

  const toggleDrawer = (tab: Exclude<DrawerTab, null>) => {
    setRailPopover(null);
    setDrawerTab((prev) => (prev === tab ? null : tab));
  };

  const handleUpdateNodeData = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      if (!doc || readOnly) return;
      const res = cmdUpdateNodeData(doc, id, (node) => ({
        ...node,
        data: { ...node.data, ...patch },
      } as BoardNode));
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (res.changed) store.commit(res.doc);
    },
    [doc, readOnly, showToast, store],
  );

  const handleToggleLock = useCallback(
    (id: string, locked: boolean) => {
      if (!doc || readOnly) return;
      const res = cmdSetNodeLocked(doc, id, locked);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (res.changed) {
        store.commit(res.doc);
        showToast(locked ? "Frame locked" : "Frame unlocked");
      }
    },
    [doc, readOnly, showToast, store],
  );

  const handleTidyFrame = useCallback(
    (frameId: string, mode: LayoutMode) => {
      if (!doc || readOnly) return;
      const res = tidyFrame(doc, frameId, mode);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (!res.changed) {
        showToast("Already tidy");
        return;
      }
      store.commit(res.doc);
      showToast(mode === "flow-lr" ? "Tidied frame (Flow L→R)" : "Tidied frame (Grid)");
    },
    [doc, readOnly, showToast, store],
  );

  const handleExportFrame = useCallback(
    async (frameId: string, format: "png" | "svg" | "pdf") => {
      if (!doc) return;
      try {
        if (format === "svg") {
          await exportFrameAsSvg(doc, frameId);
          showToast("Exported self-contained SVG");
        } else if (format === "png") {
          await exportFrameAsPng(doc, frameId);
          showToast("Exported frame PNG (2x)");
        } else {
          await exportFrameAsPdf(doc, frameId);
          showToast("Opened PDF print layout");
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Export failed");
      }
    },
    [doc, showToast],
  );

  const handleClusterStickies = useCallback(
    (frameId: string) => {
      if (!doc || readOnly) return;
      const res = cmdClusterStickiesByColor(doc, frameId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (!res.changed) {
        showToast("No sticky notes in this frame");
        return;
      }
      store.commit(res.doc);
      showToast("Clustered sticky notes by color");
    },
    [doc, readOnly, showToast, store],
  );

  const handlePromoteStickyToKanban = useCallback(
    (stickyId: string, kanbanId: string) => {
      if (!doc || readOnly) return;
      const res = cmdPromoteStickyToKanban(doc, stickyId, kanbanId, generateId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([kanbanId]);
      showToast("Promoted sticky to Mini Kanban");
    },
    [doc, readOnly, showToast, store],
  );

  const makeBranchTemplate = useCallback(
    (source: BoardNode) => {
      const targetKind: NodeKind =
        source.kind === "card"
          ? "card"
          : source.kind === "sticky"
            ? "sticky"
            : source.kind === "uml.decision"
              ? "uml.service"
              : source.kind.startsWith("uml.")
                ? source.kind
                : "card";
      const tmpl = NODE_REGISTRY[targetKind];
      return (id: string, pos: { x: number; y: number }) =>
        tmpl.create(id, pos, frames.length);
    },
    [frames.length],
  );

  const handleGhostBranch = useCallback(
    (sourceId: string, side: PortId) => {
      if (!doc || readOnly) return;
      const source = nodesById.get(sourceId);
      if (!source || source.kind === "frame") return;
      const res = cmdBranchNodeOnSide(
        doc,
        sourceId,
        side,
        makeBranchTemplate(source),
        generateId,
      );
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([res.createdNodeId]);
      setSelectedEdgeId(null);
      showToast(`Connected node (${side})`);
    },
    [doc, makeBranchTemplate, nodesById, readOnly, showToast, store],
  );

  const handleSpawnSibling = useCallback(
    (nodeId: string) => {
      if (!doc || readOnly) return;
      const node = nodesById.get(nodeId);
      if (!node || node.kind === "frame") return;
      const res = cmdSpawnSiblingNode(
        doc,
        nodeId,
        makeBranchTemplate(node),
        generateId,
      );
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([res.createdNodeId]);
      setSelectedEdgeId(null);
      showToast("Added sibling node below");
    },
    [doc, makeBranchTemplate, nodesById, readOnly, showToast, store],
  );

  const copyShareUrl = useCallback(
    async (mode: "edit" | "readonly") => {
      const url = new URL(`/boards/${encodeURIComponent(boardId)}`, window.location.origin);
      if (mode === "readonly") url.searchParams.set("view", "readonly");
      try {
        await navigator.clipboard.writeText(url.toString());
        showToast(
          mode === "readonly"
            ? "Copied read-only snapshot link"
            : "Copied editable board link",
        );
      } catch {
        showToast(url.toString());
      }
    },
    [boardId, showToast],
  );

  const handleUpdateEdge = useCallback(
    (id: string, patch: Partial<Omit<ConnectorEdge, "id" | "source" | "target">>) => {
      if (!doc || readOnly) return;
      // Remember last-used arrow styling (excluding label/ports) for subsequent arrows.
      const { label: _l, sourcePort: _sp, targetPort: _tp, ...styleKeys } = patch;
      if (Object.keys(styleKeys).length > 0) {
        defaultEdgeStyleRef.current = { ...defaultEdgeStyleRef.current, ...styleKeys };
      }
      const res = cmdUpdateEdge(doc, id, patch);
      if (!res.ok) return;
      if (res.changed) store.commit(res.doc);
    },
    [doc, readOnly, store],
  );

  const handleInsertNodeMidEdge = useCallback(
    (edgeId: string) => {
      if (!doc || readOnly) return;
      const res = cmdInsertNodeOnEdge(
        doc,
        edgeId,
        (id, pos) => NODE_REGISTRY["uml.service"].create(id, pos, frames.length),
        generateId,
      );
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([res.createdNodeId]);
      setSelectedEdgeId(null);
      showToast("Inserted block on connector");
    },
    [doc, frames.length, readOnly, showToast, store],
  );

  const handleApplyCloudServiceToNode = useCallback(
    (nodeId: string, svc: CloudServiceEntry) => {
      if (!doc || readOnly) return;
      const node = nodesById.get(nodeId);
      if (!node || !node.kind.startsWith("uml.")) return;
      const prov = CLOUD_PROVIDER_BY_ID[svc.provider];
      const currentTitle = (node.data as { title: string }).title;
      const isGeneric = /^(Service Node|SQLite Store|Condition\?|User \/ Team|Component title)$/i.test(
        currentTitle.trim(),
      );
      handleUpdateNodeData(nodeId, {
        icon: prov.logoKey,
        provider: svc.provider,
        serviceKey: svc.key,
        serviceLabel: svc.name,
        serviceCategory: svc.category,
        accentColor: prov.color,
        ...(isGeneric ? { title: svc.name, subtitle: svc.role } : {}),
      });
      showToast(`Set service: ${prov.shortName} · ${svc.name}`);
    },
    [doc, handleUpdateNodeData, nodesById, readOnly, showToast],
  );

  const handleInsertCloudService = useCallback(
    (svc: CloudServiceEntry, customWorldCenter?: { x: number; y: number }) => {
      if (!doc || readOnly) return;
      const prov = CLOUD_PROVIDER_BY_ID[svc.provider];
      const tmpl = NODE_REGISTRY[svc.suggestedKind];
      const vp = rf.getViewport();
      const canvasEl = document.querySelector(".react-flow") as HTMLElement | null;
      const cx = canvasEl ? canvasEl.clientWidth / 2 : 420;
      const cy = canvasEl ? canvasEl.clientHeight / 2 : 300;
      const worldCenter = customWorldCenter ?? {
        x: (cx - vp.x) / vp.zoom,
        y: (cy - vp.y) / vp.zoom,
      };
      const hit = findFrameAtPoint(worldCenter, doc.nodes);
      if (hit && hit.locked) {
        showToast(`Frame "${hit.data.title}" is locked`);
        return;
      }
      const w = tmpl.defaultSize.width;
      const h = tmpl.defaultSize.height;
      const id = generateId("n");
      const parentId = hit ? hit.id : undefined;
      let lx = parentId
        ? Math.round(worldCenter.x - hit!.position.x - w / 2)
        : Math.round(worldCenter.x - w / 2);
      let ly = parentId
        ? Math.max(FRAME_HEADER_HEIGHT + 16, Math.round(worldCenter.y - hit!.position.y - h / 2))
        : Math.round(worldCenter.y - h / 2);
      // Light collision avoidance if inserting via click
      if (!customWorldCenter && parentId) {
        const siblings = doc.nodes.filter((n) => n.parentId === parentId);
        const collides = (x: number, y: number) =>
          siblings.some(
            (s) =>
              x < s.position.x + s.size.width + 16 &&
              x + w + 16 > s.position.x &&
              y < s.position.y + s.size.height + 16 &&
              y + h + 16 > s.position.y,
          );
        if (collides(lx, ly)) {
          for (let step = 1; step < 8; step += 1) {
            if (!collides(lx, ly + step * (h + 24))) {
              ly += step * (h + 24);
              break;
            }
          }
        }
      }
      const node: BoardNode = {
        id,
        kind: svc.suggestedKind,
        parentId,
        position: { x: lx, y: ly },
        size: { width: w, height: h },
        data: {
          title: svc.name,
          subtitle: svc.role,
          accentColor: prov.color,
          icon: prov.logoKey as InfraIcon,
          provider: svc.provider,
          serviceKey: svc.key,
          serviceLabel: svc.name,
          serviceCategory: svc.category,
        },
      };
      const res = cmdAddNode(doc, node);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([id]);
      setRailPopover(null);
      showToast(`Added ${prov.shortName} · ${svc.name}`);
    },
    [doc, readOnly, rf, showToast, store],
  );

  const handleAlign = useCallback(
    (axis: AlignAxis) => {
      if (!doc || selectedNodeIds.length < 2) return;
      const res = cmdAlignNodes(doc, selectedNodeIds, axis);
      if (res.ok && res.changed) store.commit(res.doc);
    },
    [doc, selectedNodeIds, store],
  );

  const handleDistribute = useCallback(
    (dir: "horizontal" | "vertical") => {
      if (!doc || selectedNodeIds.length < 3) {
        showToast("Select 3+ items to distribute");
        return;
      }
      const res = cmdDistributeNodes(doc, selectedNodeIds, dir);
      if (res.ok && res.changed) store.commit(res.doc);
    },
    [doc, selectedNodeIds, showToast, store],
  );

  const handleDuplicateSelected = useCallback(() => {
    if (!doc || selectedNodeIds.length === 0) return;
    const res = cmdDuplicateNodes(doc, selectedNodeIds, generateId);
    if (!res.ok) {
      showToast(res.reason);
      return;
    }
    store.commit(res.doc);
    setSelectedNodeIds(res.createdIds);
    showToast(`Duplicated ${res.createdIds.length} item${res.createdIds.length > 1 ? "s" : ""}`);
  }, [doc, selectedNodeIds, showToast, store]);

  /**
   * Whimsical-style quick branching: creates a connected node 128px to the right
   * inside the same parent frame (if unlocked) without manually dragging handles.
   */
  const handleBranchRight = useCallback(
    (sourceId: string, kind: "uml.service" | "card" | "sticky") => {
      if (!doc) return;
      const source = nodesById.get(sourceId);
      if (!source || source.kind === "frame") return;
      if (source.parentId && nodesById.get(source.parentId)?.locked) {
        showToast("Parent frame is locked");
        return;
      }
      const tmpl = NODE_REGISTRY[kind];
      const newId = generateId("n");
      const nextNode = tmpl.create(
        newId,
        {
          x: Math.round(source.position.x + source.size.width + 128),
          y: Math.round(source.position.y + (source.size.height - tmpl.defaultSize.height) / 2),
        },
        frames.length,
      );
      const inserted = source.parentId ? { ...nextNode, parentId: source.parentId } : nextNode;
      const r1 = cmdAddNode(doc, inserted as BoardNode);
      if (!r1.ok) {
        showToast(r1.reason);
        return;
      }
      const r2 = cmdAddEdge(r1.doc, {
        id: generateId("e"),
        source: sourceId,
        sourcePort: "right",
        target: newId,
        targetPort: "left",
        style: "orthogonal",
        arrowEnd: "arrow",
      });
      if (!r2.ok) {
        showToast(r2.reason);
        return;
      }
      store.commit(r2.doc);
      setSelectedNodeIds([newId]);
      showToast(`Branched connected ${tmpl.label}`);
    },
    [doc, frames.length, nodesById, showToast, store],
  );

  /**
   * Converts a Sticky Note into a structured formal Card while preserving
   * ID, position, parent frame, and every attached connector.
   */
  const handleConvertStickyToCard = useCallback(
    (stickyId: string) => {
      if (!doc || readOnly) return;
      const res = cmdConvertStickyToCard(doc, stickyId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      showToast("Converted sticky to structured card");
    },
    [doc, readOnly, showToast, store],
  );

  const handleConvertCardToSticky = useCallback(
    (cardId: string) => {
      if (!doc || readOnly) return;
      const res = cmdConvertCardToSticky(doc, cardId, lastStickyTone);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      showToast("Converted card to sticky note");
    },
    [doc, lastStickyTone, readOnly, showToast, store],
  );

  const handleConvertUmlKind = useCallback(
    (nodeId: string, nextKind: UmlNode["kind"]) => {
      if (!doc || readOnly) return;
      const res = cmdConvertUmlKind(doc, nodeId, nextKind);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (res.changed) {
        store.commit(res.doc);
        showToast(`Converted shape to ${nextKind.replace("uml.", "")}`);
      }
    },
    [doc, readOnly, showToast, store],
  );

  const handleZOrder = useCallback(
    (nodeId: string, action: ZOrderAction) => {
      if (!doc || readOnly) return;
      const res = cmdChangeNodeZOrder(doc, nodeId, action);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (res.changed) {
        store.commit(res.doc);
        const labelMap: Record<ZOrderAction, string> = {
          front: "Brought to front",
          forward: "Brought forward",
          backward: "Sent backward",
          back: "Sent to back",
        };
        showToast(labelMap[action]);
      }
    },
    [doc, readOnly, showToast, store],
  );

  const handleReverseEdge = useCallback(
    (edgeId: string) => {
      if (!doc || readOnly) return;
      const res = cmdReverseEdge(doc, edgeId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      showToast("Reversed connector direction");
    },
    [doc, readOnly, showToast, store],
  );

  const handleDeleteEdgeById = useCallback(
    (edgeId: string) => {
      if (!doc || readOnly) return;
      const res = cmdDeleteEdge(doc, edgeId);
      if (res.ok && res.changed) {
        store.commit(res.doc);
        setSelectedEdgeId((prev) => (prev === edgeId ? null : prev));
      }
    },
    [doc, readOnly, store],
  );

  const handleDeleteNodeIds = useCallback(
    (ids: readonly string[]) => {
      if (!doc || readOnly || ids.length === 0) return;
      let nextDoc = doc;
      let deletedCount = 0;
      let detached = false;
      for (const id of ids) {
        const target = indexNodes(nextDoc.nodes).get(id);
        const res = cmdDeleteNode(nextDoc, id);
        if (!res.ok) {
          showToast(res.reason);
          continue;
        }
        nextDoc = res.doc;
        deletedCount += 1;
        if (target?.kind === "frame") detached = true;
      }
      if (deletedCount > 0) {
        store.commit(nextDoc);
        setSelectedNodeIds((prev) => prev.filter((id) => !ids.includes(id)));
        if (detached) showToast("Frame deleted; child nodes detached to canvas");
      }
    },
    [doc, readOnly, showToast, store],
  );

  const handleDuplicateIds = useCallback(
    (ids: readonly string[]) => {
      if (!doc || readOnly || ids.length === 0) return;
      const res = cmdDuplicateNodes(doc, ids, generateId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds(res.createdIds);
      showToast(`Duplicated ${res.createdIds.length} item${res.createdIds.length > 1 ? "s" : ""}`);
    },
    [doc, readOnly, showToast, store],
  );

  const handleCopySelection = useCallback(
    (ids: readonly string[]) => {
      if (!doc || ids.length === 0) return;
      const idSet = new Set(ids);
      const picked: BoardNode[] = [];
      for (const n of doc.nodes) {
        if (idSet.has(n.id)) picked.push(structuredClone(n));
      }
      // Include children when copying a Frame.
      for (const n of doc.nodes) {
        if (n.parentId && idSet.has(n.parentId) && !idSet.has(n.id)) {
          picked.push(structuredClone(n));
          idSet.add(n.id);
        }
      }
      if (picked.length === 0) return;
      const worldPts = picked.map((n) => getWorldPosition(n, nodesById));
      const origin = {
        x: Math.min(...worldPts.map((p) => p.x)),
        y: Math.min(...worldPts.map((p) => p.y)),
      };
      const internalEdges = doc.edges
        .filter((e) => idSet.has(e.source) && idSet.has(e.target))
        .map((e) => structuredClone(e));
      clipboardRef.current = { nodes: picked, edges: internalEdges, origin };
      setHasClipboard(true);
      showToast(`Copied ${ids.length} item${ids.length > 1 ? "s" : ""}`);
    },
    [doc, nodesById, showToast],
  );

  const handleCutSelection = useCallback(
    (ids: readonly string[]) => {
      if (!doc || readOnly || ids.length === 0) return;
      handleCopySelection(ids);
      handleDeleteNodeIds(ids);
    },
    [doc, handleCopySelection, handleDeleteNodeIds, readOnly],
  );

  const handlePasteAt = useCallback(
    (worldPos: { x: number; y: number }) => {
      if (!doc || readOnly || !clipboardRef.current) {
        showToast("Clipboard is empty");
        return;
      }
      const clip = clipboardRef.current;
      const idMap = new Map<string, string>();
      const clipIds = new Set(clip.nodes.map((n) => n.id));
      const dx = Math.round(worldPos.x - clip.origin.x);
      const dy = Math.round(worldPos.y - clip.origin.y);
      const targetFrame = findFrameAtPoint(worldPos, doc.nodes);
      const usableFrame = targetFrame && !targetFrame.locked ? targetFrame : undefined;

      let nextDoc = doc;
      let frameOrder = frames.length;
      const createdIds: string[] = [];
      const clipById = indexNodes(clip.nodes);

      for (const orig of sortFramesFirst(clip.nodes)) {
        const newId = generateId(orig.kind === "frame" ? "frame" : "n");
        idMap.set(orig.id, newId);
        if (orig.kind === "frame") {
          const cloned: FrameNode = {
            ...structuredClone(orig),
            id: newId,
            locked: false,
            position: { x: orig.position.x + dx, y: orig.position.y + dy },
            data: { ...structuredClone(orig.data), order: frameOrder++ },
          };
          const r = cmdAddNode(nextDoc, cloned);
          if (r.ok) {
            nextDoc = r.doc;
            createdIds.push(newId);
          }
        } else {
          const mappedParent = orig.parentId && idMap.get(orig.parentId);
          const worldOrig = getWorldPosition(orig, clipById);
          let nextParentId: string | undefined;
          let nextPos = { x: worldOrig.x + dx, y: worldOrig.y + dy };
          if (mappedParent && clipIds.has(orig.parentId!)) {
            nextParentId = mappedParent;
            nextPos = { x: orig.position.x, y: orig.position.y };
          } else if (usableFrame) {
            nextParentId = usableFrame.id;
            nextPos = {
              x: Math.round(worldOrig.x + dx - usableFrame.position.x),
              y: Math.max(FRAME_HEADER_HEIGHT + 16, Math.round(worldOrig.y + dy - usableFrame.position.y)),
            };
          }
          const cloned: BoardNode = {
            ...structuredClone(orig),
            id: newId,
            locked: false,
            parentId: nextParentId,
            position: nextPos,
          } as BoardNode;
          const r = cmdAddNode(nextDoc, cloned);
          if (r.ok) {
            nextDoc = r.doc;
            if (!mappedParent) createdIds.push(newId);
          }
        }
      }

      for (const e of clip.edges) {
        const ns = idMap.get(e.source);
        const nt = idMap.get(e.target);
        if (ns && nt) {
          const r = cmdAddEdge(nextDoc, {
            ...e,
            id: generateId("e"),
            source: ns,
            target: nt,
          });
          if (r.ok) nextDoc = r.doc;
        }
      }

      if (createdIds.length > 0) {
        store.commit(nextDoc);
        setSelectedNodeIds(createdIds);
        setSelectedEdgeId(null);
        showToast(`Pasted ${createdIds.length} item${createdIds.length > 1 ? "s" : ""}`);
      }
    },
    [doc, frames.length, readOnly, showToast, store],
  );

  const handleReparentMany = useCallback(
    (ids: readonly string[], parentId: string | undefined) => {
      if (!doc || readOnly) return;
      let nextDoc = doc;
      let moved = 0;
      for (const id of ids) {
        const res = cmdReparentNode(nextDoc, id, parentId);
        if (!res.ok) {
          showToast(res.reason);
          continue;
        }
        if (res.changed) {
          nextDoc = res.doc;
          moved += 1;
        }
      }
      if (moved > 0) {
        store.commit(nextDoc);
        showToast(parentId ? "Moved into frame" : "Moved to root canvas");
      }
    },
    [doc, readOnly, showToast, store],
  );

  const handleToggleLockMany = useCallback(
    (ids: readonly string[], locked: boolean) => {
      if (!doc || readOnly) return;
      let nextDoc = doc;
      let changed = 0;
      for (const id of ids) {
        const res = cmdSetNodeLocked(nextDoc, id, locked);
        if (res.ok && res.changed) {
          nextDoc = res.doc;
          changed += 1;
        }
      }
      if (changed > 0) {
        store.commit(nextDoc);
        showToast(locked ? `Locked ${changed} item(s)` : `Unlocked ${changed} item(s)`);
      }
    },
    [doc, readOnly, showToast, store],
  );

  const handleWrapInFrame = useCallback(
    (ids: readonly string[]) => {
      if (!doc || readOnly) return;
      const res = cmdWrapSelectionInFrame(doc, ids, generateId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setActiveFrameId(res.frameId);
      setSelectedNodeIds([res.frameId]);
      showToast("Wrapped selection in new frame");
    },
    [doc, readOnly, showToast, store],
  );

  const handleExtractKanbanCardToSticky = useCallback(
    (kanbanId: string, colId: string, itemId: string) => {
      if (!doc || readOnly) return;
      const res = cmdExtractKanbanCardToSticky(doc, kanbanId, colId, itemId, generateId);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([res.createdStickyId]);
      showToast("Extracted Kanban card to sticky note");
    },
    [doc, readOnly, showToast, store],
  );

  const handleSpawnFromChecklistItem = useCallback(
    (checklistId: string, itemId: string, targetKind: "sticky" | "card") => {
      if (!doc || readOnly) return;
      const chk = nodesById.get(checklistId) as ChecklistNode | undefined;
      if (!chk || chk.kind !== "checklist") return;
      const item = chk.data.items.find((i) => i.id === itemId);
      if (!item) return;
      const parent = chk.parentId ? nodesById.get(chk.parentId) : undefined;
      if (parent?.locked) {
        showToast("Parent frame is locked");
        return;
      }
      const newId = generateId("n");
      const pos = {
        x: Math.round(chk.position.x + chk.size.width + 36),
        y: Math.round(chk.position.y + 32),
      };
      const node: BoardNode =
        targetKind === "sticky"
          ? {
              id: newId,
              kind: "sticky",
              parentId: chk.parentId,
              position: pos,
              size: { width: 184, height: 132 },
              data: { text: item.text, tone: item.done ? "emerald" : "amber" },
            }
          : {
              id: newId,
              kind: "card",
              parentId: chk.parentId,
              position: pos,
              size: { width: 236, height: 148 },
              data: {
                title: item.text.slice(0, 120) || "Action item",
                body: "",
                status: item.done ? "done" : "todo",
                tag: "from-checklist",
              },
            };
      const res = cmdAddNode(doc, node);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([newId]);
      showToast(`Created ${targetKind} from checklist item`);
    },
    [doc, nodesById, readOnly, showToast, store],
  );

  const handleTableMutate = useCallback(
    (tableId: string, action: TableMutation) => {
      if (!doc || readOnly) return;
      const res = cmdTableMutate(doc, tableId, action);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      if (res.changed) store.commit(res.doc);
    },
    [doc, readOnly, showToast, store],
  );

  const handleCopyText = useCallback(
    async (text: string, msg: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(msg);
      } catch {
        showToast("Clipboard blocked by browser");
      }
    },
    [showToast],
  );

  const handleCopySerialized = useCallback(
    (node: BoardNode, fmt: "md" | "csv") => {
      let text = "";
      if (node.kind === "table") {
        text = fmt === "csv" ? serializeTableCsv(node as TableNode) : serializeTableMarkdown(node as TableNode);
      } else if (node.kind === "checklist") {
        text = serializeChecklistMarkdown(node as ChecklistNode);
      } else if (node.kind === "kanban") {
        text = serializeKanbanMarkdown(node as KanbanNode);
      } else if (node.kind === "doc.markdown") {
        text = node.data.markdown;
      }
      void handleCopyText(text, `Copied ${fmt.toUpperCase()} to clipboard`);
    },
    [handleCopyText],
  );

  const handleCopyFrameLink = useCallback(
    (frameId: string) => {
      const url = new URL(`/boards/${encodeURIComponent(boardId)}`, window.location.origin);
      url.searchParams.set("frame", frameId);
      if (readOnly) url.searchParams.set("view", "readonly");
      void handleCopyText(url.toString(), "Copied link to frame");
    },
    [boardId, handleCopyText, readOnly],
  );

  const handleSetMarkdownMode = useCallback((nodeId: string, mode: "preview" | "edit") => {
    setMdModeMap((prev) => ({
      ...prev,
      [nodeId]: { mode, seq: (prev[nodeId]?.seq ?? 0) + 1 },
    }));
  }, []);

  const insertComponentAtWorld = useCallback(
    (
      kind: NodeKind,
      worldCenter: { x: number; y: number },
      stickyTone?: StickyTone,
      avoidOverlap = false,
    ) => {
      if (!doc) return;
      const template = NODE_REGISTRY[kind];
      const worldTopLeft = {
        x: Math.round(worldCenter.x - template.defaultSize.width / 2),
        y: Math.round(worldCenter.y - template.defaultSize.height / 2),
      };

      const id = generateId(kind === "frame" ? "frame" : "n");
      let raw = template.create(id, worldTopLeft, frames.length);
      if (kind === "sticky" && stickyTone) {
        raw = {
          ...raw,
          data: { ...(raw.data as { text: string; tone: StickyTone }), tone: stickyTone },
        } as BoardNode;
      }

      let toInsert: BoardNode = raw;
      if (kind !== "frame") {
        const hit = findFrameAtPoint(worldCenter, doc.nodes);
        if (hit && !hit.locked) {
          let lx = Math.round(worldTopLeft.x - hit.position.x);
          let ly = Math.round(worldTopLeft.y - hit.position.y);
          if (avoidOverlap) {
            const siblings = doc.nodes.filter((n) => n.parentId === hit.id);
            const w = template.defaultSize.width;
            const h = template.defaultSize.height;
            const pad = 28;
            const gap = 24;
            const collides = (x: number, y: number) =>
              siblings.some(
                (s) =>
                  x < s.position.x + s.size.width + 12 &&
                  x + w + 12 > s.position.x &&
                  y < s.position.y + s.size.height + 12 &&
                  y + h + 12 > s.position.y,
              );
            if (collides(lx, ly)) {
              const maxCols = Math.max(1, Math.floor((hit.size.width - pad * 2 + gap) / (w + gap)));
              let found = false;
              for (let row = 0; row < 12 && !found; row += 1) {
                for (let col = 0; col < maxCols && !found; col += 1) {
                  const cx = pad + col * (w + gap);
                  const cy = FRAME_HEADER_HEIGHT + pad + row * (h + gap);
                  if (!collides(cx, cy)) {
                    lx = cx;
                    ly = cy;
                    found = true;
                  }
                }
              }
            }
          }
          toInsert = {
            ...raw,
            parentId: hit.id,
            position: { x: lx, y: Math.max(FRAME_HEADER_HEIGHT + 16, ly) },
          };
        } else if (hit && hit.locked) {
          showToast(`Frame "${hit.data.title}" is locked`);
          return;
        }
      }

      const res = cmdAddNode(doc, toInsert);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([id]);
      setSelectedEdgeId(null);
      setRailPopover(null);
      if (kind === "frame") setActiveFrameId(id);
    },
    [doc, frames.length, showToast, store],
  );

  const handleAddComponent = useCallback(
    (kind: NodeKind, stickyTone?: StickyTone) => {
      const viewport = rf.getViewport();
      const canvasEl = document.querySelector(".react-flow") as HTMLElement | null;
      const cx = canvasEl ? canvasEl.clientWidth / 2 : 420;
      const cy = canvasEl ? canvasEl.clientHeight / 2 : 300;
      insertComponentAtWorld(
        kind,
        {
          x: (cx - viewport.x) / viewport.zoom,
          y: (cy - viewport.y) / viewport.zoom,
        },
        stickyTone,
        true,
      );
    },
    [insertComponentAtWorld, rf],
  );

  const insertTemplate = useCallback(
    (templateId: "arch" | "sprint" | "decision" | "ceo-bet" | "cfo-unit-econ" | "cmo-gtm" | "coo-ops") => {
      if (!doc) return;
      const maxRight = frames.reduce(
        (m, f) => Math.max(m, f.position.x + f.size.width),
        -40,
      );
      const frameId = generateId("frame");
      const basePos = { x: Math.round(maxRight + 80), y: 40 };

      let nextDoc = doc;
      const makeFrame = (
        title: string,
        width: number,
        height: number,
        description?: string,
      ): FrameNode => ({
        id: frameId,
        kind: "frame",
        position: basePos,
        size: { width, height },
        data: {
          title,
          ...(description ? { description } : {}),
          fill: "#FFFFFF",
          borderColor: "#CBD5E1",
          clipContent: true,
          order: frames.length,
        },
      });
      const push = (node: BoardNode) => {
        const res = cmdAddNode(nextDoc, node);
        if (res.ok) nextDoc = res.doc;
      };

      if (templateId === "arch") {
        push(makeFrame("Architecture Flow", 720, 340));
        const a = generateId("n");
        const s = generateId("n");
        const d = generateId("n");
        push({ id: a, kind: "uml.actor", parentId: frameId, position: { x: 36, y: 120 }, size: { width: 170, height: 84 }, data: { title: "User", subtitle: "Client", accentColor: "#475569" } });
        push({ id: s, kind: "uml.service", parentId: frameId, position: { x: 260, y: 116 }, size: { width: 196, height: 92 }, data: { title: "API Service", subtitle: "REST / JSON", accentColor: "#2563EB" } });
        push({ id: d, kind: "uml.database", parentId: frameId, position: { x: 510, y: 114 }, size: { width: 176, height: 96 }, data: { title: "Database", subtitle: "SQLite WAL", accentColor: "#0F766E" } });
        const e1 = cmdAddEdge(nextDoc, { id: generateId("e"), source: a, sourcePort: "right", target: s, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", label: "HTTPS" });
        if (e1.ok) nextDoc = e1.doc;
        const e2 = cmdAddEdge(nextDoc, { id: generateId("e"), source: s, sourcePort: "right", target: d, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", label: "SQL" });
        if (e2.ok) nextDoc = e2.doc;
        const tidied = tidyFrame(nextDoc, frameId, "flow-lr");
        if (tidied.ok) nextDoc = tidied.doc;
      } else if (templateId === "sprint") {
        push(makeFrame("Sprint Planning Notes", 660, 380));
        const tones: StickyTone[] = ["amber", "sky", "emerald", "rose"];
        const labels = ["Goal / Scope", "Key Risk", "Deliverable", "Open Question"];
        labels.forEach((txt, idx) => {
          push({
            id: generateId("n"),
            kind: "sticky",
            parentId: frameId,
            position: { x: 40 + idx * 40, y: 80 },
            size: { width: 184, height: 132 },
            data: { text: txt, tone: tones[idx] },
          });
        });
        const tidied = tidyFrame(nextDoc, frameId, "grid");
        if (tidied.ok) nextDoc = tidied.doc;
      } else if (templateId === "ceo-bet") {
        const t = getSpecTemplatesForLens("executive");
        push(makeFrame("CEO · Strategic Bet & Kill-Gate", 880, 420, t.frame));
        const a = generateId("n");
        const s = generateId("n");
        const g = generateId("n");
        push({ id: a, kind: "uml.actor", parentId: frameId, position: { x: 36, y: 120 }, size: { width: 180, height: 92 }, data: { title: "Target Buyer", subtitle: "Executive sponsor", accentColor: "#7C3AED", body: t["uml.actor"] } });
        push({ id: s, kind: "uml.service", parentId: frameId, position: { x: 300, y: 116 }, size: { width: 220, height: 96 }, data: { title: "Strategic Bet", subtitle: "Core bet · Q1–Q2", accentColor: "#7C3AED", body: t["uml.service"] } });
        push({ id: g, kind: "uml.decision", parentId: frameId, position: { x: 600, y: 104 }, size: { width: 200, height: 120 }, data: { title: "Go / Kill Gate", subtitle: "KPI threshold", accentColor: "#7C3AED", body: t["uml.decision"] } });
        push({ id: generateId("n"), kind: "callout", parentId: frameId, position: { x: 36, y: 268 }, size: { width: 764, height: 112 }, data: { title: "Alternatives Compared & Stop Criteria", body: "• Option A vs Option B vs Do Nothing\n• Evidence Status: separate verified traction from assumptions\n• Kill trigger & accountable DRI", tone: "info" } });
        const e1 = cmdAddEdge(nextDoc, { id: generateId("e"), source: a, sourcePort: "right", target: s, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#7C3AED", label: "pain / demand" });
        if (e1.ok) nextDoc = e1.doc;
        const e2 = cmdAddEdge(nextDoc, { id: generateId("e"), source: s, sourcePort: "right", target: g, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#7C3AED", label: "KPI evidence" });
        if (e2.ok) nextDoc = e2.doc;
      } else if (templateId === "cfo-unit-econ") {
        const t = getSpecTemplatesForLens("finance");
        push(makeFrame("CFO · Unit Economics & Spend Gate", 920, 420, t.frame));
        const p = generateId("n");
        const c = generateId("n");
        const g = generateId("n");
        const l = generateId("n");
        push({ id: p, kind: "uml.service", parentId: frameId, position: { x: 36, y: 110 }, size: { width: 196, height: 94 }, data: { title: "Revenue Tier", subtitle: "$29/mo · ARPU", accentColor: "#059669", body: t["uml.service"] } });
        push({ id: c, kind: "uml.service", parentId: frameId, position: { x: 288, y: 110 }, size: { width: 196, height: 94 }, data: { title: "COGS & Burn", subtitle: "Variable + Fixed", accentColor: "#059669", body: t["uml.service"] } });
        push({ id: l, kind: "uml.database", parentId: frameId, position: { x: 540, y: 110 }, size: { width: 184, height: 94 }, data: { title: "Actuals Ledger", subtitle: "Monthly close", accentColor: "#059669", body: t["uml.database"] } });
        push({ id: g, kind: "uml.decision", parentId: frameId, position: { x: 750, y: 100 }, size: { width: 150, height: 112 }, data: { title: "Spend Gate", subtitle: "Margin / cap", accentColor: "#059669", body: t["uml.decision"] } });
        push({ id: generateId("n"), kind: "callout", parentId: frameId, position: { x: 36, y: 266 }, size: { width: 848, height: 112 }, data: { title: "Actuals vs Hypotheses & Downside Cap", body: "• Clearly separate verified invoices/actuals from forecasts.\n• Record payback target, downside sensitivity, and hard monthly spend cap.", tone: "tip" } });
        const e1 = cmdAddEdge(nextDoc, { id: generateId("e"), source: p, sourcePort: "right", target: c, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#059669", label: "gross margin" });
        if (e1.ok) nextDoc = e1.doc;
        const e2 = cmdAddEdge(nextDoc, { id: generateId("e"), source: c, sourcePort: "right", target: l, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#059669", label: "reconcile" });
        if (e2.ok) nextDoc = e2.doc;
        const e3 = cmdAddEdge(nextDoc, { id: generateId("e"), source: l, sourcePort: "right", target: g, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#059669", label: "variance" });
        if (e3.ok) nextDoc = e3.doc;
      } else if (templateId === "cmo-gtm") {
        const t = getSpecTemplatesForLens("marketing");
        push(makeFrame("CMO · GTM Funnel & Experiment Gate", 920, 420, t.frame));
        const icp = generateId("n");
        const ch = generateId("n");
        const crm = generateId("n");
        const gate = generateId("n");
        push({ id: icp, kind: "uml.actor", parentId: frameId, position: { x: 36, y: 110 }, size: { width: 170, height: 92 }, data: { title: "ICP Persona", subtitle: "Primary buyer", accentColor: "#DB2777", body: t["uml.actor"] } });
        push({ id: ch, kind: "uml.service", parentId: frameId, position: { x: 266, y: 108 }, size: { width: 204, height: 96 }, data: { title: "Channel & Offer", subtitle: "CAC cap · UTMs", accentColor: "#DB2777", body: t["uml.service"] } });
        push({ id: crm, kind: "uml.database", parentId: frameId, position: { x: 528, y: 108 }, size: { width: 186, height: 96 }, data: { title: "CRM & Cohorts", subtitle: "PDPA · Events", accentColor: "#DB2777", body: t["uml.database"] } });
        push({ id: gate, kind: "uml.decision", parentId: frameId, position: { x: 748, y: 98 }, size: { width: 152, height: 116 }, data: { title: "Scale / Stop", subtitle: "CVR & CPL", accentColor: "#DB2777", body: t["uml.decision"] } });
        push({ id: generateId("n"), kind: "callout", parentId: frameId, position: { x: 36, y: 266 }, size: { width: 848, height: 112 }, data: { title: "Positioning Hypothesis & Test Stop Rule", body: "• Hook vs status quo alternative\n• Budget ceiling, test window, min sample size & kill metric", tone: "warning" } });
        const e1 = cmdAddEdge(nextDoc, { id: generateId("e"), source: icp, sourcePort: "right", target: ch, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#DB2777", label: "CTR / click" });
        if (e1.ok) nextDoc = e1.doc;
        const e2 = cmdAddEdge(nextDoc, { id: generateId("e"), source: ch, sourcePort: "right", target: crm, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#DB2777", label: "lead + UTM" });
        if (e2.ok) nextDoc = e2.doc;
        const e3 = cmdAddEdge(nextDoc, { id: generateId("e"), source: crm, sourcePort: "right", target: gate, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#DB2777", label: "activation %" });
        if (e3.ok) nextDoc = e3.doc;
      } else if (templateId === "coo-ops") {
        const t = getSpecTemplatesForLens("business");
        push(makeFrame("COO · Operating Flow & SLA Handover", 920, 420, t.frame));
        const cust = generateId("n");
        const ops = generateId("n");
        const sys = generateId("n");
        const gate = generateId("n");
        push({ id: cust, kind: "uml.actor", parentId: frameId, position: { x: 36, y: 110 }, size: { width: 170, height: 92 }, data: { title: "Customer", subtitle: "Channel / hrs", accentColor: "#D97706", body: t["uml.actor"] } });
        push({ id: ops, kind: "uml.service", parentId: frameId, position: { x: 266, y: 108 }, size: { width: 204, height: 96 }, data: { title: "Delivery & SOP", subtitle: "SLA < 24h", accentColor: "#D97706", body: t["uml.service"] } });
        push({ id: sys, kind: "uml.database", parentId: frameId, position: { x: 528, y: 108 }, size: { width: 186, height: 96 }, data: { title: "Ops Record", subtitle: "Order / ticket", accentColor: "#D97706", body: t["uml.database"] } });
        push({ id: gate, kind: "uml.decision", parentId: frameId, position: { x: 748, y: 98 }, size: { width: 152, height: 116 }, data: { title: "SLA / Policy", subtitle: "Escalate?", accentColor: "#D97706", body: t["uml.decision"] } });
        push({ id: generateId("n"), kind: "callout", parentId: frameId, position: { x: 36, y: 266 }, size: { width: 848, height: 112 }, data: { title: "Bottlenecks, Tier Boundaries & Fallback SOP", body: "• Capacity ceiling & staffing/tooling bottleneck\n• Included tier scope vs paid exception & manual backup owner", tone: "note" } });
        const e1 = cmdAddEdge(nextDoc, { id: generateId("e"), source: cust, sourcePort: "right", target: ops, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#D97706", label: "order · <2h" });
        if (e1.ok) nextDoc = e1.doc;
        const e2 = cmdAddEdge(nextDoc, { id: generateId("e"), source: ops, sourcePort: "right", target: sys, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#D97706", label: "log status" });
        if (e2.ok) nextDoc = e2.doc;
        const e3 = cmdAddEdge(nextDoc, { id: generateId("e"), source: sys, sourcePort: "right", target: gate, targetPort: "left", style: "orthogonal", arrowEnd: "arrow", color: "#D97706", label: "SLA check" });
        if (e3.ok) nextDoc = e3.doc;
      } else {
        push(makeFrame("Decision Brief", 620, 360));
        push({ id: generateId("n"), kind: "card", parentId: frameId, position: { x: 36, y: 76 }, size: { width: 250, height: 170 }, data: { title: "Problem & Evidence", body: "Record concrete observations before building.", status: "review", tag: "pdlc" } });
        push({ id: generateId("n"), kind: "uml.decision", parentId: frameId, position: { x: 340, y: 100 }, size: { width: 180, height: 120 }, data: { title: "Go / Stop?", subtitle: "decision gate", accentColor: "#B45309" } });
      }

      store.commit(nextDoc);
      setActiveFrameId(frameId);
      setDrawerTab(null);
      window.requestAnimationFrame(() => {
        void rf.fitView({ nodes: [{ id: frameId }], padding: 0.16, duration: 260 });
      });
      showToast("Template frame inserted");
    },
    [doc, frames, rf, showToast, store],
  );

  const handleDeleteSelected = useCallback(() => {
    if (!doc) return;
    if (selectedEdgeId) {
      const res = cmdDeleteEdge(doc, selectedEdgeId);
      if (res.ok && res.changed) {
        store.commit(res.doc);
        setSelectedEdgeId(null);
      }
      return;
    }
    if (selectedNodeIds.length > 0) {
      let nextDoc = doc;
      let deletedCount = 0;
      let detached = false;
      for (const id of selectedNodeIds) {
        const target = indexNodes(nextDoc.nodes).get(id);
        const res = cmdDeleteNode(nextDoc, id);
        if (!res.ok) {
          showToast(res.reason);
          continue;
        }
        nextDoc = res.doc;
        deletedCount += 1;
        if (target?.kind === "frame") detached = true;
      }
      if (deletedCount > 0) {
        store.commit(nextDoc);
        setSelectedNodeIds([]);
        if (detached) showToast("Frame deleted; child nodes detached to canvas");
      }
    }
  }, [doc, selectedEdgeId, selectedNodeIds, showToast, store]);

  // Global keyboard shortcuts (Presentation mode + Search + Duplicate + Sticky/Frame/Select/Pan)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (presenting) {
        if (e.key === "Escape") setPresentingIndex(null);
        else if (e.key === "ArrowRight" || e.key === " ") {
          e.preventDefault();
          goPresentSlide((presentingIndex ?? 0) + 1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          goPresentSlide((presentingIndex ?? 0) - 1);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isEditable || store.isComposingRef.current || e.isComposing) return;

      const mod = e.ctrlKey || e.metaKey;
      const lower = e.key.toLowerCase();
      if (mod && lower === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === "?" && !mod) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.altKey && e.key === "ArrowLeft" && drillStack.length > 0) {
        e.preventDefault();
        handleDrillBack();
      } else if (e.key === "Escape") {
        setCtxMenu(null);
        setPeekState(null);
        setRailPopover(null);
        setDrawerTab(null);
        setLintOpen(false);
        setPreviewProposal(null);
        setDiffSelectedId(null);
        setSearchOpen(false);
        setShortcutsOpen(false);
        setSpecMode(false);
      } else if (e.key === " " && !mod) {
        e.preventDefault();
        setSpacePanning(true);
      } else if (readOnly || specMode) {
        return;
      } else if (mod && lower === "c" && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleCopySelection(selectedNodeIds);
      } else if (mod && lower === "x" && selectedNodeIds.length > 0) {
        e.preventDefault();
        handleCutSelection(selectedNodeIds);
      } else if (mod && lower === "v" && hasClipboard) {
        e.preventDefault();
        const vp = rf.getViewport();
        const canvasEl = document.querySelector(".react-flow") as HTMLElement | null;
        const cx = canvasEl ? canvasEl.clientWidth / 2 : 420;
        const cy = canvasEl ? canvasEl.clientHeight / 2 : 300;
        handlePasteAt({ x: (cx - vp.x) / vp.zoom, y: (cy - vp.y) / vp.zoom });
      } else if (e.key === "Tab" && !mod && selectedNodeId) {
        const node = nodesById.get(selectedNodeId);
        if (node && node.kind !== "frame") {
          e.preventDefault();
          handleGhostBranch(selectedNodeId, "right");
        }
      } else if (e.key === "Enter" && !mod && !e.shiftKey && selectedNodeId) {
        const node = nodesById.get(selectedNodeId);
        if (node && node.kind !== "frame") {
          e.preventDefault();
          handleSpawnSibling(selectedNodeId);
        }
      } else if (mod && lower === "d") {
        e.preventDefault();
        handleDuplicateSelected();
      } else if (mod && lower === "s") {
        e.preventDefault();
        void store.saveNow();
      } else if (mod && lower === "z" && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if ((mod && lower === "z" && e.shiftKey) || (mod && lower === "y")) {
        e.preventDefault();
        store.redo();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDeleteSelected();
      } else if (!mod && lower === "n") {
        e.preventDefault();
        handleAddComponent("sticky", lastStickyTone);
        showToast("Sticky note added (double-click to edit)");
      } else if (!mod && lower === "f") {
        e.preventDefault();
        handleAddComponent("frame");
      } else if (!mod && lower === "v") {
        setToolMode("select");
      } else if (!mod && lower === "h") {
        setToolMode("pan");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") setSpacePanning(false);
    };
    const onBlur = () => setSpacePanning(false);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [
    drillStack.length,
    goPresentSlide,
    handleAddComponent,
    handleCopySelection,
    handleCutSelection,
    handleDeleteSelected,
    handleDrillBack,
    handleDuplicateSelected,
    handleGhostBranch,
    handlePasteAt,
    handleSpawnSibling,
    hasClipboard,
    lastStickyTone,
    nodesById,
    presenting,
    presentingIndex,
    readOnly,
    rf,
    selectedNodeId,
    selectedNodeIds,
    showToast,
    specMode,
    store,
  ]);

  const startDragItem = (e: React.DragEvent, kind: NodeKind, tone?: StickyTone) => {
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ kind, tone }));
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleCanvasDragOver = useCallback(
    (e: React.DragEvent) => {
      const hasNode = e.dataTransfer.types.includes(DRAG_MIME);
      const hasFile = e.dataTransfer.types.includes("Files");
      if ((!hasNode && !hasFile) || !doc) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      const world = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const hit = findFrameAtPoint(world, doc.nodes);
      setDropTargetFrameId(hit && !hit.locked ? hit.id : null);
    },
    [doc, rf],
  );

  const handleInsertEmoji = useCallback(
    (emoji: string) => {
      if (!doc || readOnly) return;
      const vp = rf.getViewport();
      const canvasEl = document.querySelector(".react-flow") as HTMLElement | null;
      const cx = canvasEl ? canvasEl.clientWidth / 2 : 420;
      const cy = canvasEl ? canvasEl.clientHeight / 2 : 300;
      const worldCenter = { x: (cx - vp.x) / vp.zoom, y: (cy - vp.y) / vp.zoom };
      const id = generateId("n");
      const hit = findFrameAtPoint(worldCenter, doc.nodes);
      const parentId = hit && !hit.locked ? hit.id : undefined;
      const pos = parentId
        ? {
            x: Math.round(worldCenter.x - hit!.position.x - 48),
            y: Math.max(FRAME_HEADER_HEIGHT + 16, Math.round(worldCenter.y - hit!.position.y - 48)),
          }
        : { x: Math.round(worldCenter.x - 48), y: Math.round(worldCenter.y - 48) };
      const res = cmdAddNode(doc, {
        id,
        kind: "emoji",
        parentId,
        position: pos,
        size: { width: 96, height: 96 },
        data: { emoji },
      });
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([id]);
      setRailPopover(null);
      showToast(`Placed ${emoji}`);
    },
    [doc, readOnly, rf, showToast, store],
  );

  const handleInsertMedia = useCallback(
    (
      payload: {
        src: string;
        alt: string;
        mimeType: "image/gif" | "image/png" | "image/jpeg" | "image/webp";
      },
      customWorldCenter?: { x: number; y: number },
    ) => {
      if (!doc || readOnly) return;
      const vp = rf.getViewport();
      const canvasEl = document.querySelector(".react-flow") as HTMLElement | null;
      const cx = canvasEl ? canvasEl.clientWidth / 2 : 420;
      const cy = canvasEl ? canvasEl.clientHeight / 2 : 300;
      const worldCenter = customWorldCenter ?? {
        x: (cx - vp.x) / vp.zoom,
        y: (cy - vp.y) / vp.zoom,
      };
      const id = generateId("n");
      const w = 260;
      const h = 200;
      const hit = findFrameAtPoint(worldCenter, doc.nodes);
      const parentId = hit && !hit.locked ? hit.id : undefined;
      const pos = parentId
        ? {
            x: Math.round(worldCenter.x - hit!.position.x - w / 2),
            y: Math.max(FRAME_HEADER_HEIGHT + 16, Math.round(worldCenter.y - hit!.position.y - h / 2)),
          }
        : { x: Math.round(worldCenter.x - w / 2), y: Math.round(worldCenter.y - h / 2) };
      const res = cmdAddNode(doc, {
        id,
        kind: "media",
        parentId,
        position: pos,
        size: { width: w, height: h },
        data: {
          src: payload.src,
          alt: payload.alt,
          mimeType: payload.mimeType,
          fit: "contain",
        },
      });
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedNodeIds([id]);
      setRailPopover(null);
      showToast(payload.mimeType === "image/gif" ? "GIF added to board" : "Image added to board");
    },
    [doc, readOnly, rf, showToast, store],
  );

  const handleConnectToExisting = useCallback(
    (sourceId: string, side: PortId, targetId: string) => {
      if (!doc || readOnly || sourceId === targetId) return;
      const src = nodesById.get(sourceId);
      const dst = nodesById.get(targetId);
      if (!src || !dst || dst.kind === "frame") return;
      const sc = getNodeCenterWorld(src, nodesById);
      const dc = getNodeCenterWorld(dst, nodesById);
      const dx = sc.x - dc.x;
      const dy = sc.y - dc.y;
      const targetPort: PortId =
        Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "bottom" : "top";
      const edge: ConnectorEdge = {
        ...defaultEdgeStyleRef.current,
        id: generateId("e"),
        source: sourceId,
        sourcePort: side,
        target: targetId,
        targetPort,
        style: defaultEdgeStyleRef.current.style ?? "orthogonal",
        arrowEnd: defaultEdgeStyleRef.current.arrowEnd ?? "arrow",
      };
      const res = cmdAddEdge(doc, edge);
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      store.commit(res.doc);
      setSelectedEdgeId(edge.id);
      setSelectedNodeIds([]);
      showToast("Connected to existing block");
    },
    [doc, nodesById, readOnly, showToast, store],
  );

  const handleCreateConnectedKind = useCallback(
    (
      sourceId: string,
      side: PortId,
      kind: NodeKind,
      dropWorldPos?: { x: number; y: number },
    ) => {
      if (!doc || readOnly) return;
      const src = nodesById.get(sourceId);
      if (!src || src.kind === "frame") return;
      const tmpl = NODE_REGISTRY[kind];
      if (dropWorldPos) {
        const hit = findFrameAtPoint(dropWorldPos, doc.nodes);
        if (hit && hit.locked) {
          showToast(`Frame "${hit.data.title}" is locked`);
          return;
        }
        const newId = generateId("n");
        const w = tmpl.defaultSize.width;
        const h = tmpl.defaultSize.height;
        const parentId = hit ? hit.id : undefined;
        const pos = parentId
          ? {
              x: Math.round(dropWorldPos.x - hit!.position.x - w / 2),
              y: Math.max(FRAME_HEADER_HEIGHT + 16, Math.round(dropWorldPos.y - hit!.position.y - h / 2)),
            }
          : { x: Math.round(dropWorldPos.x - w / 2), y: Math.round(dropWorldPos.y - h / 2) };
        const node = { ...tmpl.create(newId, pos, frames.length), parentId } as BoardNode;
        const r1 = cmdAddNode(doc, node);
        if (!r1.ok) {
          showToast(r1.reason);
          return;
        }
        const opp: Record<PortId, PortId> = { top: "bottom", right: "left", bottom: "top", left: "right" };
        const r2 = cmdAddEdge(r1.doc, {
          ...defaultEdgeStyleRef.current,
          id: generateId("e"),
          source: sourceId,
          sourcePort: side,
          target: newId,
          targetPort: opp[side],
          style: defaultEdgeStyleRef.current.style ?? "orthogonal",
          arrowEnd: defaultEdgeStyleRef.current.arrowEnd ?? "arrow",
        });
        if (!r2.ok) {
          showToast(r2.reason);
          return;
        }
        store.commit(r2.doc);
        setSelectedNodeIds([newId]);
        setSelectedEdgeId(null);
        showToast(`Created connected ${tmpl.label}`);
        return;
      }

      const res = cmdBranchNodeOnSide(
        doc,
        sourceId,
        side,
        (id, pos) => tmpl.create(id, pos, frames.length),
        generateId,
      );
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      // Apply remembered arrow style & nudge down if colliding with an existing sibling.
      let nextDoc = res.doc;
      const lastEdge = nextDoc.edges[nextDoc.edges.length - 1];
      if (lastEdge) {
        const up = cmdUpdateEdge(nextDoc, lastEdge.id, defaultEdgeStyleRef.current);
        if (up.ok) nextDoc = up.doc;
      }
      const created = nextDoc.nodes.find((n) => n.id === res.createdNodeId);
      if (created) {
        const collides = (px: number, py: number) =>
          nextDoc.nodes.some(
            (s) =>
              s.id !== created.id &&
              s.kind !== "frame" &&
              s.parentId === created.parentId &&
              px < s.position.x + s.size.width + 18 &&
              px + created.size.width + 18 > s.position.x &&
              py < s.position.y + s.size.height + 18 &&
              py + created.size.height + 18 > s.position.y,
          );
        if (collides(created.position.x, created.position.y)) {
          for (let step = 1; step <= 8; step += 1) {
            const tryY = created.position.y + step * (created.size.height + 28);
            if (!collides(created.position.x, tryY)) {
              nextDoc = {
                ...nextDoc,
                nodes: nextDoc.nodes.map((n) =>
                  n.id === created.id ? ({ ...n, position: { x: created.position.x, y: tryY } } as BoardNode) : n,
                ),
              };
              break;
            }
          }
        }
      }
      store.commit(nextDoc);
      setSelectedNodeIds([res.createdNodeId]);
      setSelectedEdgeId(null);
      showToast(`Created connected ${tmpl.label}`);
    },
    [doc, frames.length, nodesById, readOnly, showToast, store],
  );

  const findWireTargetAt = useCallback(
    (clientX: number, clientY: number, sourceId: string): { id: string; el: HTMLElement } | null => {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el of els) {
        const nodeEl = el.closest?.(".react-flow__node") as HTMLElement | null;
        if (!nodeEl) continue;
        const idAttr = nodeEl.getAttribute("data-id");
        if (!idAttr || idAttr === sourceId) continue;
        const candidate = nodesById.get(idAttr);
        if (candidate && candidate.kind !== "frame") {
          return { id: idAttr, el: nodeEl };
        }
      }
      return null;
    },
    [nodesById],
  );

  const clearWireHighlights = () => {
    document
      .querySelectorAll('.react-flow__node[data-wire-target="true"]')
      .forEach((n) => n.removeAttribute("data-wire-target"));
  };

  const branchHandlers = useMemo<BranchHandlers>(
    () => ({
      onOpenPicker: (sourceId, side, anchor) => {
        setBranchPicker({ sourceId, side, x: anchor.x, y: anchor.y });
      },
      onStartWireDrag: (sourceId, side, sx, sy) => {
        setBranchPicker(null);
        setAimWire(null);
        setWireDrag({ sourceId, side, sx, sy, cx: sx, cy: sy });
        const onMove = (ev: PointerEvent) => {
          setWireDrag((prev) =>
            prev ? { ...prev, cx: ev.clientX, cy: ev.clientY } : null,
          );
          clearWireHighlights();
          const hit = findWireTargetAt(ev.clientX, ev.clientY, sourceId);
          hit?.el.setAttribute("data-wire-target", "true");
        };
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          clearWireHighlights();
          setWireDrag(null);
          const hit = findWireTargetAt(ev.clientX, ev.clientY, sourceId);
          if (hit) {
            handleConnectToExisting(sourceId, side, hit.id);
          } else {
            const dropWorldPos = rf.screenToFlowPosition({
              x: ev.clientX,
              y: ev.clientY,
            });
            setBranchPicker({
              sourceId,
              side,
              x: ev.clientX,
              y: ev.clientY,
              dropWorldPos,
            });
          }
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      },
    }),
    [findWireTargetAt, handleConnectToExisting, rf],
  );

  // Trackpad-friendly Click-to-Wire mode (activated from SmartConnectPopover)
  useEffect(() => {
    if (!aimWire) return;
    const onMove = (ev: PointerEvent) => {
      setAimWire((prev) => (prev ? { ...prev, cx: ev.clientX, cy: ev.clientY } : null));
      clearWireHighlights();
      const hit = findWireTargetAt(ev.clientX, ev.clientY, aimWire.sourceId);
      hit?.el.setAttribute("data-wire-target", "true");
    };
    const onClick = (ev: MouseEvent) => {
      if (ev.button !== 0) return;
      const target = ev.target as HTMLElement | null;
      if (target?.closest?.(".aim-wire-banner")) return;
      ev.preventDefault();
      ev.stopPropagation();
      const hit = findWireTargetAt(ev.clientX, ev.clientY, aimWire.sourceId);
      clearWireHighlights();
      setAimWire(null);
      if (hit) {
        handleConnectToExisting(aimWire.sourceId, aimWire.side, hit.id);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        clearWireHighlights();
        setAimWire(null);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKey, true);
      clearWireHighlights();
    };
  }, [aimWire?.sourceId, aimWire?.side, findWireTargetAt, handleConnectToExisting]);

  const handleCanvasDrop = useCallback(
    (e: React.DragEvent) => {
      const file = e.dataTransfer.files?.[0];
      if (file) {
        e.preventDefault();
        setDropTargetFrameId(null);
        const world = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        void fileToMediaPayload(file)
          .then((payload) => handleInsertMedia(payload, world))
          .catch((err) => showToast(err instanceof Error ? err.message : "Unsupported file"));
        return;
      }
      const raw = e.dataTransfer.getData(DRAG_MIME);
      if (!raw) return;
      e.preventDefault();
      setDropTargetFrameId(null);
      try {
        const parsed = JSON.parse(raw) as {
          kind?: NodeKind;
          tone?: StickyTone;
          cloudService?: CloudServiceEntry;
        };
        const world = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        if (parsed.cloudService) {
          handleInsertCloudService(parsed.cloudService, world);
          return;
        }
        if (parsed.kind) {
          if (parsed.tone) setLastStickyTone(parsed.tone);
          insertComponentAtWorld(parsed.kind, world, parsed.tone, false);
        }
      } catch {
        // Ignore malformed external drop payload.
      }
    },
    [handleInsertCloudService, handleInsertMedia, insertComponentAtWorld, rf, showToast],
  );

  const rfNodes = useMemo<Node[]>(() => {
    if (!doc) return [];
    const selectedSet = new Set(selectedNodeIds);
    const sorted = sortFramesFirst(doc.nodes);
    return sorted.map((n) => {
      const locked = isNodeLocked(n, nodesById);
      const pos = livePositions[n.id] ?? n.position;
      const sz = liveSizes[n.id] ?? n.size;
      const clipPath = computeClipPath(n, nodesById, draggingNodeId);

      const agentFocusPeer =
        n.kind === "frame" ? presence.focusedFrameIds.get(n.id) : undefined;
      const base: Node = {
        id: n.id,
        type: n.kind,
        parentId: n.parentId,
        position: pos,
        width: sz.width,
        height: sz.height,
        selected: !presenting && selectedSet.has(n.id),
        draggable: !presenting && !readOnly && !locked && toolMode === "select",
        zIndex: n.kind === "frame" ? 0 : (n.zIndex ?? (n.kind === "section" ? 2 : 10)),
        style: {
          width: sz.width,
          height: sz.height,
          clipPath,
          ...(agentFocusPeer
            ? { outline: `2.5px dashed ${agentFocusPeer.color}`, outlineOffset: 4, borderRadius: 12 }
            : {}),
        },
        data:
          n.kind === "frame"
            ? {
                model: readOnly ? { ...n, locked: true } : n,
                isDropTarget: dropTargetFrameId === n.id,
                referencedBy: referencedByFrameId.get(n.id),
                onJumpToParentNode: handleJumpToParentNode,
                onUpdateTitle: (id: string, title: string) =>
                  handleUpdateNodeData(id, { title }),
                onToggleLock: handleToggleLock,
                onToggleClip: (id: string, clipContent: boolean) =>
                  handleUpdateNodeData(id, { clipContent }),
                onTidyFrame: handleTidyFrame,
                onClusterStickies: readOnly ? undefined : handleClusterStickies,
                onExportFrame: (id: string, fmt: "png" | "svg" | "pdf") =>
                  void handleExportFrame(id, fmt),
                onCompositionChange: store.setComposing,
              }
            : {
                model: n,
                effectiveLocked: locked || presenting || readOnly,
                drillTarget:
                  n.kind.startsWith("uml.") || n.kind === "card"
                    ? drillTargetByNodeId.get(n.id)
                    : undefined,
                connectedSides: connectedSidesByNodeId.has(n.id)
                  ? Array.from(connectedSidesByNodeId.get(n.id)!)
                  : undefined,
                isPulsing: pulsingNodeId === n.id,
                onOpenPeek: presenting ? undefined : handleOpenPeek,
                onDrillDown: presenting ? undefined : handleDrillDown,
                onUpdateNode: handleUpdateNodeData,
                onBranch: readOnly || presenting ? undefined : handleGhostBranch,
                branchHandlers: readOnly || presenting ? undefined : branchHandlers,
                onItemContextMenu:
                  presenting || n.kind !== "checklist"
                    ? undefined
                    : (e: React.MouseEvent, nodeId: string, itemIdx: number, itemId: string) => {
                        setSelectedNodeIds([nodeId]);
                        setSelectedEdgeId(null);
                        setCtxMenu({
                          x: e.clientX,
                          y: e.clientY,
                          target: { kind: "checklist-item", nodeId, itemIdx, itemId },
                        });
                      },
                onColumnContextMenu:
                  presenting || n.kind !== "kanban"
                    ? undefined
                    : (e: React.MouseEvent, nodeId: string, colId: string) => {
                        setSelectedNodeIds([nodeId]);
                        setSelectedEdgeId(null);
                        setCtxMenu({
                          x: e.clientX,
                          y: e.clientY,
                          target: { kind: "kanban-col", nodeId, colId },
                        });
                      },
                onCardContextMenu:
                  presenting || n.kind !== "kanban"
                    ? undefined
                    : (e: React.MouseEvent, nodeId: string, colId: string, itemId: string) => {
                        setSelectedNodeIds([nodeId]);
                        setSelectedEdgeId(null);
                        setCtxMenu({
                          x: e.clientX,
                          y: e.clientY,
                          target: { kind: "kanban-card", nodeId, colId, itemId },
                        });
                      },
                onCellContextMenu:
                  presenting || n.kind !== "table"
                    ? undefined
                    : (e: React.MouseEvent, nodeId: string, rowIdx: number, colIdx: number) => {
                        setSelectedNodeIds([nodeId]);
                        setSelectedEdgeId(null);
                        setCtxMenu({
                          x: e.clientX,
                          y: e.clientY,
                          target: { kind: "table-cell", nodeId, rowIdx, colIdx },
                        });
                      },
                externalMode: n.kind === "doc.markdown" ? mdModeMap[n.id] : undefined,
                onCompositionChange: store.setComposing,
              },
      };
      return base;
    });
  }, [
    branchHandlers,
    connectedSidesByNodeId,
    doc,
    draggingNodeId,
    drillTargetByNodeId,
    dropTargetFrameId,
    handleClusterStickies,
    handleDrillDown,
    handleExportFrame,
    handleGhostBranch,
    handleJumpToParentNode,
    handleOpenPeek,
    handleTidyFrame,
    handleToggleLock,
    handleUpdateNodeData,
    livePositions,
    liveSizes,
    mdModeMap,
    nodesById,
    presence.focusedFrameIds,
    presenting,
    pulsingNodeId,
    readOnly,
    referencedByFrameId,
    selectedNodeIds,
    store.setComposing,
    toolMode,
  ]);

  const nodeGeomKey = useMemo(() => {
    if (!doc) return "";
    return doc.nodes
      .map((n) => {
        const lp = livePositions[n.id];
        const ls = liveSizes[n.id];
        const x = lp ? lp.x : n.position.x;
        const y = lp ? lp.y : n.position.y;
        const w = ls ? ls.width : n.size.width;
        const h = ls ? ls.height : n.size.height;
        return `${n.id}:${n.kind}:${n.parentId ?? ""}:${x},${y},${w},${h}`;
      })
      .join("|");
  }, [doc?.nodes, livePositions, liveSizes]);

  const edgeGeomKey = useMemo(() => {
    if (!doc) return "";
    return doc.edges
      .map((e) => `${e.id}:${e.source}:${e.sourcePort}:${e.target}:${e.targetPort}:${e.style}:${e.label ?? ""}`)
      .join("|");
  }, [doc?.edges]);

  const obstacleRects = useMemo(() => {
    if (!doc) return [];
    return buildObstacleRects(doc, livePositions, liveSizes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodeGeomKey]);

  const routedEdgesById = useMemo(() => {
    const map = new Map<string, RoutedEdgeResult>();
    if (!doc) return map;
    const byId = new Map(obstacleRects.map((r) => [r.id, r]));
    const claimedLabels: LabelRect[] = [];
    for (const e of doc.edges) {
      const sr = byId.get(e.source);
      const tr = byId.get(e.target);
      if (!sr || !tr) continue;
      const sa = portAnchor(sr, e.sourcePort);
      const ta = portAnchor(tr, e.targetPort);
      const routed = routeObstacleAvoidingEdge({
        sourceId: e.source,
        targetId: e.target,
        sourceX: sa.x,
        sourceY: sa.y,
        sourcePort: e.sourcePort,
        targetX: ta.x,
        targetY: ta.y,
        targetPort: e.targetPort,
        style: e.style,
        obstacles: obstacleRects,
        label: e.label,
        claimedLabels,
      });
      map.set(e.id, routed);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edgeGeomKey, obstacleRects]);

  const activeLens = useMemo<BoardLens>(
    () => (doc ? resolveBoardLens(doc) : "engineering"),
    [doc],
  );
  const activeLensMeta = getRoleLensMeta(activeLens);
  const activeSpecTemplates = getSpecTemplatesForLens(activeLens);
  const boardLint = useMemo(
    () => (doc ? lintBoard(doc, activeLens) : null),
    [doc, activeLens],
  );

  const handleChangeLens = useCallback(
    (nextLens: BoardLens) => {
      if (!doc || readOnly) return;
      store.commit({
        ...doc,
        metadata: { ...(doc.metadata ?? {}), lens: nextLens },
      });
      showToast(`Switched Depth Lens to ${getRoleLensMeta(nextLens).label}`);
    },
    [doc, readOnly, showToast, store],
  );

  const proposalDiff = useMemo(() => {
    if (!doc || !previewProposal) return null;
    return computeProposalVisualDiff(doc, previewProposal.ops, {
      excludedOpIndices: excludedOpIndices.size > 0 ? excludedOpIndices : undefined,
    });
  }, [doc, excludedOpIndices, previewProposal]);

  useEffect(() => {
    const m = new Map<string, BoardNode>();
    if (proposalDiff?.ok) {
      for (const n of proposalDiff.previewDoc.nodes) m.set(n.id, n);
    }
    focusFramePreviewNodesRef.current = m;
  }, [proposalDiff]);

  const isPreviewMode = Boolean(previewProposal && proposalDiff && proposalDiff.ok);

  const handleApplyLintQuickFix = useCallback(
    (fix: LintQuickFix) => {
      if (!doc || readOnly) return;
      if (fix.kind === "tidy-frame") {
        handleTidyFrame(fix.frameId, fix.mode);
        return;
      }
      if (fix.kind === "expand-frame") {
        const frame = nodesById.get(fix.frameId);
        if (!frame || frame.kind !== "frame") return;
        const kids = doc.nodes.filter((n) => n.parentId === frame.id && n.kind !== "section");
        if (kids.length === 0) return;
        let maxR = frame.size.width;
        let maxB = frame.size.height;
        for (const k of kids) {
          maxR = Math.max(maxR, k.position.x + k.size.width + 32);
          maxB = Math.max(maxB, k.position.y + k.size.height + 32);
        }
        const res = cmdResizeNode(doc, frame.id, {
          width: Math.ceil(maxR),
          height: Math.ceil(maxB),
        });
        if (res.ok && res.changed) {
          store.commit(res.doc);
          showToast(`Expanded "${frame.data.title}" to fit all nodes`);
        } else if (!res.ok) {
          showToast(res.reason);
        }
        return;
      }
      if (fix.kind === "insert-frame-description-template") {
        handleUpdateNodeData(fix.frameId, { description: activeSpecTemplates.frame });
        setSelectedNodeIds([fix.frameId]);
        setSelectedEdgeId(null);
        setLintOpen(false);
        showToast(`Inserted ${activeLensMeta.roleCode} Frame description template`);
        return;
      }
      if (fix.kind === "insert-uml-spec-template") {
        handleUpdateNodeData(fix.nodeId, { body: activeSpecTemplates[fix.nodeKind] });
        setSelectedNodeIds([fix.nodeId]);
        setSelectedEdgeId(null);
        setLintOpen(false);
        showToast(`Inserted ${activeLensMeta.roleCode} specification template`);
        return;
      }
      if (fix.kind === "clear-broken-drilldown") {
        handleUnlinkDetailFrame(fix.nodeId);
        setSelectedNodeIds([fix.nodeId]);
        setSelectedEdgeId(null);
        setLintOpen(false);
      }
    },
    [
      activeLensMeta.roleCode,
      activeSpecTemplates,
      doc,
      handleTidyFrame,
      handleUnlinkDetailFrame,
      handleUpdateNodeData,
      nodesById,
      readOnly,
      showToast,
      store,
    ],
  );

  const { previewRfNodes, previewRfEdges } = useMemo<{
    previewRfNodes: Node[];
    previewRfEdges: Edge[];
  }>(() => {
    if (!proposalDiff || !proposalDiff.ok) {
      return { previewRfNodes: [], previewRfEdges: [] };
    }
    const compNodeMap = indexNodes(proposalDiff.compositeNodes.map((c) => c.node));
    const pNodes: Node[] = proposalDiff.compositeNodes.map(({ node: n, status }) => {
      const clipPath = computeClipPath(n, compNodeMap, null);
      const diffCls = status !== "unchanged" ? `fb-diff-${status}` : undefined;
      return {
        id: n.id,
        type: n.kind,
        parentId: n.parentId,
        position: n.position,
        width: n.size.width,
        height: n.size.height,
        className: diffCls,
        selected: diffSelectedId === n.id,
        draggable: false,
        zIndex: n.kind === "frame" ? 0 : (n.zIndex ?? (n.kind === "section" ? 2 : 10)),
        style: {
          width: n.size.width,
          height: n.size.height,
          clipPath,
        },
        data:
          n.kind === "frame"
            ? {
                model: { ...n, locked: true },
                isDropTarget: false,
                onUpdateTitle: () => {},
                onToggleLock: () => {},
                onToggleClip: () => {},
                onTidyFrame: () => {},
                onExportFrame: () => {},
                onCompositionChange: () => {},
              }
            : {
                model: n,
                effectiveLocked: true,
                onUpdateNode: () => {},
                onCompositionChange: () => {},
              },
      };
    });

    const pObs = buildObstacleRects(proposalDiff.previewDoc, {}, {});
    const pObsById = new Map(pObs.map((r) => [r.id, r]));
    // Include deleted nodes in anchor lookup so deleted edges still render cleanly.
    for (const { node: n } of proposalDiff.compositeNodes) {
      if (pObsById.has(n.id)) continue;
      const parent = n.parentId ? compNodeMap.get(n.parentId) : undefined;
      pObsById.set(n.id, {
        id: n.id,
        x: (parent ? parent.position.x : 0) + n.position.x,
        y: (parent ? parent.position.y : 0) + n.position.y,
        w: n.size.width,
        h: n.size.height,
      });
    }
    const pClaimed: LabelRect[] = [];
    const pEdges: Edge[] = proposalDiff.compositeEdges.map(({ edge: e, status }) => {
      const sr = pObsById.get(e.source);
      const tr = pObsById.get(e.target);
      let routed: RoutedEdgeResult | undefined;
      if (sr && tr) {
        const sa = portAnchor(sr, e.sourcePort);
        const ta = portAnchor(tr, e.targetPort);
        routed = routeObstacleAvoidingEdge({
          sourceId: e.source,
          targetId: e.target,
          sourceX: sa.x,
          sourceY: sa.y,
          sourcePort: e.sourcePort,
          targetX: ta.x,
          targetY: ta.y,
          targetPort: e.targetPort,
          style: e.style,
          obstacles: pObs,
          label: e.label,
          claimedLabels: pClaimed,
        });
      }
      return {
        id: e.id,
        type: "connector",
        source: e.source,
        sourceHandle: e.sourcePort,
        target: e.target,
        targetHandle: e.targetPort,
        selected: false,
        zIndex: 20,
        data: {
          model: e,
          routedPath: routed?.path,
          routedLabelX: routed?.labelX,
          routedLabelY: routed?.labelY,
          diffStatus: status === "unchanged" ? undefined : status,
          onUpdateLabel: () => {},
          onCompositionChange: () => {},
        },
      };
    });

    return { previewRfNodes: pNodes, previewRfEdges: pEdges };
  }, [diffSelectedId, proposalDiff]);

  const handleAutoRouteEdge = useCallback(
    (edgeId: string) => {
      if (!doc || readOnly) return;
      const edge = doc.edges.find((e) => e.id === edgeId);
      if (!edge) return;
      const sr = obstacleRects.find((r) => r.id === edge.source);
      const tr = obstacleRects.find((r) => r.id === edge.target);
      if (!sr || !tr) return;
      const best = pickBestPorts(sr, tr, obstacleRects);
      const patch: Partial<Omit<ConnectorEdge, "id" | "source" | "target">> = {
        sourcePort: best.sourcePort,
        targetPort: best.targetPort,
        ...(edge.style === "straight" ? { style: "orthogonal" as EdgeRouting } : {}),
      };
      const res = cmdUpdateEdge(doc, edgeId, patch);
      if (!res.ok) return;
      if (res.changed) {
        store.commit(res.doc);
        showToast(`Auto-routed (${best.sourcePort} → ${best.targetPort})`);
      } else {
        showToast("Ports are already optimal");
      }
    },
    [doc, obstacleRects, readOnly, showToast, store],
  );

  const rfEdges = useMemo<Edge[]>(() => {
    if (!doc) return [];
    return doc.edges.map((e) => {
      const routed = routedEdgesById.get(e.id);
      return {
        id: e.id,
        type: "connector",
        source: e.source,
        sourceHandle: e.sourcePort,
        target: e.target,
        targetHandle: e.targetPort,
        selected: !presenting && e.id === selectedEdgeId,
        zIndex: 20,
        data: {
          model: e,
          routedPath: routed?.path,
          routedLabelX: routed?.labelX,
          routedLabelY: routed?.labelY,
          onUpdateLabel: (id: string, label: string) =>
            handleUpdateEdge(id, { label: label.trim() || undefined }),
          onEdgeLabelContextMenu: presenting
            ? undefined
            : (ev: React.MouseEvent, edgeId: string) => {
                setSelectedEdgeId(edgeId);
                setSelectedNodeIds([]);
                setCtxMenu({ x: ev.clientX, y: ev.clientY, target: { kind: "edge", edgeId } });
              },
          onInsertNodeMidEdge: presenting || readOnly ? undefined : handleInsertNodeMidEdge,
          onCompositionChange: store.setComposing,
        },
      };
    });
  }, [doc, handleInsertNodeMidEdge, handleUpdateEdge, presenting, readOnly, routedEdgesById, selectedEdgeId, store.setComposing]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      if (!doc || presenting) return;
      let selectionDirty = false;
      const nextSelected = new Set(selectedNodeIds);
      let workingDoc = doc;
      let workingNodesById = nodesById;
      let docChanged = false;
      let stoppedDragging = false;
      const posClearIds: string[] = [];
      const posUpdates: Record<string, { x: number; y: number }> = {};
      const sizeClearIds: string[] = [];
      const sizeUpdates: Record<string, { width: number; height: number }> = {};

      for (const ch of changes) {
        if (ch.type === "select") {
          selectionDirty = true;
          if (ch.selected) {
            nextSelected.add(ch.id);
            setSelectedEdgeId(null);
            const node = workingNodesById.get(ch.id);
            if (node?.kind === "frame") setActiveFrameId(node.id);
          } else {
            nextSelected.delete(ch.id);
          }
        } else if (readOnly) {
          continue;
        } else if (ch.type === "position" && ch.position) {
          if (ch.dragging === undefined && resizingIdsRef.current.has(ch.id)) {
            posUpdates[ch.id] = ch.position;
            continue;
          }
          if (ch.dragging) {
            posUpdates[ch.id] = ch.position;
            setDraggingNodeId(ch.id);
            store.setDragging(true);
            const node = workingNodesById.get(ch.id);
            if (node && node.kind !== "frame") {
              const tempNode = { ...node, position: ch.position };
              const center = getNodeCenterWorld(tempNode, workingNodesById);
              const hit = findFrameAtPoint(center, workingDoc.nodes);
              setDropTargetFrameId(hit && hit.id !== node.parentId ? hit.id : null);

              // Compute alignment snap guides (Lucidchart/Miro feel, 6px tolerance).
              const p = node.parentId ? workingNodesById.get(node.parentId) : undefined;
              const wx = (p ? p.position.x : 0) + ch.position.x;
              const wy = (p ? p.position.y : 0) + ch.position.y;
              const w = node.size.width;
              const h = node.size.height;
              const myXs = [wx, wx + w / 2, wx + w];
              const myYs = [wy, wy + h / 2, wy + h];
              const vSet = new Set<number>();
              const hSet = new Set<number>();
              for (const sib of workingDoc.nodes) {
                if (sib.id === node.id || sib.kind === "frame") continue;
                const sp = sib.parentId ? workingNodesById.get(sib.parentId) : undefined;
                const sx = (sp ? sp.position.x : 0) + sib.position.x;
                const sy = (sp ? sp.position.y : 0) + sib.position.y;
                const sibXs = [sx, sx + sib.size.width / 2, sx + sib.size.width];
                const sibYs = [sy, sy + sib.size.height / 2, sy + sib.size.height];
                for (const mx of myXs) {
                  for (const ox of sibXs) {
                    if (Math.abs(mx - ox) <= 6) vSet.add(ox);
                  }
                }
                for (const my of myYs) {
                  for (const oy of sibYs) {
                    if (Math.abs(my - oy) <= 6) hSet.add(oy);
                  }
                }
              }
              setGuides({
                vertical: [...vSet].slice(0, 3),
                horizontal: [...hSet].slice(0, 3),
              });
            }
          } else {
            stoppedDragging = true;
            posClearIds.push(ch.id);

            const moveRes = cmdMoveNode(workingDoc, ch.id, ch.position);
            if (!moveRes.ok) {
              showToast(moveRes.reason);
              continue;
            }

            let stepDoc = moveRes.doc;
            let didChange = moveRes.changed;
            let stepMap = indexNodes(stepDoc.nodes);
            const movedNode = stepMap.get(ch.id);
            if (movedNode && movedNode.kind !== "frame") {
              const center = getNodeCenterWorld(movedNode, stepMap);
              const hit = findFrameAtPoint(center, stepDoc.nodes);
              const targetParentId = hit?.id;
              if (targetParentId !== movedNode.parentId) {
                const repRes = cmdReparentNode(stepDoc, ch.id, targetParentId);
                if (!repRes.ok) {
                  showToast(repRes.reason);
                  continue;
                }
                stepDoc = repRes.doc;
                stepMap = indexNodes(stepDoc.nodes);
                didChange = didChange || repRes.changed;
              }
            }

            // Feature #6: Alt + Drag quick-clone leaves an exact copy at the original spot.
            const altMeta = altDragRef.current;
            if (altMeta && altMeta.id === ch.id) {
              altDragRef.current = null;
              if (altMeta.altHeld && didChange && altMeta.snapshot.kind !== "frame") {
                const cloneNode: BoardNode = {
                  ...structuredClone(altMeta.snapshot),
                  id: generateId("n"),
                  locked: false,
                } as BoardNode;
                const cloneRes = cmdAddNode(stepDoc, cloneNode);
                if (cloneRes.ok) {
                  stepDoc = cloneRes.doc;
                  stepMap = indexNodes(stepDoc.nodes);
                  didChange = true;
                  showToast("Cloned node (Alt+Drag)");
                }
              }
            }
            if (didChange) {
              workingDoc = stepDoc;
              workingNodesById = stepMap;
              docChanged = true;
            }
          }
        } else if (ch.type === "dimensions" && ch.dimensions && ch.resizing !== undefined) {
          if (ch.resizing) {
            resizingIdsRef.current.add(ch.id);
            sizeUpdates[ch.id] = ch.dimensions;
          } else {
            resizingIdsRef.current.delete(ch.id);
            sizeClearIds.push(ch.id);
            posClearIds.push(ch.id);
            const livePos = posUpdates[ch.id] ?? livePositionsRef.current[ch.id];
            const res = cmdResizeNode(workingDoc, ch.id, ch.dimensions, livePos);
            if (res.ok && res.changed) {
              workingDoc = res.doc;
              workingNodesById = indexNodes(workingDoc.nodes);
              docChanged = true;
            } else if (!res.ok) {
              showToast(res.reason);
            }
          }
        }
      }

      if (Object.keys(posUpdates).length > 0 || posClearIds.length > 0) {
        setLivePositions((prev) => {
          const next = { ...prev, ...posUpdates };
          for (const id of posClearIds) delete next[id];
          livePositionsRef.current = next;
          return next;
        });
      }
      if (Object.keys(sizeUpdates).length > 0 || sizeClearIds.length > 0) {
        setLiveSizes((prev) => {
          const next = { ...prev, ...sizeUpdates };
          for (const id of sizeClearIds) delete next[id];
          return next;
        });
      }
      if (stoppedDragging) {
        store.setDragging(false);
        setDraggingNodeId(null);
        setDropTargetFrameId(null);
        setGuides({ vertical: [], horizontal: [] });
      }
      if (docChanged) {
        store.commit(workingDoc);
      }

      if (selectionDirty) {
        setSelectedNodeIds([...nextSelected]);
      }
    },
    [doc, nodesById, presenting, readOnly, selectedNodeIds, showToast, store],
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!doc || !conn.source || !conn.target) return;
      const edge: ConnectorEdge = {
        ...defaultEdgeStyleRef.current,
        id: generateId("e"),
        source: conn.source,
        sourcePort: normalizePort(conn.sourceHandle, "right"),
        target: conn.target,
        targetPort: normalizePort(conn.targetHandle, "left"),
        style: defaultEdgeStyleRef.current.style ?? "orthogonal",
        arrowEnd: defaultEdgeStyleRef.current.arrowEnd ?? "arrow",
      };
      const res = cmdAddEdge(doc, edge);
      if (res.ok && res.changed) {
        store.commit(res.doc);
        setSelectedEdgeId(edge.id);
        setSelectedNodeIds([]);
      }
    },
    [doc, store],
  );

  if (store.loading) {
    return (
      <div className="empty-state" style={{ margin: 40 }}>
        Loading board...
      </div>
    );
  }
  if (store.loadError || !doc) {
    return (
      <div className="dashboard">
        <div className="alert alert-error">
          <span>{store.loadError || "Board not found."}</span>
          <button type="button" className="btn btn-sm" onClick={onBack}>
            Back to Boards
          </button>
        </div>
      </div>
    );
  }

  const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) : undefined;
  const selectedEdge = selectedEdgeId
    ? doc.edges.find((e) => e.id === selectedEdgeId)
    : undefined;

  const statusMeta = {
    saved: { cls: "status-saved", text: `Saved · v${store.version}` },
    dirty: { cls: "status-dirty", text: `Unsaved · v${store.version}` },
    saving: { cls: "status-saving", text: "Saving..." },
    conflict: { cls: "status-conflict", text: `Conflict · v${store.version}` },
    error: { cls: "status-error", text: "Save error" },
  }[store.saveState];

  return (
    <div className="workspace">
      {!presenting && (
        <DrawioMenubar
          boardId={doc.id}
          boardTitle={doc.title}
          activeBranch={activeBranch}
          version={store.version}
          readOnly={readOnly}
          saveCls={statusMeta.cls}
          saveText={statusMeta.text}
          canSave={store.saveState !== "saving" && store.saveState !== "conflict"}
          canUndo={store.canUndo}
          canRedo={store.canRedo}
          specMode={specMode}
          pendingProposals={pendingProposals}
          lintWarnings={boardLint?.summary.warnings ?? 0}
          lintRecommendations={boardLint?.summary.recommendations ?? 0}
          depthScore={boardLint?.summary.depthScore ?? 100}
          lens={activeLens}
          lintOpen={lintOpen}
          previewActive={isPreviewMode}
          timerText={timer?.running ? formatClock(remainingMs) : null}
          peers={presence.peers}
          selfPeerId={presence.identity.peerId}
          onBack={onBack}
          onTitleChange={(title) => {
            if (!readOnly) store.commit({ ...doc, title });
          }}
          onComposing={(c) => store.setComposing(c)}
          onSave={() => void store.saveNow()}
          onUndo={store.undo}
          onRedo={store.redo}
          onOpenSearch={() => setSearchOpen(true)}
          onToggleSpec={() => setSpecMode((v) => !v)}
          onToggleLint={() => setLintOpen((v) => !v)}
          onPresent={() => {
            setSpecMode(false);
            startPresentation();
          }}
          onToggleMiniMap={() => setShowMiniMap((v) => !v)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenDocs={onOpenDocs}
          onOpenHistory={() => setDrawerTab("history")}
          onOpenProposals={() => setDrawerTab("proposals")}
          onOpenTimer={() => setDrawerTab("workshop")}
          onOpenBranches={() => setBranchModalOpen(true)}
          onOpenIntegrations={() => {
            if (!readOnly) setIntegrationsOpen(true);
          }}
          onCopyShareUrl={(mode) => void copyShareUrl(mode)}
          onJumpToPeer={(p) => {
            if (p.focusFrameId) focusFrame(p.focusFrameId);
            else if (p.focusNodeId) focusNode(p.focusNodeId, true);
          }}
        />
      )}

      {!presenting && store.conflict && (
        <div className="conflict-banner" data-testid="conflict-banner">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <AlertTriangle size={15} />
            <strong>Version conflict:</strong> another session saved{" "}
            <code>v{store.conflict.serverVersion}</code>. Your local edits are safe.
          </span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-sm" onClick={store.downloadMyCopyJson}>
              Download my copy (JSON)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                const newId = await store.saveAsNewBoard();
                if (newId) onOpenBoard(newId);
                else showToast("Could not save as new board");
              }}
            >
              Save as new board
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void store.reloadLatest()}>
              Reload latest
            </button>
          </div>
        </div>
      )}

      {!presenting && store.saveError && !store.conflict && (
        <div className="conflict-banner">
          <span>{store.saveError}</span>
          <button type="button" className="btn btn-sm" onClick={() => void store.saveNow()}>
            Retry save
          </button>
        </div>
      )}

      <div className="workspace-body">
        {specMode ? (
          <Suspense fallback={<div className="drawer-empty">Loading Spec View…</div>}>
            <SpecDocView
              doc={doc}
              version={store.version}
              onBackToCanvas={() => setSpecMode(false)}
              onJumpToFrame={(frameId) => {
                setSpecMode(false);
                window.requestAnimationFrame(() => focusFrame(frameId));
              }}
              onNotify={showToast}
            />
          </Suspense>
        ) : (
        <main
          className="canvas-area"
          onDragOver={readOnly ? undefined : handleCanvasDragOver}
          onDragLeave={() => setDropTargetFrameId(null)}
          onDrop={readOnly ? undefined : handleCanvasDrop}
          onMouseMove={(e) => {
            if (presenting) return;
            const cx = e.clientX;
            const cy = e.clientY;
            presence.sendUpdate({
              cursor: () => rf.screenToFlowPosition({ x: cx, y: cy }),
              focusFrameId: activeFrameId,
            });
          }}
        >
          <ReactFlow
            nodes={isPreviewMode ? previewRfNodes : rfNodes}
            edges={isPreviewMode ? previewRfEdges : rfEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionMode={ConnectionMode.Loose}
            nodesConnectable={!readOnly && !presenting && !isPreviewMode}
            snapToGrid
            snapGrid={[8, 8]}
            panOnDrag={presenting || readOnly || isPreviewMode || spacePanning || toolMode === "pan" ? true : [1, 2]}
            selectionOnDrag={!presenting && !readOnly && !isPreviewMode && !spacePanning && toolMode === "select"}
            onNodeClick={
              isPreviewMode
                ? (_ev, node) => {
                    setDiffSelectedId(node.id);
                  }
                : undefined
            }
            onNodeDragStart={(event, node) => {
              if (readOnly || presenting || node.type === "frame") {
                altDragRef.current = null;
                return;
              }
              const altHeld = Boolean((event as MouseEvent).altKey);
              if (!altHeld) {
                altDragRef.current = null;
                return;
              }
              const src = nodesById.get(node.id);
              if (src) {
                altDragRef.current = {
                  id: node.id,
                  snapshot: structuredClone(src),
                  altHeld: true,
                };
              }
            }}
            onNodesChange={onNodesChange}
            onEdgesChange={(changes) => {
              if (presenting || readOnly) return;
              for (const ch of changes) {
                if (ch.type === "select" && ch.selected) {
                  setSelectedEdgeId(ch.id);
                  setSelectedNodeIds([]);
                }
              }
            }}
            onConnect={readOnly ? undefined : onConnect}
            onPaneContextMenu={(event) => {
              if (presenting || store.isComposingRef.current) return;
              event.preventDefault();
              setRailPopover(null);
              const worldPos = rf.screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
              });
              setCtxMenu({ x: event.clientX, y: event.clientY, target: { kind: "pane", worldPos } });
            }}
            onNodeContextMenu={(event, node) => {
              if (presenting || store.isComposingRef.current) return;
              const t = event.target as HTMLElement | null;
              if (
                t &&
                (t.tagName === "INPUT" ||
                  t.tagName === "TEXTAREA" ||
                  t.tagName === "SELECT" ||
                  t.isContentEditable)
              ) {
                return;
              }
              event.preventDefault();
              setRailPopover(null);
              if (selectedNodeIds.length >= 2 && selectedNodeIds.includes(node.id)) {
                setCtxMenu({
                  x: event.clientX,
                  y: event.clientY,
                  target: { kind: "selection", nodeIds: selectedNodeIds },
                });
                return;
              }
              setSelectedNodeIds([node.id]);
              setSelectedEdgeId(null);
              const worldPos = rf.screenToFlowPosition({
                x: event.clientX,
                y: event.clientY,
              });
              setCtxMenu({
                x: event.clientX,
                y: event.clientY,
                target: { kind: "node", nodeId: node.id, worldPos },
              });
            }}
            onSelectionContextMenu={(event, nodes) => {
              if (presenting || store.isComposingRef.current || nodes.length < 2) return;
              event.preventDefault();
              setRailPopover(null);
              const ids = nodes.map((n) => n.id);
              setSelectedNodeIds(ids);
              setSelectedEdgeId(null);
              setCtxMenu({
                x: event.clientX,
                y: event.clientY,
                target: { kind: "selection", nodeIds: ids },
              });
            }}
            onEdgeContextMenu={(event, edge) => {
              if (presenting || store.isComposingRef.current) return;
              event.preventDefault();
              setRailPopover(null);
              setSelectedEdgeId(edge.id);
              setSelectedNodeIds([]);
              setCtxMenu({
                x: event.clientX,
                y: event.clientY,
                target: { kind: "edge", edgeId: edge.id },
              });
            }}
            onPaneClick={() => {
              setCtxMenu(null);
              setSelectedNodeIds([]);
              setSelectedEdgeId(null);
              setDiffSelectedId(null);
              setRailPopover(null);
            }}
            defaultViewport={doc.viewport}
            minZoom={0.15}
            maxZoom={3}
            deleteKeyCode={null}
            fitView={doc.nodes.length > 0 && !initialFrameId}
          >
            <ConnectorMarkerDefs edges={doc.edges} />
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#CBD5E1" />
            {(guides.vertical.length > 0 || guides.horizontal.length > 0) && (
              <AlignmentGuides guides={guides} />
            )}
            {!presenting && presence.remotePeers.length > 0 && (
              <RemoteCursors peers={presence.remotePeers} />
            )}
            {!presenting && (
              <>
                <ZoomBar
                  showMiniMap={showMiniMap}
                  onToggleMiniMap={() => setShowMiniMap((v) => !v)}
                  onOpenShortcuts={() => setShortcutsOpen(true)}
                />
                {showMiniMap && (
                  <MiniMap
                    zoomable
                    pannable
                    nodeStrokeWidth={2}
                    style={{
                      width: 136,
                      height: 84,
                      bottom: 16,
                      right: 16,
                      border: "1px solid #E2E8F0",
                      borderRadius: 10,
                      overflow: "hidden",
                      boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                    }}
                  />
                )}
              </>
            )}
          </ReactFlow>

          {/* Floating Miro-style Left Vertical Tool Rail */}
          {!presenting && !readOnly && (
            <nav className="tool-rail" aria-label="Board tools" data-testid="tool-rail">
              <button
                type="button"
                className={`tool-rail-btn ${toolMode === "select" ? "active" : ""}`}
                onClick={() => setToolMode("select")}
                title="Select / Marquee (V)"
              >
                <MousePointer2 size={17} />
              </button>
              <button
                type="button"
                className={`tool-rail-btn ${toolMode === "pan" ? "active" : ""}`}
                onClick={() => setToolMode("pan")}
                title="Pan canvas (H)"
              >
                <Hand size={17} />
              </button>

              <div className="tool-rail-divider" />

              <button
                type="button"
                className="tool-rail-btn"
                draggable
                onDragStart={(e) => startDragItem(e, "frame")}
                onClick={() => handleAddComponent("frame")}
                title="Add Frame (F) — or drag"
                data-testid="rail-add-frame"
              >
                <Frame size={17} />
              </button>

              <div className="tool-popover-wrap">
                <button
                  type="button"
                  className={`tool-rail-btn ${railPopover === "sticky" ? "active" : ""}`}
                  draggable
                  onDragStart={(e) => startDragItem(e, "sticky", lastStickyTone)}
                  onClick={() => setRailPopover((p) => (p === "sticky" ? null : "sticky"))}
                  title="Sticky Note (N) — click or drag"
                  data-testid="rail-sticky-btn"
                >
                  <StickyNote size={17} />
                </button>
                {railPopover === "sticky" && (
                  <div className="tool-popover" data-testid="sticky-popover">
                    <div className="drawer-hint">Click or drag into a frame</div>
                    <div className="sticky-swatch-row">
                      {(Object.keys(STICKY_TONES) as StickyTone[]).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          className="sticky-swatch-btn"
                          draggable
                          onDragStart={(e) => startDragItem(e, "sticky", tone)}
                          onClick={() => {
                            setLastStickyTone(tone);
                            handleAddComponent("sticky", tone);
                          }}
                          style={{
                            background: STICKY_TONES[tone].bg,
                            borderTop: `5px solid ${STICKY_TONES[tone].bar}`,
                          }}
                          title={`Add ${tone} sticky note`}
                          data-testid={`sticky-tone-${tone}`}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="tool-popover-wrap">
                <button
                  type="button"
                  className={`tool-rail-btn ${railPopover === "shapes" ? "active" : ""}`}
                  onClick={() => setRailPopover((p) => (p === "shapes" ? null : "shapes"))}
                  title="Formal UML / Flowchart Shapes"
                  data-testid="rail-shapes-btn"
                >
                  <Shapes size={17} />
                </button>
                {railPopover === "shapes" && (
                  <div className="tool-popover" data-testid="shapes-popover">
                    <div className="drawer-hint">Click or drag into a frame</div>
                    {(
                      [
                        { kind: "uml.service", label: "Service", Icon: Box },
                        { kind: "uml.decision", label: "Decision", Icon: GitBranch },
                        { kind: "uml.database", label: "Database", Icon: Database },
                        { kind: "uml.actor", label: "Actor", Icon: User },
                      ] as const
                    ).map(({ kind, label, Icon }) => (
                      <button
                        key={kind}
                        type="button"
                        className="shape-item-btn"
                        draggable
                        onDragStart={(e) => startDragItem(e, kind)}
                        onClick={() => handleAddComponent(kind)}
                      >
                        <Icon size={15} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="tool-popover-wrap">
                <button
                  type="button"
                  className={`tool-rail-btn ${railPopover === "cloud" ? "active" : ""}`}
                  onClick={() => setRailPopover((p) => (p === "cloud" ? null : "cloud"))}
                  title="Cloud & Platform Services (GCP, AWS, Azure, Cloudflare, K8s, AI/Data)"
                  data-testid="rail-cloud-btn"
                >
                  <Cloud size={17} />
                </button>
                {railPopover === "cloud" && (
                  <div className="tool-popover cloud-popover">
                    <div className="drawer-hint">Pick a provider → specific service (click or drag)</div>
                    <CloudServicePicker
                      onSelectService={(svc) => handleInsertCloudService(svc)}
                      onDragStartService={(e, svc) => {
                        e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ cloudService: svc }));
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                className="tool-rail-btn"
                draggable
                onDragStart={(e) => startDragItem(e, "card")}
                onClick={() => handleAddComponent("card")}
                title="Add Structured Card"
                data-testid="rail-add-card"
              >
                <FileText size={17} />
              </button>

              <div className="tool-popover-wrap">
                <button
                  type="button"
                  className={`tool-rail-btn ${railPopover === "components" ? "active" : ""}`}
                  onClick={() => setRailPopover((p) => (p === "components" ? null : "components"))}
                  title="Structured Components (Checklist, Kanban, Table, Markdown)"
                  data-testid="rail-components-btn"
                >
                  <LayoutGrid size={17} />
                </button>
                {railPopover === "components" && (
                  <div
                    className="tool-popover"
                    style={{ maxHeight: "72vh", overflowY: "auto", minWidth: 224 }}
                    data-testid="components-popover"
                  >
                    <div className="drawer-hint">Click or drag into a frame</div>
                    <div className="tool-popover-section-label">Planning &amp; Docs</div>
                    {(
                      [
                        { kind: "checklist", label: "Checklist", Icon: CheckSquare },
                        { kind: "kanban", label: "Mini Kanban", Icon: Columns3 },
                        { kind: "table", label: "Editable Table", Icon: Table2 },
                        { kind: "doc.markdown", label: "Markdown Doc", Icon: FileCode2 },
                        { kind: "code", label: "Code Block", Icon: Code2 },
                        { kind: "callout", label: "Callout / ADR", Icon: MessageSquare },
                        { kind: "section", label: "Zone / Subnet", Icon: Layers },
                        { kind: "timeline", label: "Timeline", Icon: CalendarRange },
                      ] as const
                    ).map(({ kind, label, Icon }) => (
                      <button
                        key={kind}
                        type="button"
                        className="shape-item-btn"
                        draggable
                        onDragStart={(e) => startDragItem(e, kind)}
                        onClick={() => handleAddComponent(kind)}
                        data-testid={`comp-${kind}`}
                      >
                        <Icon size={15} />
                        <span>{label}</span>
                      </button>
                    ))}
                    <div className="tool-popover-section-label" style={{ borderTop: "1px solid #E2E8F0", marginTop: 4, paddingTop: 7 }}>
                      Astrolab Formal &amp; Play
                    </div>
                    {(
                      [
                        { kind: "html.widget", label: "Interactive HTML / Play", Icon: PlaySquare },
                        { kind: "adr.card", label: "ADR Decision Card", Icon: FileText },
                        { kind: "evidence.card", label: "Evidence & Metric Gate", Icon: Scale },
                        { kind: "er.entity", label: "ER Data Entity", Icon: Database },
                        { kind: "diagram.sequence", label: "Sequence Stepper", Icon: ArrowLeftRight },
                        { kind: "diagram.state", label: "State Machine Stepper", Icon: GitBranch },
                        { kind: "animation.shot", label: "Storyboard Shot", Icon: Film },
                      ] as const
                    ).map(({ kind, label, Icon }) => (
                      <button
                        key={kind}
                        type="button"
                        className="shape-item-btn"
                        draggable
                        onDragStart={(e) => startDragItem(e, kind)}
                        onClick={() => handleAddComponent(kind)}
                        data-testid={`comp-${kind}`}
                      >
                        <Icon size={15} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="tool-popover-wrap">
                <button
                  type="button"
                  className={`tool-rail-btn ${railPopover === "emoji" ? "active" : ""}`}
                  onClick={() => setRailPopover((p) => (p === "emoji" ? null : "emoji"))}
                  title="Emoji Stamps & GIF / Images"
                  data-testid="rail-emoji-btn"
                >
                  <Smile size={17} />
                </button>
                {railPopover === "emoji" && (
                  <EmojiMediaPopover
                    onPickEmoji={handleInsertEmoji}
                    onInsertMedia={(payload) => handleInsertMedia(payload)}
                    onError={showToast}
                  />
                )}
              </div>

              <div className="tool-rail-divider" />

              <button
                type="button"
                className={`tool-rail-btn ${drawerTab === "frames" ? "active" : ""}`}
                onClick={() => toggleDrawer("frames")}
                title="Frames Outline (toggle floating panel)"
                data-testid="rail-tab-frames"
              >
                <Layers size={17} />
              </button>
              <button
                type="button"
                className={`tool-rail-btn ${drawerTab === "templates" ? "active" : ""}`}
                onClick={() => toggleDrawer("templates")}
                title="Formal Frame Templates"
                data-testid="rail-tab-templates"
              >
                <LayoutTemplate size={17} />
              </button>
              <button
                type="button"
                className={`tool-rail-btn ${drawerTab === "workshop" ? "active" : ""}`}
                onClick={() => toggleDrawer("workshop")}
                title="Comments, Voting & Shared Timer"
                data-testid="rail-tab-workshop"
              >
                <MessageSquare size={17} />
                {openCommentsCount > 0 && <span className="rail-badge">{openCommentsCount}</span>}
              </button>
              <button
                type="button"
                className={`tool-rail-btn ${drawerTab === "history" ? "active" : ""}`}
                onClick={() => toggleDrawer("history")}
                title="Revision History & Rollback"
                data-testid="rail-tab-history"
              >
                <History size={17} />
              </button>
              <button
                type="button"
                className={`tool-rail-btn ${drawerTab === "proposals" ? "active" : ""}`}
                onClick={() => toggleDrawer("proposals")}
                title="AI Agent Proposals Review"
                data-testid="rail-tab-proposals"
              >
                <GitPullRequest size={17} />
                {pendingProposals > 0 && (
                  <span className="rail-badge" data-testid="proposal-badge">
                    {pendingProposals}
                  </span>
                )}
              </button>
            </nav>
          )}

          {/* Floating Collapsible Drawer (default CLOSED for full-bleed canvas!) */}
          {!presenting && drawerTab && (
            <aside className="sidebar-left" data-testid={`drawer-${drawerTab}`}>
              {drawerTab === "frames" && (
                <div className="drawer-section">
                  <div className="panel-header">
                    <span>Frames ({frames.length})</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => handleAddComponent("frame")}
                        title="Add frame"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => setDrawerTab(null)}
                        title="Collapse sidebar"
                        data-testid="drawer-close-btn"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                  <div className="frame-list">
                    {frames.length === 0 ? (
                      <div className="drawer-empty">
                        No frames yet. Click Frame on the rail or press <code>F</code>.
                      </div>
                    ) : (
                      frames.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`frame-list-item ${activeFrameId === f.id ? "active" : ""}`}
                          onClick={() => focusFrame(f.id)}
                        >
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            <span className="frame-list-badge" style={{ marginRight: 6 }}>
                              {String(f.data.order + 1).padStart(2, "0")}
                            </span>
                            {f.data.title}
                          </span>
                          {f.locked && <Lock size={12} color="#B45309" />}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {drawerTab === "templates" && (
                <div className="drawer-section">
                  <div className="panel-header">
                    <span>Templates</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={() => setDrawerTab(null)}
                      title="Collapse sidebar"
                    >
                      ×
                    </button>
                  </div>
                  <div className="drawer-scroll">
                    <div className="template-card">
                      <div className="template-card-title">API Architecture Flow</div>
                      <div className="template-card-desc">
                        Actor → Service → Database auto-tidied left-to-right.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("arch")}>
                        Insert Frame
                      </button>
                    </div>
                    <div className="template-card">
                      <div className="template-card-title">Sprint Planning Notes</div>
                      <div className="template-card-desc">
                        4 color-coded sticky notes in a clean grid.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("sprint")}>
                        Insert Frame
                      </button>
                    </div>
                    <div className="template-card">
                      <div className="template-card-title">PDLC Decision Brief</div>
                      <div className="template-card-desc">
                        Evidence Card paired with a Go/Stop Decision gate.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("decision")}>
                        Insert Frame
                      </button>
                    </div>
                    <div className="template-card">
                      <div className="template-card-title">CEO · Strategic Bet &amp; Kill-Gate</div>
                      <div className="template-card-desc">
                        Buyer → Bet → Go/Kill Gate with alternatives &amp; KPI baseline.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("ceo-bet")}>
                        Insert Frame
                      </button>
                    </div>
                    <div className="template-card">
                      <div className="template-card-title">CFO · Unit Economics &amp; Spend Gate</div>
                      <div className="template-card-desc">
                        Revenue → COGS → Ledger → Spend Gate with actuals vs estimates.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("cfo-unit-econ")}>
                        Insert Frame
                      </button>
                    </div>
                    <div className="template-card">
                      <div className="template-card-title">CMO · GTM Funnel &amp; Experiment Gate</div>
                      <div className="template-card-desc">
                        ICP → Channel/Offer → CRM → Scale/Stop Gate with CAC cap.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("cmo-gtm")}>
                        Insert Frame
                      </button>
                    </div>
                    <div className="template-card">
                      <div className="template-card-title">COO · Operating Flow &amp; SLA Handover</div>
                      <div className="template-card-desc">
                        Customer → Delivery/SOP → Ops Record → SLA Escalation Gate.
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => insertTemplate("coo-ops")}>
                        Insert Frame
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === "workshop" && (
                <WorkshopDrawer
                  doc={doc}
                  subTab={workshopSubTab}
                  readOnly={readOnly}
                  onSubTabChange={setWorkshopSubTab}
                  selectedNodeId={selectedNodeId}
                  timer={timer}
                  remainingMs={remainingMs}
                  onCommit={store.commit}
                  onJumpToNode={(id) => focusNode(id, true)}
                  onTimerAction={handleTimerAction}
                  onClose={() => setDrawerTab(null)}
                />
              )}

              {drawerTab === "history" && (
                <Suspense fallback={<div className="drawer-empty">Loading History…</div>}>
                  <HistoryDrawer
                    boardId={doc.id}
                    currentVersion={store.version}
                    readOnly={readOnly}
                    onRestored={store.reloadLatest}
                    onNotify={showToast}
                    onClose={() => setDrawerTab(null)}
                  />
                </Suspense>
              )}

              {drawerTab === "proposals" && (
                <Suspense fallback={<div className="drawer-empty">Loading Proposals…</div>}>
                  <ProposalDrawer
                    boardId={doc.id}
                    doc={doc}
                    currentVersion={store.version}
                    frames={frames}
                    initialProposalId={initialProposalId}
                    activePreviewId={previewProposal?.id ?? null}
                    activePreviewDiff={proposalDiff}
                    excludedOpIndices={excludedOpIndices}
                    refreshKey={proposalRefreshKey}
                    readOnly={readOnly}
                    isDirty={store.saveState === "dirty"}
                    onFocusFrame={focusFrame}
                    onPreviewProposal={handleSetPreviewProposal}
                    onToggleOpIndex={handleTogglePreviewOp}
                    onFlushBeforeApply={store.saveNow}
                    onApplied={store.reloadLatest}
                    onPendingCountChange={setPendingProposals}
                    onNotify={showToast}
                    onClose={() => setDrawerTab(null)}
                  />
                </Suspense>
              )}
            </aside>
          )}

          {/* Visual PR Preview Floating Banner */}
          {!presenting && previewProposal && (
            <div className="visual-pr-banner" data-testid="visual-pr-banner">
              <div className="visual-pr-left">
                <span className="visual-pr-tag">VISUAL PR</span>
                <strong>{previewProposal.actor}:</strong>
                <span className="visual-pr-summary">{previewProposal.summary}</span>
                {proposalDiff && proposalDiff.ok ? (
                  <span className="visual-pr-pills">
                    <span className="vpr-pill added">+{proposalDiff.counts.addedNodes}n / +{proposalDiff.counts.addedEdges}e</span>
                    <span className="vpr-pill modified">~{proposalDiff.counts.modifiedNodes}n / ~{proposalDiff.counts.modifiedEdges}e</span>
                    <span className="vpr-pill deleted">-{proposalDiff.counts.deletedNodes}n / -{proposalDiff.counts.deletedEdges}e</span>
                    <span className="vpr-pill lint">
                      {activeLensMeta.shortBadge} {proposalDiff.lintBefore.summary.depthScore}% → {proposalDiff.lintAfter.summary.depthScore}%
                    </span>
                  </span>
                ) : proposalDiff && !proposalDiff.ok ? (
                  <span className="vpr-pill deleted">{proposalDiff.details}</span>
                ) : null}
              </div>
              <div className="visual-pr-actions">
                {!readOnly && proposalDiff?.ok && excludedOpIndices.size > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => {
                      store.commit(proposalDiff.previewDoc);
                      handleSetPreviewProposal(null);
                      showToast(
                        `Applied ${previewProposal.ops.length - excludedOpIndices.size}/${previewProposal.ops.length} cherry-picked ops locally`,
                      );
                    }}
                    data-testid="visual-pr-apply-cherrypick"
                  >
                    Apply Selected ({previewProposal.ops.length - excludedOpIndices.size}/{previewProposal.ops.length})
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleSetPreviewProposal(null)}
                  data-testid="visual-pr-exit"
                >
                  Exit Preview (Esc)
                </button>
              </div>
            </div>
          )}

          {/* Visual PR Diff Inspector Card (click any node during Visual PR Preview) */}
          {!presenting && isPreviewMode && proposalDiff?.ok && diffSelectedId && (() => {
            const nodeDiff = proposalDiff.nodeDiffsById.get(diffSelectedId);
            const comp = proposalDiff.compositeNodes.find((c) => c.node.id === diffSelectedId);
            if (!comp) return null;
            const bodySpec = (comp.node.data as { body?: string; description?: string }).body
              ?? (comp.node.data as { description?: string }).description;
            return (
              <aside className="sidebar-right" data-testid="visual-pr-diff-inspector">
                <div className="panel-header" style={{ padding: "0 0 8px", borderBottom: "1px solid var(--border-subtle)" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <span className={`vpr-pill ${comp.status}`}>{comp.status.toUpperCase()}</span>
                    <span>{nodeDiff?.title ?? comp.node.id}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => setDiffSelectedId(null)}
                    title="Close diff inspector"
                  >
                    ×
                  </button>
                </div>
                <div style={{ fontSize: 11.5, color: "var(--ink-muted)", marginBottom: 8 }}>
                  <code>{comp.node.kind}</code> · <code>{comp.node.id}</code>
                </div>
                {nodeDiff && nodeDiff.fieldChanges.length > 0 ? (
                  <div className="diff-field-list">
                    {nodeDiff.fieldChanges.map((fc) => (
                      <div key={fc.field} className="diff-field-row">
                        <div className="diff-field-label">{fc.label}</div>
                        <div className="diff-before">− {fc.before}</div>
                        <div className="diff-after">+ {fc.after}</div>
                      </div>
                    ))}
                  </div>
                ) : comp.status === "added" ? (
                  <div className="drawer-hint">New component added by this proposal.</div>
                ) : comp.status === "deleted" ? (
                  <div className="drawer-hint" style={{ color: "#DC2626" }}>
                    This component will be removed if applied.
                  </div>
                ) : (
                  <div className="drawer-hint">Unchanged in this proposal.</div>
                )}
                {bodySpec?.trim() && (
                  <div className="prop-group" style={{ marginTop: 10 }}>
                    <span className="prop-label">Technical Detail</span>
                    <pre className="prop-ops-json" style={{ whiteSpace: "pre-wrap", maxHeight: 220 }}>
                      {bodySpec}
                    </pre>
                  </div>
                )}
              </aside>
            );
          })()}

          {/* Floating C4 Drill-Down Breadcrumb Bar */}
          {!presenting && drillStack.length > 0 && (
            <DrilldownBreadcrumb
              stack={drillStack}
              onBack={handleDrillBack}
              onJumpToCrumb={handleJumpToCrumb}
              onDismiss={() => setDrillStack([])}
            />
          )}

          {/* Multi-Role Depth Lint Panel */}
          {!presenting && lintOpen && boardLint && (
            <LintPopover
              report={boardLint}
              lens={activeLens}
              readOnly={readOnly}
              onChangeLens={handleChangeLens}
              onFocusNode={(nid) => {
                focusNode(nid, true);
                setLintOpen(false);
              }}
              onFocusFrame={(fid) => {
                focusFrame(fid);
                setLintOpen(false);
              }}
              onQuickFix={handleApplyLintQuickFix}
              onClose={() => setLintOpen(false)}
            />
          )}

          {/* Floating Connector Style Bar */}
          {!presenting && !readOnly && selectedEdge && (
            <EdgeStyleBar
              edge={selectedEdge}
              onUpdate={(patch) => handleUpdateEdge(selectedEdge.id, patch)}
              onAutoRoute={() => handleAutoRouteEdge(selectedEdge.id)}
              onReverse={() => handleReverseEdge(selectedEdge.id)}
              onDelete={() => handleDeleteEdgeById(selectedEdge.id)}
              onInsertMid={() => handleInsertNodeMidEdge(selectedEdge.id)}
            />
          )}

          {/* Floating Multi-select Align / Distribute / Duplicate Toolbar */}
          {!presenting && !readOnly && selectedNodeIds.length >= 2 && (
            <div className="floating-align-bar" data-testid="align-bar">
              <span className="fb-tag" style={{ marginRight: 4 }}>
                {selectedNodeIds.length} selected
              </span>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleAlign("left")} title="Align Left">
                <AlignStartVertical size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleAlign("center-h")} title="Align Center H">
                <AlignCenterVertical size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleAlign("right")} title="Align Right">
                <AlignEndVertical size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleAlign("top")} title="Align Top">
                <AlignStartHorizontal size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleAlign("middle-v")} title="Align Middle V">
                <AlignCenterHorizontal size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleAlign("bottom")} title="Align Bottom">
                <AlignEndHorizontal size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleDistribute("horizontal")} title="Distribute Horizontally (3+)">
                <AlignHorizontalDistributeCenter size={15} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => handleDistribute("vertical")} title="Distribute Vertically (3+)">
                <AlignVerticalDistributeCenter size={15} />
              </button>
              <div className="tool-rail-divider" style={{ width: 1, height: 18, margin: "0 4px" }} />
              <button type="button" className="btn btn-ghost btn-icon" onClick={handleDuplicateSelected} title="Duplicate (Ctrl+D)">
                <Copy size={15} />
              </button>
              <button type="button" className="btn btn-danger btn-icon" onClick={handleDeleteSelected} title="Delete selected">
                <Trash2 size={14} />
              </button>
            </div>
          )}

          {/* Floating Right Inspector Card */}
          {!presenting && !readOnly && !isPreviewMode && (selectedNode || selectedEdge) && (
            <aside className="sidebar-right" data-testid="floating-inspector">
              <div
                className="panel-header"
                style={{ padding: "0 0 8px", borderBottom: "1px solid var(--border-subtle)" }}
              >
                <span>
                  {selectedEdge
                    ? "Connector"
                    : selectedNode
                      ? INSPECTOR_TITLES[selectedNode.kind] ?? selectedNode.kind
                      : ""}
                </span>
                <div style={{ display: "flex", gap: 4 }}>
                  {selectedNode && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon"
                      onClick={handleDuplicateSelected}
                      title="Duplicate (Ctrl+D)"
                    >
                      <Copy size={13} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger btn-icon"
                    onClick={handleDeleteSelected}
                    title="Delete selected"
                  >
                    <Trash2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => {
                      setSelectedNodeIds([]);
                      setSelectedEdgeId(null);
                    }}
                    title="Close inspector"
                  >
                    ×
                  </button>
                </div>
              </div>

              {selectedNode?.kind === "frame" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Frame Title</span>
                    <input
                      className="text-input"
                      value={selectedNode.data.title}
                      disabled={Boolean(selectedNode.locked)}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, { title: e.target.value })
                      }
                    />
                  </div>
                  <div className="prop-group">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span className="prop-label">{activeLensMeta.roleCode} Frame Brief</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: 10.5, padding: "1px 6px", height: 22 }}
                        disabled={Boolean(selectedNode.locked)}
                        onClick={() => {
                          const cur = selectedNode.data.description?.trim() ?? "";
                          handleUpdateNodeData(selectedNode.id, {
                            description: cur
                              ? `${cur}\n\n${activeSpecTemplates.frame}`
                              : activeSpecTemplates.frame,
                          });
                        }}
                        data-testid="frame-insert-desc-template-btn"
                      >
                        Insert Template
                      </button>
                    </div>
                    <div className="uml-spec-hint">
                      {activeLensMeta.hints.frameInspectorHint}
                    </div>
                    <textarea
                      className="text-input uml-spec-textarea nodrag nopan nowheel"
                      rows={4}
                      maxLength={1000}
                      disabled={Boolean(selectedNode.locked)}
                      value={selectedNode.data.description ?? ""}
                      placeholder={activeSpecTemplates.frame}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          description: e.target.value || undefined,
                        })
                      }
                      onCompositionStart={() => store.setComposing(true)}
                      onCompositionEnd={() => store.setComposing(false)}
                      data-testid="frame-description-input"
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Tidy Layout</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ flex: 1 }}
                        disabled={Boolean(selectedNode.locked)}
                        onClick={() => handleTidyFrame(selectedNode.id, "flow-lr")}
                      >
                        Flow L→R
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ flex: 1 }}
                        disabled={Boolean(selectedNode.locked)}
                        onClick={() => handleTidyFrame(selectedNode.id, "grid")}
                      >
                        Grid
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ width: "100%", marginTop: 6 }}
                      disabled={Boolean(selectedNode.locked)}
                      onClick={() => handleClusterStickies(selectedNode.id)}
                      data-testid="cluster-stickies-btn"
                    >
                      Cluster Stickies by Color
                    </button>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Background</span>
                    <div className="swatch-row">
                      {["#FFFFFF", "#F8FAFC", "#F0F9FF", "#ECFDF5", "#FFFBEB"].map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          className={`swatch ${selectedNode.data.fill === hex ? "active" : ""}`}
                          style={{ background: hex }}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { fill: hex })}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Export Frame</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      {(["png", "svg", "pdf"] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          className="btn btn-sm"
                          style={{ flex: 1 }}
                          onClick={() => void handleExportFrame(selectedNode.id, fmt)}
                        >
                          {fmt.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {selectedNode && selectedNode.kind.startsWith("uml.") && (
                <UmlInspectorSection
                  node={selectedNode as UmlNode}
                  lens={activeLens}
                  frames={frames}
                  disabled={isNodeLocked(selectedNode, nodesById)}
                  onUpdateData={(patch) => handleUpdateNodeData(selectedNode.id, patch)}
                  onApplyCloudService={(svc) => handleApplyCloudServiceToNode(selectedNode.id, svc)}
                  onDrillDown={(nid, tfid) => handleDrillDown(nid, tfid)}
                  onCreateDetailFrame={readOnly ? undefined : handleCreateDetailFrame}
                  onCompositionChange={store.setComposing}
                />
              )}

              {selectedNode?.kind === "emoji" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Reaction</span>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {["🚀", "👍", "🔥", "🎉", "❤️", "✅", "⚠️", "🤔", "☕", "😂", "💡", "👑"].map((em) => (
                        <button
                          key={em}
                          type="button"
                          className={`btn btn-sm ${selectedNode.data.emoji === em ? "btn-primary" : ""}`}
                          style={{ padding: "3px 6px", fontSize: 16 }}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { emoji: em })}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Caption</span>
                    <input
                      className="text-input"
                      value={selectedNode.data.label || ""}
                      placeholder="Optional caption"
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          label: e.target.value || undefined,
                        })
                      }
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "media" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Image Fit</span>
                    <div style={{ display: "flex", gap: 6 }}>
                      {(["contain", "cover"] as const).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          className={`btn btn-sm ${(selectedNode.data.fit || "contain") === fit ? "btn-primary" : ""}`}
                          style={{ flex: 1, textTransform: "capitalize" }}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { fit })}
                        >
                          {fit}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Caption</span>
                    <input
                      className="text-input"
                      value={selectedNode.data.caption || ""}
                      placeholder="Add caption..."
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          caption: e.target.value || undefined,
                        })
                      }
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "code" && (
                <div className="prop-group">
                  <span className="prop-label">Language</span>
                  <select
                    className="text-input"
                    value={selectedNode.data.language}
                    onChange={(e) =>
                      handleUpdateNodeData(selectedNode.id, { language: e.target.value })
                    }
                  >
                    {(["ts", "js", "py", "go", "rust", "sql", "json", "yaml", "bash", "text"] as const).map(
                      (l) => (
                        <option key={l} value={l}>
                          {l.toUpperCase()}
                        </option>
                      ),
                    )}
                  </select>
                </div>
              )}

              {selectedNode?.kind === "callout" && (
                <div className="prop-group">
                  <span className="prop-label">Tone</span>
                  <div className="swatch-row">
                    {(Object.keys(CALLOUT_TONES) as Array<keyof typeof CALLOUT_TONES>).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        className={`swatch ${selectedNode.data.tone === tone ? "active" : ""}`}
                        style={{ background: CALLOUT_TONES[tone].bar }}
                        title={CALLOUT_TONES[tone].label}
                        onClick={() => handleUpdateNodeData(selectedNode.id, { tone })}
                      />
                    ))}
                  </div>
                </div>
              )}

              {selectedNode?.kind === "section" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Cloud / Platform Badge</span>
                    <select
                      className="text-input"
                      value={selectedNode.data.provider || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleUpdateNodeData(selectedNode.id, {
                          provider: val || undefined,
                          icon: val
                            ? CLOUD_PROVIDER_BY_ID[val as keyof typeof CLOUD_PROVIDER_BY_ID]?.logoKey
                            : undefined,
                        });
                      }}
                    >
                      <option value="">None (Generic Zone)</option>
                      {Object.values(CLOUD_PROVIDER_BY_ID).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortName} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Region / CIDR / Note</span>
                    <input
                      className="text-input"
                      value={selectedNode.data.subtitle || ""}
                      placeholder="10.0.1.0/24 · asia-southeast1"
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          subtitle: e.target.value || undefined,
                        })
                      }
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Inside this group (comma-separated)</span>
                    <input
                      className="text-input"
                      value={(selectedNode.data.items ?? []).join(", ")}
                      placeholder="Auth API, Billing, Worker"
                      onChange={(e) => {
                        const next = e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .slice(0, 20);
                        handleUpdateNodeData(selectedNode.id, {
                          items: next.length > 0 ? next : undefined,
                        });
                      }}
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Zone Tint</span>
                    <div className="swatch-row">
                      {[
                        { tint: "#EFF6FF", border: "#93C5FD", name: "Blue (VPC)" },
                        { tint: "#ECFDF5", border: "#6EE7B7", name: "Green (Public)" },
                        { tint: "#FFFBEB", border: "#FCD34D", name: "Amber (DMZ)" },
                        { tint: "#FFF1F2", border: "#FDA4AF", name: "Rose (Restricted)" },
                        { tint: "#F1F5F9", border: "#94A3B8", name: "Slate (Neutral)" },
                      ].map((z) => (
                        <button
                          key={z.tint}
                          type="button"
                          className={`swatch ${selectedNode.data.tint === z.tint ? "active" : ""}`}
                          style={{ background: z.border }}
                          title={z.name}
                          onClick={() =>
                            handleUpdateNodeData(selectedNode.id, {
                              tint: z.tint,
                              borderColor: z.border,
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                    <input
                      type="checkbox"
                      checked={selectedNode.data.dashed}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, { dashed: e.target.checked })
                      }
                    />
                    Dashed border
                  </label>
                </>
              )}

              {selectedNode?.kind === "card" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Status</span>
                    <select
                      className="text-input"
                      value={selectedNode.data.status || "note"}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          status: e.target.value as CardStatus,
                        })
                      }
                    >
                      <option value="todo">To Do</option>
                      <option value="in_progress">In Progress</option>
                      <option value="review">Review</option>
                      <option value="done">Done</option>
                      <option value="note">Spec Note</option>
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Tag</span>
                    <input
                      className="text-input"
                      value={selectedNode.data.tag || ""}
                      placeholder="slice-1"
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          tag: e.target.value || undefined,
                        })
                      }
                    />
                  </div>
                  <div className="prop-group" data-testid="card-inspector-drilldown">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <span className="prop-label">C4 Drill-Down</span>
                      {selectedNode.data.targetFrameId &&
                        frames.some((f) => f.id === selectedNode.data.targetFrameId) && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ fontSize: 10.5, padding: "1px 6px", height: 22 }}
                            onClick={() =>
                              handleDrillDown(selectedNode.id, selectedNode.data.targetFrameId!)
                            }
                          >
                            <ArrowUpRight size={11} /> Zoom
                          </button>
                        )}
                    </div>
                    <select
                      className="text-input"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.targetFrameId ?? ""}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          targetFrameId: e.target.value || undefined,
                        })
                      }
                    >
                      <option value="">None (no detail frame)</option>
                      {frames
                        .filter((f) => f.id !== selectedNode.parentId)
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {String(f.data.order + 1).padStart(2, "0")} · {f.data.title}
                          </option>
                        ))}
                    </select>
                    {!selectedNode.data.targetFrameId && !readOnly && !isNodeLocked(selectedNode, nodesById) && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ width: "100%", justifyContent: "center", marginTop: 2 }}
                        onClick={() => handleCreateDetailFrame(selectedNode.id)}
                      >
                        <Plus size={12} /> Create &amp; Link Detail Frame
                      </button>
                    )}
                    <span className="prop-label" style={{ marginTop: 6 }}>Inside Items (comma-separated)</span>
                    <InsideItemsInput
                      nodeId={selectedNode.id}
                      items={selectedNode.data.insideItems}
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      placeholder="Module A, Module B"
                      testId="card-inside-items-input"
                      onCommit={(items) =>
                        handleUpdateNodeData(selectedNode.id, { insideItems: items })
                      }
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "html.widget" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Astrolab Interactive Preset</span>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 5 }}>
                      {HTML_WIDGET_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`btn btn-sm ${selectedNode.data.preset === preset.id ? "btn-primary" : ""}`}
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          style={{ justifyContent: "center", fontSize: 11, padding: "4px 6px" }}
                          onClick={() =>
                            handleUpdateNodeData(selectedNode.id, {
                              preset: preset.id,
                              title: preset.label,
                              description: preset.description,
                              html: preset.html,
                            })
                          }
                          data-testid={`html-preset-${preset.id}`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Accent</span>
                    <div className="swatch-row">
                      {FORMAL_ACCENTS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={`swatch ${selectedNode.data.accentColor === color ? "active" : ""}`}
                          style={{ background: color }}
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { accentColor: color })}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Description / Info</span>
                    <input
                      className="text-input"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.description ?? ""}
                      placeholder="Short note shown above the widget…"
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          description: e.target.value || undefined,
                        })
                      }
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">HTML / CSS / JS Source</span>
                    <textarea
                      className="text-input"
                      rows={10}
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.html}
                      spellCheck={false}
                      style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11, lineHeight: 1.45 }}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, { html: e.target.value })
                      }
                    />
                    <div style={{ fontSize: 10.5, color: "var(--ink-muted)", marginTop: 4 }}>
                      Runs in isolated sandbox (<code>allow-scripts</code> · no parent DOM or API access).
                    </div>
                  </div>
                </>
              )}

              {selectedNode?.kind === "adr.card" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">ADR Number &amp; Status</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <input
                        className="text-input"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.adrNumber}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { adrNumber: e.target.value })}
                      />
                      <select
                        className="text-input"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.status}
                        onChange={(e) =>
                          handleUpdateNodeData(selectedNode.id, {
                            status: e.target.value as "proposed" | "accepted" | "deprecated" | "superseded",
                          })
                        }
                      >
                        <option value="proposed">Proposed</option>
                        <option value="accepted">Accepted</option>
                        <option value="deprecated">Deprecated</option>
                        <option value="superseded">Superseded</option>
                      </select>
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Date / Owner / Superseded By</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <input
                        className="text-input"
                        placeholder="2026-12-30"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.date ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { date: e.target.value || undefined })}
                      />
                      <input
                        className="text-input"
                        placeholder="Owner"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.owner ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { owner: e.target.value || undefined })}
                      />
                    </div>
                    {selectedNode.data.status === "superseded" && (
                      <input
                        className="text-input"
                        style={{ marginTop: 6 }}
                        placeholder="Superseded by ADR-XXX"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.supersededBy ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { supersededBy: e.target.value || undefined })}
                      />
                    )}
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Linked Detail Frame</span>
                    <select
                      className="text-input"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.targetFrameId ?? ""}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, { targetFrameId: e.target.value || undefined })
                      }
                    >
                      <option value="">None</option>
                      {frames
                        .filter((f) => f.id !== selectedNode.parentId)
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {String(f.data.order + 1).padStart(2, "0")} · {f.data.title}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">References (one per line)</span>
                    <textarea
                      className="text-input"
                      rows={3}
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.references.join("\n")}
                      onChange={(e) =>
                        handleUpdateNodeData(selectedNode.id, {
                          references: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean),
                        })
                      }
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "evidence.card" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Claim Kind &amp; Panel Role</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                      <select
                        className="text-input"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.claimKind}
                        onChange={(e) =>
                          handleUpdateNodeData(selectedNode.id, {
                            claimKind: e.target.value as "observed_fact" | "hypothesis" | "synthetic_example" | "unknown",
                          })
                        }
                      >
                        <option value="observed_fact">Observed Fact</option>
                        <option value="hypothesis">Hypothesis</option>
                        <option value="synthetic_example">Synthetic Example</option>
                        <option value="unknown">Unknown</option>
                      </select>
                      <select
                        className="text-input"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.panelRole}
                        onChange={(e) =>
                          handleUpdateNodeData(selectedNode.id, {
                            panelRole: e.target.value as "evidence" | "trial" | "economics" | "decision" | "handoff" | "offer",
                          })
                        }
                      >
                        <option value="evidence">Evidence</option>
                        <option value="trial">Trial</option>
                        <option value="economics">Economics</option>
                        <option value="decision">Decision</option>
                        <option value="handoff">Handoff</option>
                        <option value="offer">Offer</option>
                      </select>
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Metric Basis (Numerator / Denominator)</span>
                    <input
                      className="text-input"
                      placeholder="Metric label"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.metricLabel ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { metricLabel: e.target.value || undefined })}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                      <input
                        className="text-input"
                        placeholder="Numerator"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.numerator ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { numerator: e.target.value || undefined })}
                      />
                      <input
                        className="text-input"
                        placeholder="Denominator"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.denominator ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { denominator: e.target.value || undefined })}
                      />
                    </div>
                    <input
                      className="text-input"
                      style={{ marginTop: 6 }}
                      placeholder="Period (e.g. 2026-Q4)"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.period ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { period: e.target.value || undefined })}
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Source / Observed Date / Owner</span>
                    <input
                      className="text-input"
                      placeholder="Source URL or doc"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.source ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { source: e.target.value || undefined })}
                    />
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                      <input
                        className="text-input"
                        placeholder="Observed date"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.observedAt ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { observedAt: e.target.value || undefined })}
                      />
                      <input
                        className="text-input"
                        placeholder="Owner"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.owner ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { owner: e.target.value || undefined })}
                      />
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Gate Rule</span>
                    <input
                      className="text-input"
                      placeholder="Continue/Stop threshold…"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.gateRule ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { gateRule: e.target.value || undefined })}
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "er.entity" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Schema Name &amp; Accent</span>
                    <input
                      className="text-input"
                      placeholder="public"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.schemaName ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { schemaName: e.target.value || undefined })}
                    />
                    <div className="swatch-row" style={{ marginTop: 6 }}>
                      {FORMAL_ACCENTS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={`swatch ${selectedNode.data.accentColor === color ? "active" : ""}`}
                          style={{ background: color }}
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { accentColor: color })}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Notes</span>
                    <textarea
                      className="text-input"
                      rows={3}
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.notes ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { notes: e.target.value || undefined })}
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "diagram.sequence" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Correlation ID</span>
                    <input
                      className="text-input"
                      placeholder="req_ord_8f2a"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.correlationId ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { correlationId: e.target.value || undefined })}
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Participants ({selectedNode.data.participants.length})</span>
                    {selectedNode.data.participants.map((p) => (
                      <div key={p.id} style={{ display: "flex", gap: 4, marginBottom: 4 }}>
                        <input
                          className="text-input"
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          value={p.name}
                          onChange={(e) =>
                            handleUpdateNodeData(selectedNode.id, {
                              participants: selectedNode.data.participants.map((x) =>
                                x.id === p.id ? { ...x, name: e.target.value || x.name } : x,
                              ),
                            })
                          }
                        />
                        {selectedNode.data.participants.length > 2 && !isNodeLocked(selectedNode, nodesById) && (
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            onClick={() =>
                              handleUpdateNodeData(selectedNode.id, {
                                participants: selectedNode.data.participants.filter((x) => x.id !== p.id),
                                messages: selectedNode.data.messages.filter((m) => m.from !== p.id && m.to !== p.id).length > 0
                                  ? selectedNode.data.messages.filter((m) => m.from !== p.id && m.to !== p.id)
                                  : selectedNode.data.messages,
                              })
                            }
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    ))}
                    {!isNodeLocked(selectedNode, nodesById) && selectedNode.data.participants.length < 8 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          handleUpdateNodeData(selectedNode.id, {
                            participants: [
                              ...selectedNode.data.participants,
                              { id: generateId("p"), name: `Actor ${selectedNode.data.participants.length + 1}` },
                            ],
                          })
                        }
                      >
                        <Plus size={11} /> Add Participant
                      </button>
                    )}
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Steps ({selectedNode.data.messages.length})</span>
                    {!isNodeLocked(selectedNode, nodesById) && selectedNode.data.messages.length < 30 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const first = selectedNode.data.participants[0]?.id ?? "a";
                          const second = selectedNode.data.participants[1]?.id ?? first;
                          handleUpdateNodeData(selectedNode.id, {
                            messages: [
                              ...selectedNode.data.messages,
                              { id: generateId("msg"), from: first, to: second, label: "New call", kind: "sync" },
                            ],
                          });
                        }}
                      >
                        <Plus size={11} /> Add Message Step
                      </button>
                    )}
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Accent</span>
                    <div className="swatch-row">
                      {FORMAL_ACCENTS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={`swatch ${selectedNode.data.accentColor === color ? "active" : ""}`}
                          style={{ background: color }}
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { accentColor: color })}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {selectedNode?.kind === "diagram.state" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Entity Name</span>
                    <input
                      className="text-input"
                      placeholder="PaymentOrder"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      value={selectedNode.data.entityName ?? ""}
                      onChange={(e) => handleUpdateNodeData(selectedNode.id, { entityName: e.target.value || undefined })}
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">States ({selectedNode.data.states.length})</span>
                    {selectedNode.data.states.map((st) => (
                      <div key={st.id} style={{ display: "grid", gridTemplateColumns: "1fr 86px", gap: 4, marginBottom: 4 }}>
                        <input
                          className="text-input"
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          value={st.label}
                          onChange={(e) =>
                            handleUpdateNodeData(selectedNode.id, {
                              states: selectedNode.data.states.map((x) =>
                                x.id === st.id ? { ...x, label: e.target.value || x.label } : x,
                              ),
                            })
                          }
                        />
                        <select
                          className="text-input"
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          value={st.kind}
                          onChange={(e) =>
                            handleUpdateNodeData(selectedNode.id, {
                              states: selectedNode.data.states.map((x) =>
                                x.id === st.id
                                  ? { ...x, kind: e.target.value as "initial" | "normal" | "terminal" | "error" }
                                  : x,
                              ),
                            })
                          }
                        >
                          <option value="initial">Initial</option>
                          <option value="normal">Normal</option>
                          <option value="terminal">Terminal</option>
                          <option value="error">Error</option>
                        </select>
                      </div>
                    ))}
                    {!isNodeLocked(selectedNode, nodesById) && selectedNode.data.states.length < 12 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          handleUpdateNodeData(selectedNode.id, {
                            states: [
                              ...selectedNode.data.states,
                              { id: generateId("st"), label: `State ${selectedNode.data.states.length + 1}`, kind: "normal" },
                            ],
                          })
                        }
                      >
                        <Plus size={11} /> Add State
                      </button>
                    )}
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Accent</span>
                    <div className="swatch-row">
                      {FORMAL_ACCENTS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          className={`swatch ${selectedNode.data.accentColor === color ? "active" : ""}`}
                          style={{ background: color }}
                          disabled={isNodeLocked(selectedNode, nodesById)}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { accentColor: color })}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {selectedNode?.kind === "animation.shot" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Shot Code / Duration / FPS</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
                      <input
                        className="text-input"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.shotCode}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { shotCode: e.target.value })}
                      />
                      <input
                        className="text-input"
                        type="number"
                        min="0.1"
                        max="600"
                        step="0.5"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.durationSec}
                        onChange={(e) =>
                          handleUpdateNodeData(selectedNode.id, {
                            durationSec: Math.max(0.1, Number(e.target.value) || 0.1),
                          })
                        }
                      />
                      <input
                        className="text-input"
                        type="number"
                        min="1"
                        max="120"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.fps}
                        onChange={(e) =>
                          handleUpdateNodeData(selectedNode.id, {
                            fps: Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 24))),
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Aspect Ratio &amp; Look Style</span>
                    <div style={{ display: "grid", gridTemplateColumns: "92px 1fr", gap: 6 }}>
                      <select
                        className="text-input"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.aspectRatio}
                        onChange={(e) =>
                          handleUpdateNodeData(selectedNode.id, {
                            aspectRatio: e.target.value as "16:9" | "9:16" | "1:1" | "4:3",
                          })
                        }
                      >
                        <option value="16:9">16:9</option>
                        <option value="9:16">9:16</option>
                        <option value="1:1">1:1</option>
                        <option value="4:3">4:3</option>
                      </select>
                      <input
                        className="text-input"
                        placeholder="Paper Cut, Clay, Cel…"
                        disabled={isNodeLocked(selectedNode, nodesById)}
                        value={selectedNode.data.lookStyle ?? ""}
                        onChange={(e) => handleUpdateNodeData(selectedNode.id, { lookStyle: e.target.value || undefined })}
                      />
                    </div>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Video URL (https:// or localhost http://)</span>
                    <input
                      className="text-input"
                      key={selectedNode.id + "-video"}
                      placeholder="https://example.com/shot.mp4"
                      disabled={isNodeLocked(selectedNode, nodesById)}
                      defaultValue={selectedNode.data.videoSrc ?? ""}
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          handleUpdateNodeData(selectedNode.id, { videoSrc: undefined });
                        } else if (isSafeVideoSrc(raw)) {
                          handleUpdateNodeData(selectedNode.id, { videoSrc: raw });
                        } else {
                          showToast("Video URL must start with https:// or http://localhost");
                          e.target.value = selectedNode.data.videoSrc ?? "";
                        }
                      }}
                    />
                  </div>
                </>
              )}

              {selectedNode?.kind === "sticky" && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Tone</span>
                    <div className="swatch-row">
                      {(Object.keys(STICKY_TONES) as StickyTone[]).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          className={`swatch ${selectedNode.data.tone === tone ? "active" : ""}`}
                          style={{ background: STICKY_TONES[tone].bar }}
                          onClick={() => handleUpdateNodeData(selectedNode.id, { tone })}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ width: "100%" }}
                    onClick={() => handleConvertStickyToCard(selectedNode.id)}
                    data-testid="convert-sticky-btn"
                  >
                    Convert to Card
                  </button>
                  {kanbanNodes.length > 0 && (
                    <div className="prop-group">
                      <span className="prop-label">Promote to Kanban</span>
                      <div style={{ display: "flex", gap: 6 }}>
                        <select
                          className="text-input"
                          style={{ flex: 1, minWidth: 0 }}
                          value={
                            kanbanNodes.some((k) => k.id === targetKanbanId)
                              ? targetKanbanId
                              : kanbanNodes[0].id
                          }
                          onChange={(e) => setTargetKanbanId(e.target.value)}
                          data-testid="promote-kanban-select"
                        >
                          {kanbanNodes.map((k) => (
                            <option key={k.id} value={k.id}>
                              {k.data.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            const chosen = kanbanNodes.some((k) => k.id === targetKanbanId)
                              ? targetKanbanId
                              : kanbanNodes[0].id;
                            handlePromoteStickyToKanban(selectedNode.id, chosen);
                          }}
                          data-testid="promote-kanban-btn"
                        >
                          Send
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {selectedNode && selectedNode.kind !== "frame" && (
                <div className="prop-group">
                  <span className="prop-label">Quick Branch</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ width: "100%", justifyContent: "space-between" }}
                    onClick={() =>
                      handleBranchRight(
                        selectedNode.id,
                        selectedNode.kind === "card"
                          ? "card"
                          : selectedNode.kind === "sticky"
                            ? "sticky"
                            : "uml.service",
                      )
                    }
                    data-testid="branch-right-btn"
                  >
                    <span>+ Connect Right</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              )}

              {selectedNode && selectedNode.kind !== "frame" && (
                <div className="prop-group">
                  <span className="prop-label">Frame Container</span>
                  <select
                    className="text-input"
                    value={selectedNode.parentId || ""}
                    onChange={(e) => {
                      const nextParent = e.target.value || undefined;
                      const res = cmdReparentNode(doc, selectedNode.id, nextParent);
                      if (!res.ok) showToast(res.reason);
                      else if (res.changed) store.commit(res.doc);
                    }}
                  >
                    <option value="">Root Canvas</option>
                    {frames.map((f) => (
                      <option key={f.id} value={f.id}>
                        {String(f.data.order + 1).padStart(2, "0")} — {f.data.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedEdge && (
                <>
                  <div className="prop-group">
                    <span className="prop-label">Label</span>
                    <input
                      className="text-input"
                      value={selectedEdge.label || ""}
                      onChange={(e) =>
                        handleUpdateEdge(selectedEdge.id, {
                          label: e.target.value || undefined,
                        })
                      }
                    />
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Routing</span>
                    <select
                      className="text-input"
                      value={selectedEdge.style}
                      onChange={(e) =>
                        handleUpdateEdge(selectedEdge.id, {
                          style: e.target.value as EdgeRouting,
                        })
                      }
                    >
                      {EDGE_ROUTING_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Start Arrowhead</span>
                    <select
                      className="text-input"
                      value={selectedEdge.arrowStart || "none"}
                      onChange={(e) =>
                        handleUpdateEdge(selectedEdge.id, {
                          arrowStart: e.target.value as ArrowHead,
                        })
                      }
                    >
                      {ARROWHEAD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">End Arrowhead</span>
                    <select
                      className="text-input"
                      value={selectedEdge.arrowEnd}
                      onChange={(e) =>
                        handleUpdateEdge(selectedEdge.id, {
                          arrowEnd: e.target.value as ArrowHead,
                        })
                      }
                    >
                      {ARROWHEAD_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Stroke Style</span>
                    <select
                      className="text-input"
                      value={resolveEdgeStrokeStyle(selectedEdge)}
                      onChange={(e) => {
                        const next = e.target.value as EdgeStrokeStyle;
                        handleUpdateEdge(selectedEdge.id, {
                          strokeStyle: next,
                          dashed: next === "dashed",
                        });
                      }}
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="dotted">Dotted</option>
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Thickness</span>
                    <select
                      className="text-input"
                      value={String(selectedEdge.strokeWidth ?? 2)}
                      onChange={(e) =>
                        handleUpdateEdge(selectedEdge.id, {
                          strokeWidth: Number(e.target.value),
                        })
                      }
                    >
                      <option value="1.5">Thin (1.5px)</option>
                      <option value="2">Medium (2px)</option>
                      <option value="3">Thick (3px)</option>
                    </select>
                  </div>
                  <div className="prop-group">
                    <span className="prop-label">Color</span>
                    <div className="swatch-row">
                      {EDGE_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          className={`swatch ${
                            (selectedEdge.color || "#475569").toUpperCase() === c.hex ? "active" : ""
                          }`}
                          style={{ background: c.hex }}
                          title={c.name}
                          onClick={() => handleUpdateEdge(selectedEdge.id, { color: c.hex })}
                        />
                      ))}
                    </div>
                  </div>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedEdge.animated)}
                      onChange={(e) =>
                        handleUpdateEdge(selectedEdge.id, { animated: e.target.checked })
                      }
                    />
                    Animate flow
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ width: "100%", marginTop: 8 }}
                    onClick={() => handleInsertNodeMidEdge(selectedEdge.id)}
                  >
                    + Insert Block on Arrow
                  </button>
                </>
              )}
            </aside>
          )}

          {/* Minimal Presentation Mode Bar */}
          {presenting && presentingIndex !== null && (
            <div className="present-bar" data-testid="present-bar">
              <button
                type="button"
                disabled={presentingIndex <= 0}
                onClick={() => goPresentSlide(presentingIndex - 1)}
              >
                ‹ Prev
              </button>
              <span>
                <strong>
                  {String(presentingIndex + 1).padStart(2, "0")} /{" "}
                  {String(frames.length).padStart(2, "0")}
                </strong>{" "}
                · {frames[presentingIndex]?.data.title}
              </span>
              <button
                type="button"
                disabled={presentingIndex >= frames.length - 1}
                onClick={() => goPresentSlide(presentingIndex + 1)}
              >
                Next ›
              </button>
              <button type="button" onClick={() => setPresentingIndex(null)}>
                Exit (Esc)
              </button>
            </div>
          )}
        </main>
        )}
      </div>

      {ctxMenu && !presenting && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          entries={buildContextMenuEntries(ctxMenu.target, {
            readOnly,
            nodes: doc.nodes,
            nodesById,
            edges: doc.edges,
            frames,
            kanbanNodes,
            hasClipboard,
            isNodeLocked: (n) => isNodeLocked(n, nodesById),
            onAddComponentAt: (kind, worldPos, tone) =>
              insertComponentAtWorld(kind, worldPos, tone, false),
            onPasteAt: handlePasteAt,
            onCopySelection: handleCopySelection,
            onCutSelection: handleCutSelection,
            onDuplicate: handleDuplicateIds,
            onDeleteNodes: handleDeleteNodeIds,
            onSelectAll: () => {
              setSelectedNodeIds(doc.nodes.map((n) => n.id));
              setSelectedEdgeId(null);
            },
            onFitAll: () => void rf.fitView({ padding: 0.14, duration: 240 }),
            onFocusNode: (id) => focusNode(id, true),
            onToggleMiniMap: () => setShowMiniMap((v) => !v),
            onOpenSpecView: () => setSpecMode(true),
            onOpenSearch: () => setSearchOpen(true),
            onStartPresent: (frameId) => startPresentation(frameId),
            onOpenCommentsFor: (id) => {
              setSelectedNodeIds([id]);
              setSelectedEdgeId(null);
              setWorkshopSubTab("comments");
              setDrawerTab("workshop");
            },
            onCopyText: (text, msg) => void handleCopyText(text, msg),
            onCopyFrameLink: handleCopyFrameLink,
            onCopyBoardLink: (mode) => void copyShareUrl(mode),
            onDownloadBoardFile: () => {
              const a = document.createElement("a");
              a.href = `/api/boards/${encodeURIComponent(doc.id)}/export.frameboard.json`;
              a.download = toFrameboardFilename(doc.title, "json", doc.id);
              document.body.appendChild(a);
              a.click();
              a.remove();
            },
            onCopyBoardFilename: () => {
              const name = toFrameboardFilename(doc.title, "json", doc.id);
              void handleCopyText(name, `Copied ${name}`);
            },
            onExportFrame: (frameId, fmt) => void handleExportFrame(frameId, fmt),
            onUpdateNodeData: handleUpdateNodeData,
            onToggleLock: handleToggleLock,
            onToggleLockMany: handleToggleLockMany,
            onTidyFrame: handleTidyFrame,
            onClusterStickies: handleClusterStickies,
            onReparentMany: handleReparentMany,
            onWrapInFrame: handleWrapInFrame,
            onAlign: handleAlign,
            onDistribute: handleDistribute,
            onZOrder: handleZOrder,
            onBranch: handleGhostBranch,
            onSpawnSibling: handleSpawnSibling,
            onConvertStickyToCard: handleConvertStickyToCard,
            onConvertCardToSticky: handleConvertCardToSticky,
            onConvertUmlKind: handleConvertUmlKind,
            onPromoteStickyToKanban: (stickyId, kanbanId, colId) => {
              const res = cmdPromoteStickyToKanban(doc, stickyId, kanbanId, generateId, colId);
              if (!res.ok) {
                showToast(res.reason);
                return;
              }
              store.commit(res.doc);
              setSelectedNodeIds([kanbanId]);
              showToast("Promoted sticky to Kanban column");
            },
            onExtractKanbanCardToSticky: handleExtractKanbanCardToSticky,
            onSpawnFromChecklistItem: handleSpawnFromChecklistItem,
            onTableMutate: handleTableMutate,
            onCopySerialized: handleCopySerialized,
            onSetMarkdownMode: handleSetMarkdownMode,
            onUpdateEdge: handleUpdateEdge,
            onReverseEdge: handleReverseEdge,
            onInsertNodeMidEdge: handleInsertNodeMidEdge,
            onDeleteEdge: handleDeleteEdgeById,
            onOpenPeek: handleOpenPeek,
            onDrillDown: handleDrillDown,
            onCreateDetailFrame: readOnly ? undefined : handleCreateDetailFrame,
            onUnlinkDetailFrame: readOnly ? undefined : handleUnlinkDetailFrame,
            onNotify: showToast,
            makeId: generateId,
          })}
          onClose={() => setCtxMenu(null)}
        />
      )}

      {peekState &&
        (() => {
          const pNode = nodesById.get(peekState.nodeId);
          if (!pNode || (!pNode.kind.startsWith("uml.") && pNode.kind !== "card")) return null;
          return (
            <NodePeekPopover
              node={pNode as UmlNode | CardNode}
              anchorRect={peekState.anchorRect}
              frames={frames}
              allNodes={doc?.nodes ?? []}
              allEdges={doc?.edges ?? []}
              readOnly={readOnly}
              effectiveLocked={isNodeLocked(pNode, nodesById)}
              onClose={() => setPeekState(null)}
              onDrillDown={handleDrillDown}
              onCreateDetailFrame={handleCreateDetailFrame}
              onLinkFrame={(nid, tfId) =>
                handleUpdateNodeData(nid, { targetFrameId: tfId })
              }
              onUnlinkFrame={handleUnlinkDetailFrame}
            />
          );
        })()}

      {(wireDrag || aimWire) &&
        (() => {
          const activeWire = wireDrag || aimWire!;
          return (
            <svg className="wire-drag-svg" aria-hidden="true">
              <path
                d={`M ${activeWire.sx} ${activeWire.sy} C ${(activeWire.sx + activeWire.cx) / 2} ${activeWire.sy}, ${(activeWire.sx + activeWire.cx) / 2} ${activeWire.cy}, ${activeWire.cx} ${activeWire.cy}`}
                fill="none"
                stroke="#2563EB"
                strokeWidth={2.5}
                strokeDasharray="6 4"
              />
              <circle cx={activeWire.cx} cy={activeWire.cy} r={5} fill="#2563EB" />
            </svg>
          );
        })()}

      {aimWire && (
        <div className="aim-wire-banner" data-testid="aim-wire-banner">
          <span>Click any block to connect · Esc to cancel</span>
          <button
            type="button"
            className="btn btn-sm"
            style={{ padding: "2px 8px", fontSize: 11 }}
            onClick={() => setAimWire(null)}
          >
            Cancel
          </button>
        </div>
      )}

      {branchPicker && nodesById.get(branchPicker.sourceId) && (
        <SmartConnectPopover
          x={branchPicker.x}
          y={branchPicker.y}
          sourceNode={nodesById.get(branchPicker.sourceId)!}
          side={branchPicker.side}
          dropWorldPos={branchPicker.dropWorldPos}
          existingTargets={doc.nodes}
          onCreateConnected={(kind, dropPos) =>
            handleCreateConnectedKind(branchPicker.sourceId, branchPicker.side, kind, dropPos)
          }
          onConnectExisting={(targetId) =>
            handleConnectToExisting(branchPicker.sourceId, branchPicker.side, targetId)
          }
          onStartAimWire={() => {
            const srcEl = document.querySelector(
              `.react-flow__node[data-id="${branchPicker.sourceId}"]`,
            );
            const r = srcEl?.getBoundingClientRect();
            const sx = r ? r.left + r.width / 2 : branchPicker.x;
            const sy = r ? r.top + r.height / 2 : branchPicker.y;
            setAimWire({
              sourceId: branchPicker.sourceId,
              side: branchPicker.side,
              sx,
              sy,
              cx: branchPicker.x,
              cy: branchPicker.y,
            });
          }}
          onClose={() => setBranchPicker(null)}
        />
      )}

      {searchOpen && (
        <SearchModal
          nodes={doc.nodes}
          onSelect={(id) => focusNode(id, true)}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      {branchModalOpen && (
        <Suspense fallback={null}>
          <BranchModal
            boardId={doc.id}
            activeBranch={activeBranch}
            readOnly={readOnly}
            onSwitchBranch={async (next) => {
              if (store.saveState === "dirty") {
                await store.saveNow();
              }
              setActiveBranch(next);
              const u = new URL(window.location.href);
              if (next === "main") u.searchParams.delete("branch");
              else u.searchParams.set("branch", next);
              window.history.replaceState({}, "", u.toString());
              showToast(`Switched to branch "${next}"`);
            }}
            onMerged={async (target) => {
              if (target === activeBranch) {
                await store.reloadLatest();
              } else {
                if (store.saveState === "dirty") await store.saveNow();
                setActiveBranch(target);
              }
            }}
            onNotify={showToast}
            onClose={() => setBranchModalOpen(false)}
          />
        </Suspense>
      )}

      {integrationsOpen && (
        <Suspense fallback={null}>
          <IntegrationsModal
            boardId={doc.id}
            boardTitle={doc.title}
            boardVersion={store.version}
            onNotify={showToast}
            onClose={() => setIntegrationsOpen(false)}
          />
        </Suspense>
      )}

      {toast && <div className="toast-bar">{toast}</div>}
    </div>
  );
}

export function BoardCanvas(props: InnerProps) {
  return (
    <ReactFlowProvider>
      <BoardWorkspaceInner {...props} />
    </ReactFlowProvider>
  );
}
