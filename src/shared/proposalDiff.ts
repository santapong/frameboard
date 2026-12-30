import { lintBoard, type BoardLintReport } from "./boardLint.js";
import { sortFramesFirst } from "./coordinates.js";
import { applyPatchOperations } from "./patches.js";
import type { BoardDocument, BoardNode, ConnectorEdge, NodeKind } from "./schema.js";

export type DiffStatus = "unchanged" | "added" | "modified" | "deleted";

export interface FieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface NodeDiffEntry {
  nodeId: string;
  status: Exclude<DiffStatus, "unchanged">;
  kind: NodeKind;
  title: string;
  moved: boolean;
  resized: boolean;
  reparented: boolean;
  oldPosition?: { x: number; y: number };
  newPosition?: { x: number; y: number };
  fieldChanges: FieldDiff[];
}

export interface EdgeDiffEntry {
  edgeId: string;
  status: Exclude<DiffStatus, "unchanged">;
  label: string;
  fieldChanges: FieldDiff[];
}

export interface CompositeDiffNode {
  node: BoardNode;
  status: DiffStatus;
  diff?: NodeDiffEntry;
}

export interface CompositeDiffEdge {
  edge: ConnectorEdge;
  status: DiffStatus;
  diff?: EdgeDiffEntry;
}

export interface OpSummary {
  index: number;
  op: string;
  summary: string;
}

export type ProposalVisualDiffResult =
  | { ok: false; error: string; details: string }
  | {
      ok: true;
      previewDoc: BoardDocument;
      compositeNodes: CompositeDiffNode[];
      compositeEdges: CompositeDiffEdge[];
      nodeDiffsById: Map<string, NodeDiffEntry>;
      edgeDiffsById: Map<string, EdgeDiffEntry>;
      counts: {
        addedNodes: number;
        modifiedNodes: number;
        deletedNodes: number;
        movedNodes: number;
        addedEdges: number;
        modifiedEdges: number;
        deletedEdges: number;
      };
      lintBefore: BoardLintReport;
      lintAfter: BoardLintReport;
      opSummaries: OpSummary[];
    };

const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  subtitle: "Subtitle / Contract",
  description: "Architecture Description",
  body: "Technical Specification",
  text: "Text",
  markdown: "Markdown",
  code: "Code",
  html: "HTML Widget",
  preset: "Interactive Preset",
  adrNumber: "ADR Number",
  supersededBy: "Superseded By",
  context: "Context",
  decision: "Decision",
  consequences: "Consequences",
  alternatives: "Alternatives",
  references: "References",
  claimKind: "Claim Kind",
  panelRole: "Panel Role",
  metricLabel: "Metric Label",
  numerator: "Numerator",
  denominator: "Denominator",
  period: "Period",
  observedAt: "Observed At",
  owner: "Owner",
  source: "Source",
  reversingAssumption: "Reversing Assumption",
  gate: "Gate Decision",
  gateRule: "Gate Rule",
  notes: "Notes",
  schemaName: "Schema",
  correlationId: "Correlation ID",
  participants: "Participants",
  messages: "Messages",
  entityName: "Entity Name",
  states: "States",
  transitions: "Transitions",
  shotCode: "Shot Code",
  durationSec: "Duration (s)",
  fps: "FPS",
  aspectRatio: "Aspect Ratio",
  lookStyle: "Look Style",
  posterSrc: "Poster Image",
  videoSrc: "Video URL",
  cameraCue: "Camera Cue",
  actionCue: "Action Cue",
  audioCue: "Audio Cue",
  carryOverState: "Carry-Over State",
  label: "Label",
  serviceLabel: "Cloud Service",
  provider: "Provider",
  serviceKey: "Service Key",
  accentColor: "Accent Color",
  status: "Status",
  locked: "Locked",
  clipContent: "Clip Content",
  headers: "Table Headers",
  rows: "Table Rows",
  items: "Items",
  columns: "Kanban Columns",
  milestones: "Milestones",
  sourcePort: "Source Port",
  targetPort: "Target Port",
  style: "Routing Style",
  color: "Color",
  strokeStyle: "Stroke Style",
  arrowStart: "Start Arrowhead",
  arrowEnd: "End Arrowhead",
  animated: "Animated",
  position: "Position",
  size: "Size",
  parentId: "Parent Frame",
};

function fmtValue(v: unknown): string {
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "string") return v.length > 260 ? `${v.slice(0, 260)}…` : v;
  if (typeof v === "boolean" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return `${v.length} item(s)`;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("x" in o && "y" in o) return `(${Math.round(Number(o.x))}, ${Math.round(Number(o.y))})`;
    if ("width" in o && "height" in o) return `${Math.round(Number(o.width))}×${Math.round(Number(o.height))}`;
    try {
      const s = JSON.stringify(v);
      return s.length > 180 ? `${s.slice(0, 180)}…` : s;
    } catch {
      return "[object]";
    }
  }
  return String(v);
}

function stableJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  const obj = v as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
}

function getNodeTitle(n: BoardNode): string {
  const d = n.data as { title?: string; label?: string; text?: string; emoji?: string };
  return d.title || d.label || d.text?.slice(0, 36) || d.emoji || n.id;
}

const INSPECTED_DATA_KEYS = [
  "title",
  "subtitle",
  "description",
  "body",
  "text",
  "markdown",
  "code",
  "html",
  "preset",
  "label",
  "serviceLabel",
  "provider",
  "serviceKey",
  "accentColor",
  "status",
  "clipContent",
  "headers",
  "rows",
  "items",
  "columns",
  "milestones",
] as const;

const INSPECTED_EDGE_KEYS = [
  "label",
  "sourcePort",
  "targetPort",
  "style",
  "color",
  "strokeStyle",
  "arrowStart",
  "arrowEnd",
  "animated",
] as const;

function computeNodeFieldChanges(before: BoardNode, after: BoardNode): {
  moved: boolean;
  resized: boolean;
  reparented: boolean;
  fieldChanges: FieldDiff[];
} {
  const fieldChanges: FieldDiff[] = [];
  const moved =
    Math.round(before.position.x) !== Math.round(after.position.x) ||
    Math.round(before.position.y) !== Math.round(after.position.y);
  const resized =
    Math.round(before.size.width) !== Math.round(after.size.width) ||
    Math.round(before.size.height) !== Math.round(after.size.height);
  const reparented = (before.parentId ?? null) !== (after.parentId ?? null);

  if (Boolean(before.locked) !== Boolean(after.locked)) {
    fieldChanges.push({
      field: "locked",
      label: FIELD_LABELS.locked,
      before: fmtValue(Boolean(before.locked)),
      after: fmtValue(Boolean(after.locked)),
    });
  }
  if (reparented) {
    fieldChanges.push({
      field: "parentId",
      label: FIELD_LABELS.parentId,
      before: fmtValue(before.parentId),
      after: fmtValue(after.parentId),
    });
  }
  if (moved) {
    fieldChanges.push({
      field: "position",
      label: FIELD_LABELS.position,
      before: fmtValue(before.position),
      after: fmtValue(after.position),
    });
  }
  if (resized) {
    fieldChanges.push({
      field: "size",
      label: FIELD_LABELS.size,
      before: fmtValue(before.size),
      after: fmtValue(after.size),
    });
  }

  const bData = before.data as Record<string, unknown>;
  const aData = after.data as Record<string, unknown>;
  const keys = new Set<string>([
    ...INSPECTED_DATA_KEYS,
    ...Object.keys(bData),
    ...Object.keys(aData),
  ]);
  for (const k of keys) {
    if (stableJson(bData[k]) !== stableJson(aData[k])) {
      fieldChanges.push({
        field: k,
        label: FIELD_LABELS[k] ?? k,
        before: fmtValue(bData[k]),
        after: fmtValue(aData[k]),
      });
    }
  }

  return { moved, resized, reparented, fieldChanges };
}

function computeEdgeFieldChanges(before: ConnectorEdge, after: ConnectorEdge): FieldDiff[] {
  const changes: FieldDiff[] = [];
  for (const k of INSPECTED_EDGE_KEYS) {
    const bv = before[k];
    const av = after[k];
    if (stableJson(bv) !== stableJson(av)) {
      changes.push({
        field: k,
        label: FIELD_LABELS[k] ?? k,
        before: fmtValue(bv),
        after: fmtValue(av),
      });
    }
  }
  return changes;
}

export function summarizePatchOp(rawOp: unknown, index: number): OpSummary {
  if (!rawOp || typeof rawOp !== "object") {
    return { index, op: "unknown", summary: "Invalid operation" };
  }
  const o = rawOp as Record<string, unknown>;
  const op = String(o.op ?? "unknown");
  const data = (o.data && typeof o.data === "object" ? o.data : {}) as Record<string, unknown>;
  const patch = (o.dataPatch && typeof o.dataPatch === "object" ? o.dataPatch : {}) as Record<
    string,
    unknown
  >;

  switch (op) {
    case "addFrame":
      return { index, op, summary: `Add frame "${String(o.title ?? o.ref ?? "")}"` };
    case "addNode": {
      const label = String(data.title ?? data.label ?? o.cloudServiceKey ?? o.ref ?? "");
      return {
        index,
        op,
        summary: `Add ${String(o.kind ?? "node")} "${label}"${o.parentRefOrId ? ` in ${String(o.parentRefOrId)}` : ""}`,
      };
    }
    case "updateNode": {
      const keys = Object.keys(patch).slice(0, 4).join(", ");
      return { index, op, summary: `Update node ${String(o.nodeId ?? "")}${keys ? ` (${keys})` : ""}` };
    }
    case "moveNode":
      return { index, op, summary: `Move node ${String(o.nodeId ?? "")}` };
    case "reparentNode":
      return {
        index,
        op,
        summary: `Move ${String(o.nodeId ?? "")} → ${o.newParentId ? String(o.newParentId) : "root"}`,
      };
    case "deleteNode":
      return { index, op, summary: `Delete node ${String(o.nodeId ?? "")}` };
    case "connect":
      return {
        index,
        op,
        summary: `Connect ${String(o.sourceRefOrId ?? "")} → ${String(o.targetRefOrId ?? "")}${o.label ? ` ("${String(o.label)}")` : ""}`,
      };
    case "updateEdge":
      return {
        index,
        op,
        summary: `Update edge ${String(o.edgeId ?? "")}${o.reverse ? " (reverse)" : ""}${o.label ? ` ("${String(o.label)}")` : ""}`,
      };
    case "deleteEdge":
      return { index, op, summary: `Delete edge ${String(o.edgeId ?? "")}` };
    case "insertNodeOnEdge":
      return {
        index,
        op,
        summary: `Split edge ${String(o.edgeId ?? "")} with ${String(o.kind ?? "node")} "${String(data.title ?? o.ref ?? "")}"`,
      };
    case "tidyFrame":
      return {
        index,
        op,
        summary: `Tidy frame ${String(o.frameRefOrId ?? "")} (${String(o.mode ?? "flow-lr")})`,
      };
    default:
      return { index, op, summary: op };
  }
}

/**
 * Pure client/server Visual PR Diff engine.
 * Applies a pending proposal onto `baseDoc` without mutating state, producing
 * ghost overlay nodes/edges, field-level Before→After diffs, and Lint deltas.
 */
export function computeProposalVisualDiff(
  baseDoc: BoardDocument,
  rawOps: unknown[],
  opts: { excludedOpIndices?: ReadonlySet<number> } = {},
): ProposalVisualDiffResult {
  const excluded = opts.excludedOpIndices;
  const opsToApply = excluded && excluded.size > 0
    ? rawOps.filter((_, idx) => !excluded.has(idx))
    : rawOps;

  const opSummaries = rawOps.map((o, idx) => summarizePatchOp(o, idx));
  const applied = applyPatchOperations(baseDoc, opsToApply);
  if (!applied.ok) {
    return {
      ok: false,
      error: applied.error,
      details: applied.details,
    };
  }

  const previewDoc = applied.doc;
  const baseNodes = new Map(baseDoc.nodes.map((n) => [n.id, n]));
  const nextNodes = new Map(previewDoc.nodes.map((n) => [n.id, n]));

  const nodeDiffsById = new Map<string, NodeDiffEntry>();
  const rawCompositeNodes: CompositeDiffNode[] = [];
  let addedNodes = 0;
  let modifiedNodes = 0;
  let deletedNodes = 0;
  let movedNodes = 0;

  for (const n of previewDoc.nodes) {
    const prev = baseNodes.get(n.id);
    if (!prev) {
      addedNodes += 1;
      const diff: NodeDiffEntry = {
        nodeId: n.id,
        status: "added",
        kind: n.kind,
        title: getNodeTitle(n),
        moved: false,
        resized: false,
        reparented: false,
        newPosition: n.position,
        fieldChanges: [
          ...(typeof (n.data as { description?: string }).description === "string" &&
          (n.data as { description?: string }).description?.trim()
            ? [
                {
                  field: "description",
                  label: FIELD_LABELS.description,
                  before: "—",
                  after: fmtValue((n.data as { description?: string }).description),
                },
              ]
            : []),
          ...(typeof (n.data as { body?: string }).body === "string" &&
          (n.data as { body?: string }).body?.trim()
            ? [
                {
                  field: "body",
                  label: FIELD_LABELS.body,
                  before: "—",
                  after: fmtValue((n.data as { body?: string }).body),
                },
              ]
            : []),
        ],
      };
      nodeDiffsById.set(n.id, diff);
      rawCompositeNodes.push({ node: n, status: "added", diff });
      continue;
    }

    const { moved, resized, reparented, fieldChanges } = computeNodeFieldChanges(prev, n);
    if (fieldChanges.length > 0) {
      modifiedNodes += 1;
      if (moved) movedNodes += 1;
      const diff: NodeDiffEntry = {
        nodeId: n.id,
        status: "modified",
        kind: n.kind,
        title: getNodeTitle(n),
        moved,
        resized,
        reparented,
        oldPosition: prev.position,
        newPosition: n.position,
        fieldChanges,
      };
      nodeDiffsById.set(n.id, diff);
      rawCompositeNodes.push({ node: n, status: "modified", diff });
    } else {
      rawCompositeNodes.push({ node: n, status: "unchanged" });
    }
  }

  for (const prev of baseDoc.nodes) {
    if (!nextNodes.has(prev.id)) {
      deletedNodes += 1;
      const diff: NodeDiffEntry = {
        nodeId: prev.id,
        status: "deleted",
        kind: prev.kind,
        title: getNodeTitle(prev),
        moved: false,
        resized: false,
        reparented: false,
        oldPosition: prev.position,
        fieldChanges: [],
      };
      nodeDiffsById.set(prev.id, diff);
      rawCompositeNodes.push({ node: prev, status: "deleted", diff });
    }
  }

  // Ensure every composite child references a frame that also exists in compositeNodes
  // (if a frame and its child were both deleted, the deleted frame stays in compositeNodes).
  const compositeFrameIds = new Set(
    rawCompositeNodes.filter((cn) => cn.node.kind === "frame").map((cn) => cn.node.id),
  );
  const sanitizedNodes = rawCompositeNodes.map((cn): CompositeDiffNode => {
    if (cn.node.kind !== "frame" && cn.node.parentId && !compositeFrameIds.has(cn.node.parentId)) {
      const parent = baseNodes.get(cn.node.parentId);
      const { parentId: _drop, ...rest } = cn.node;
      return {
        ...cn,
        node: {
          ...rest,
          position: parent
            ? {
                x: parent.position.x + cn.node.position.x,
                y: parent.position.y + cn.node.position.y,
              }
            : { ...cn.node.position },
        } as BoardNode,
      };
    }
    return cn;
  });

  const sortedRawNodes = sortFramesFirst(sanitizedNodes.map((c) => c.node));
  const compositeById = new Map(sanitizedNodes.map((c) => [c.node.id, c]));
  const compositeNodes = sortedRawNodes
    .map((n) => compositeById.get(n.id)!)
    .filter(Boolean);

  // Edges
  const baseEdges = new Map(baseDoc.edges.map((e) => [e.id, e]));
  const nextEdges = new Map(previewDoc.edges.map((e) => [e.id, e]));
  const compositeNodeIds = new Set(compositeNodes.map((c) => c.node.id));
  const edgeDiffsById = new Map<string, EdgeDiffEntry>();
  const compositeEdges: CompositeDiffEdge[] = [];
  let addedEdges = 0;
  let modifiedEdges = 0;
  let deletedEdges = 0;

  for (const e of previewDoc.edges) {
    if (!compositeNodeIds.has(e.source) || !compositeNodeIds.has(e.target)) continue;
    const prev = baseEdges.get(e.id);
    if (!prev) {
      addedEdges += 1;
      const diff: EdgeDiffEntry = {
        edgeId: e.id,
        status: "added",
        label: e.label || `${e.source} → ${e.target}`,
        fieldChanges: [],
      };
      edgeDiffsById.set(e.id, diff);
      compositeEdges.push({ edge: e, status: "added", diff });
      continue;
    }
    const fieldChanges = computeEdgeFieldChanges(prev, e);
    if (fieldChanges.length > 0) {
      modifiedEdges += 1;
      const diff: EdgeDiffEntry = {
        edgeId: e.id,
        status: "modified",
        label: e.label || prev.label || `${e.source} → ${e.target}`,
        fieldChanges,
      };
      edgeDiffsById.set(e.id, diff);
      compositeEdges.push({ edge: e, status: "modified", diff });
    } else {
      compositeEdges.push({ edge: e, status: "unchanged" });
    }
  }

  for (const prev of baseDoc.edges) {
    if (!nextEdges.has(prev.id)) {
      deletedEdges += 1;
      if (!compositeNodeIds.has(prev.source) || !compositeNodeIds.has(prev.target)) continue;
      const diff: EdgeDiffEntry = {
        edgeId: prev.id,
        status: "deleted",
        label: prev.label || `${prev.source} → ${prev.target}`,
        fieldChanges: [],
      };
      edgeDiffsById.set(prev.id, diff);
      compositeEdges.push({ edge: prev, status: "deleted", diff });
    }
  }

  return {
    ok: true,
    previewDoc,
    compositeNodes,
    compositeEdges,
    nodeDiffsById,
    edgeDiffsById,
    counts: {
      addedNodes,
      modifiedNodes,
      deletedNodes,
      movedNodes,
      addedEdges,
      modifiedEdges,
      deletedEdges,
    },
    lintBefore: lintBoard(baseDoc),
    lintAfter: lintBoard(previewDoc),
    opSummaries,
  };
}

export interface ProposalFrameSummary {
  id: string;
  title: string;
  status: DiffStatus;
  order: number;
  beforeNodes: BoardNode[];
  beforeEdges: ConnectorEdge[];
  afterNodes: BoardNode[];
  afterEdges: ConnectorEdge[];
  compositeNodes: BoardNode[];
  compositeEdges: ConnectorEdge[];
  addedCount: number;
  modifiedCount: number;
  deletedCount: number;
  isHistoricalFallback?: boolean;
}

/**
 * Groups a proposal's diff by human-readable Frame so Visual PR drawers and
 * the Before/After Picture Compare Modal never show raw `frame_xxxx` IDs.
 */
export function extractProposalFrameSummaries(
  beforeDoc: BoardDocument,
  diff: ProposalVisualDiffResult | null,
  ops: unknown[],
  affectedFrameIds: string[],
): ProposalFrameSummary[] {
  const beforeFrames = new Map(
    beforeDoc.nodes
      .filter((n): n is Extract<BoardNode, { kind: "frame" }> => n.kind === "frame")
      .map((f) => [f.id, f]),
  );

  // Fallback for stale / applied / rejected proposals where live diff cannot replay.
  if (!diff || !diff.ok) {
    const addFrameTitles = ops
      .filter(
        (o): o is { op: string; title?: string } =>
          Boolean(o && typeof o === "object" && (o as { op?: string }).op === "addFrame"),
      )
      .map((o) => (typeof o.title === "string" && o.title.trim() ? o.title.trim() : undefined));
    let unmatchedIdx = 0;

    return affectedFrameIds.map((fid, idx) => {
      const liveFrame = beforeFrames.get(fid);
      if (liveFrame) {
        return {
          id: fid,
          title: liveFrame.data.title,
          status: "modified",
          order: liveFrame.data.order,
          beforeNodes: [],
          beforeEdges: [],
          afterNodes: [],
          afterEdges: [],
          compositeNodes: [],
          compositeEdges: [],
          addedCount: 0,
          modifiedCount: 0,
          deletedCount: 0,
          isHistoricalFallback: true,
        };
      }
      const fallbackTitle = addFrameTitles[unmatchedIdx++];
      return {
        id: fid,
        title: fallbackTitle ?? `Frame ${String(idx + 1).padStart(2, "0")}`,
        status: fallbackTitle ? "added" : "unchanged",
        order: idx,
        beforeNodes: [],
        beforeEdges: [],
        afterNodes: [],
        afterEdges: [],
        compositeNodes: [],
        compositeEdges: [],
        addedCount: 0,
        modifiedCount: 0,
        deletedCount: 0,
        isHistoricalFallback: true,
      };
    });
  }

  const afterFrames = new Map(
    diff.previewDoc.nodes
      .filter((n): n is Extract<BoardNode, { kind: "frame" }> => n.kind === "frame")
      .map((f) => [f.id, f]),
  );

  const beforeNodeById = new Map(beforeDoc.nodes.map((n) => [n.id, n]));
  const afterNodeById = new Map(diff.previewDoc.nodes.map((n) => [n.id, n]));

  const relevantFrameIds = new Set<string>();

  for (const [nid] of diff.nodeDiffsById) {
    if (beforeFrames.has(nid) || afterFrames.has(nid)) {
      relevantFrameIds.add(nid);
      continue;
    }
    const bn = beforeNodeById.get(nid);
    const an = afterNodeById.get(nid);
    if (an?.parentId && (afterFrames.has(an.parentId) || beforeFrames.has(an.parentId))) {
      relevantFrameIds.add(an.parentId);
    }
    if (bn?.parentId && (beforeFrames.has(bn.parentId) || afterFrames.has(bn.parentId))) {
      relevantFrameIds.add(bn.parentId);
    }
  }

  for (const [eid] of diff.edgeDiffsById) {
    const be = beforeDoc.edges.find((e) => e.id === eid);
    const ae = diff.previewDoc.edges.find((e) => e.id === eid);
    for (const edge of [be, ae]) {
      if (!edge) continue;
      for (const endId of [edge.source, edge.target]) {
        const pId = afterNodeById.get(endId)?.parentId ?? beforeNodeById.get(endId)?.parentId;
        if (pId && (afterFrames.has(pId) || beforeFrames.has(pId))) {
          relevantFrameIds.add(pId);
        }
      }
    }
  }

  const summaries: ProposalFrameSummary[] = [];
  for (const fid of relevantFrameIds) {
    const bf = beforeFrames.get(fid);
    const af = afterFrames.get(fid);
    const frameStatus: DiffStatus = !bf && af ? "added" : bf && !af ? "deleted" : "modified";

    const beforeNodes = beforeDoc.nodes.filter(
      (n) => n.parentId === fid && n.kind !== "frame" && n.kind !== "section",
    );
    const afterNodes = diff.previewDoc.nodes.filter(
      (n) => n.parentId === fid && n.kind !== "frame" && n.kind !== "section",
    );

    const beforeIds = new Set(beforeNodes.map((n) => n.id));
    const afterIds = new Set(afterNodes.map((n) => n.id));
    const beforeEdges = beforeDoc.edges.filter(
      (e) => beforeIds.has(e.source) && beforeIds.has(e.target),
    );
    const afterEdges = diff.previewDoc.edges.filter(
      (e) => afterIds.has(e.source) && afterIds.has(e.target),
    );

    const deletedBeforeNodes = beforeNodes.filter((n) => !afterIds.has(n.id));
    const compositeNodes = [...afterNodes, ...deletedBeforeNodes];
    const compositeIds = new Set(compositeNodes.map((n) => n.id));
    const afterEdgeIds = new Set(afterEdges.map((e) => e.id));
    const deletedBeforeEdges = beforeEdges.filter(
      (e) =>
        !afterEdgeIds.has(e.id) &&
        compositeIds.has(e.source) &&
        compositeIds.has(e.target),
    );
    const compositeEdges = [...afterEdges, ...deletedBeforeEdges];

    let addedCount = 0;
    let modifiedCount = 0;
    let deletedCount = 0;
    const countedNodeIds = new Set([...beforeIds, ...afterIds]);
    for (const nid of countedNodeIds) {
      const nd = diff.nodeDiffsById.get(nid);
      if (!nd) continue;
      if (nd.status === "added") addedCount += 1;
      else if (nd.status === "modified") modifiedCount += 1;
      else if (nd.status === "deleted") deletedCount += 1;
    }
    const countedEdgeIds = new Set([
      ...beforeEdges.map((e) => e.id),
      ...afterEdges.map((e) => e.id),
    ]);
    for (const eid of countedEdgeIds) {
      const ed = diff.edgeDiffsById.get(eid);
      if (!ed) continue;
      if (ed.status === "added") addedCount += 1;
      else if (ed.status === "modified") modifiedCount += 1;
      else if (ed.status === "deleted") deletedCount += 1;
    }

    summaries.push({
      id: fid,
      title: af?.data.title ?? bf?.data.title ?? fid,
      status: frameStatus,
      order: af?.data.order ?? bf?.data.order ?? 999,
      beforeNodes,
      beforeEdges,
      afterNodes,
      afterEdges,
      compositeNodes,
      compositeEdges,
      addedCount,
      modifiedCount,
      deletedCount,
    });
  }

  summaries.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return summaries;
}
