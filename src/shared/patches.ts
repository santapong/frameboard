import { z } from "zod";
import { EDGE_STYLE_PRESETS, type EdgeStylePreset } from "./arrowStyles.js";
import { CLOUD_PROVIDER_BY_ID, getCloudServiceByKey } from "./cloudCatalog.js";
import {
  addEdge,
  addNode,
  deleteEdge,
  deleteNode,
  insertNodeOnEdge,
  moveNode,
  reparentNode,
  reverseEdge,
  updateEdge,
  updateNodeData,
} from "./commands.js";
import { tidyFrame } from "./layout.js";
import {
  ArrowHeadSchema,
  EdgeRoutingSchema,
  EdgeStrokeStyleSchema,
  PortIdSchema,
  PositionSchema,
  SizeSchema,
  validateBoardDocument,
  type BoardDocument,
  type BoardNode,
  type FrameNode,
  type NodeKind,
} from "./schema.js";

export const MAX_PATCH_OPS = 100;

const EdgePresetIdSchema = z.enum([
  "rest-api",
  "async-queue",
  "db-storage",
  "bidirectional",
  "error-retry",
  "weak-dep",
  "er-1-to-n",
  "er-m-to-n",
]);

const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

function resolveEdgePresetPatch(
  presetId?: z.infer<typeof EdgePresetIdSchema>,
): Partial<EdgeStylePreset["patch"]> {
  if (!presetId) return {};
  return EDGE_STYLE_PRESETS.find((p) => p.id === presetId)?.patch ?? {};
}

function hydrateCloudServiceData(
  kind: NodeKind,
  data: Record<string, unknown>,
  cloudServiceKey?: string,
): { ok: true; data: Record<string, unknown> } | { ok: false; reason: string } {
  if (!cloudServiceKey) return { ok: true, data };
  if (!kind.startsWith("uml.")) {
    return { ok: false, reason: `cloudServiceKey is only supported on uml.* nodes (got "${kind}").` };
  }
  const svc = getCloudServiceByKey(cloudServiceKey);
  if (!svc) {
    return {
      ok: false,
      reason: `Unknown cloudServiceKey "${cloudServiceKey}". Use search_catalog (section: "cloud") to find valid keys.`,
    };
  }
  const prov = CLOUD_PROVIDER_BY_ID[svc.provider];
  return {
    ok: true,
    data: {
      title: svc.name,
      subtitle: svc.role,
      ...data,
      icon: data.icon ?? prov.logoKey,
      provider: svc.provider,
      serviceKey: svc.key,
      serviceLabel: svc.name,
      serviceCategory: svc.category,
      accentColor: data.accentColor ?? prov.color,
    },
  };
}

const AddFrameOpSchema = z.object({
  op: z.literal("addFrame"),
  ref: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  position: PositionSchema.optional(),
  size: SizeSchema.optional(),
  fill: HexColorSchema.optional(),
  clipContent: z.boolean().optional(),
});

const NonFrameKindSchema = z.enum([
  "uml.service",
  "uml.decision",
  "uml.database",
  "uml.actor",
  "card",
  "sticky",
  "checklist",
  "kanban",
  "table",
  "doc.markdown",
  "emoji",
  "media",
  "code",
  "callout",
  "section",
  "timeline",
  "html.widget",
  "adr.card",
  "evidence.card",
  "er.entity",
  "diagram.sequence",
  "diagram.state",
  "animation.shot",
]);

const AddNodeOpSchema = z.object({
  op: z.literal("addNode"),
  ref: z.string().min(1).max(80),
  parentRefOrId: z.string().min(1).max(120).optional(),
  targetFrameRefOrId: z.string().min(1).max(120).optional(),
  kind: NonFrameKindSchema,
  position: PositionSchema.optional(),
  size: SizeSchema.optional(),
  cloudServiceKey: z.string().min(1).max(80).optional(),
  data: z.record(z.string(), z.unknown()),
});

const ConnectOpSchema = z.object({
  op: z.literal("connect"),
  ref: z.string().min(1).max(80).optional(),
  sourceRefOrId: z.string().min(1).max(120),
  sourcePort: PortIdSchema,
  targetRefOrId: z.string().min(1).max(120),
  targetPort: PortIdSchema,
  preset: EdgePresetIdSchema.optional(),
  style: EdgeRoutingSchema.optional(),
  arrowStart: ArrowHeadSchema.optional(),
  arrowEnd: ArrowHeadSchema.optional(),
  strokeStyle: EdgeStrokeStyleSchema.optional(),
  strokeWidth: z.number().finite().min(1).max(6).optional(),
  color: HexColorSchema.optional(),
  animated: z.boolean().optional(),
  label: z.string().max(200).optional(),
  dashed: z.boolean().optional(),
});

const UpdateEdgeOpSchema = z.object({
  op: z.literal("updateEdge"),
  edgeId: z.string().min(1).max(120),
  reverse: z.boolean().optional(),
  preset: EdgePresetIdSchema.optional(),
  style: EdgeRoutingSchema.optional(),
  arrowStart: ArrowHeadSchema.optional(),
  arrowEnd: ArrowHeadSchema.optional(),
  strokeStyle: EdgeStrokeStyleSchema.optional(),
  strokeWidth: z.number().finite().min(1).max(6).optional(),
  color: HexColorSchema.optional(),
  animated: z.boolean().optional(),
  label: z.string().max(200).nullable().optional(),
  dashed: z.boolean().optional(),
});

const InsertNodeOnEdgeOpSchema = z.object({
  op: z.literal("insertNodeOnEdge"),
  edgeId: z.string().min(1).max(120),
  ref: z.string().min(1).max(80),
  kind: NonFrameKindSchema,
  size: SizeSchema.optional(),
  cloudServiceKey: z.string().min(1).max(80).optional(),
  data: z.record(z.string(), z.unknown()),
});

const UpdateNodeOpSchema = z.object({
  op: z.literal("updateNode"),
  nodeId: z.string().min(1).max(120),
  dataPatch: z.record(z.string(), z.unknown()),
  targetFrameRefOrId: z.string().min(1).max(120).nullable().optional(),
});

const MoveNodeOpSchema = z.object({
  op: z.literal("moveNode"),
  nodeId: z.string().min(1).max(120),
  position: PositionSchema,
});

const ReparentNodeOpSchema = z.object({
  op: z.literal("reparentNode"),
  nodeId: z.string().min(1).max(120),
  newParentId: z.string().min(1).max(120).nullable().optional(),
});

const DeleteNodeOpSchema = z.object({
  op: z.literal("deleteNode"),
  nodeId: z.string().min(1).max(120),
});

const DeleteEdgeOpSchema = z.object({
  op: z.literal("deleteEdge"),
  edgeId: z.string().min(1).max(120),
});

const TidyFrameOpSchema = z.object({
  op: z.literal("tidyFrame"),
  frameRefOrId: z.string().min(1).max(120),
  mode: z.enum(["grid", "flow-lr"]),
});

export const PatchOperationSchema = z.discriminatedUnion("op", [
  AddFrameOpSchema,
  AddNodeOpSchema,
  ConnectOpSchema,
  UpdateNodeOpSchema,
  UpdateEdgeOpSchema,
  InsertNodeOnEdgeOpSchema,
  MoveNodeOpSchema,
  ReparentNodeOpSchema,
  DeleteNodeOpSchema,
  DeleteEdgeOpSchema,
  TidyFrameOpSchema,
]);

export const PatchOperationsArraySchema = z
  .array(PatchOperationSchema)
  .min(1, "At least one operation is required.")
  .max(MAX_PATCH_OPS, `Maximum ${MAX_PATCH_OPS} operations per patch.`);

export type PatchOperation = z.infer<typeof PatchOperationSchema>;

export interface PatchImpact {
  addedFrames: number;
  addedNodes: number;
  addedEdges: number;
  updatedNodes: number;
  updatedEdges: number;
  movedOrReparentedNodes: number;
  deletedNodes: number;
  deletedEdges: number;
  tidiedFrames: number;
  affectedFrameIds: string[];
}

export type PatchResult =
  | {
      ok: true;
      doc: BoardDocument;
      impact: PatchImpact;
      refMap: Record<string, string>;
    }
  | {
      ok: false;
      status: 400 | 422;
      error: string;
      details: string;
    };

const DEFAULT_SIZES: Record<Exclude<NodeKind, "frame">, { width: number; height: number }> = {
  "uml.service": { width: 196, height: 92 },
  "uml.decision": { width: 172, height: 112 },
  "uml.database": { width: 184, height: 96 },
  "uml.actor": { width: 176, height: 84 },
  card: { width: 236, height: 148 },
  sticky: { width: 184, height: 132 },
  checklist: { width: 260, height: 220 },
  kanban: { width: 540, height: 280 },
  table: { width: 420, height: 200 },
  "doc.markdown": { width: 340, height: 250 },
  emoji: { width: 96, height: 96 },
  media: { width: 260, height: 200 },
  code: { width: 340, height: 220 },
  callout: { width: 320, height: 112 },
  section: { width: 420, height: 260 },
  timeline: { width: 560, height: 168 },
  "html.widget": { width: 420, height: 320 },
  "adr.card": { width: 380, height: 320 },
  "evidence.card": { width: 360, height: 300 },
  "er.entity": { width: 300, height: 240 },
  "diagram.sequence": { width: 460, height: 320 },
  "diagram.state": { width: 440, height: 300 },
  "animation.shot": { width: 360, height: 340 },
};

function shortId(prefix: string): string {
  return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

function nextFrameOrigin(doc: BoardDocument): { x: number; y: number } {
  const frames = doc.nodes.filter((n) => n.kind === "frame") as FrameNode[];
  if (frames.length === 0) return { x: 40, y: 40 };
  let maxRight = 0;
  for (const f of frames) {
    maxRight = Math.max(maxRight, f.position.x + f.size.width);
  }
  return { x: Math.round(maxRight + 80), y: 40 };
}

/**
 * Pure atomic dry-run & application of typed semantic PatchOperation[].
 * Enforces ref resolution, locked frames, Q1 frame-delete detach, Q4 1-level nesting,
 * and full BoardDocument validation at the end.
 */
export function applyPatchOperations(
  baseDoc: BoardDocument,
  rawOps: unknown,
): PatchResult {
  const parsed = PatchOperationsArraySchema.safeParse(rawOps);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      status: 400,
      error: "INVALID_PATCH_OPS",
      details: `${first?.path.join(".") || "ops"}: ${first?.message || "Invalid patch operations."}`,
    };
  }

  let doc: BoardDocument = structuredClone(baseDoc);
  const refs = new Map<string, string>();
  const affectedFrames = new Set<string>();
  const impact: PatchImpact = {
    addedFrames: 0,
    addedNodes: 0,
    addedEdges: 0,
    updatedNodes: 0,
    updatedEdges: 0,
    movedOrReparentedNodes: 0,
    deletedNodes: 0,
    deletedEdges: 0,
    tidiedFrames: 0,
    affectedFrameIds: [],
  };

  const resolveRef = (refOrId: string): string => refs.get(refOrId) ?? refOrId;

  const resolveTargetFrameId = (
    refOrId: string,
    currentDoc: BoardDocument,
    parentId: string | undefined,
    kind: NodeKind,
  ): { ok: true; frameId: string } | { ok: false; reason: string } => {
    if (!kind.startsWith("uml.") && kind !== "card" && kind !== "adr.card") {
      return {
        ok: false,
        reason: `targetFrameRefOrId is only supported on uml.*, card, and adr.card nodes (got "${kind}").`,
      };
    }
    const targetId = resolveRef(refOrId);
    const targetNode = currentDoc.nodes.find((n) => n.id === targetId);
    if (!targetNode || targetNode.kind !== "frame") {
      return {
        ok: false,
        reason: `targetFrameRefOrId "${refOrId}" must reference an existing frame.`,
      };
    }
    if (parentId && targetId === parentId) {
      return {
        ok: false,
        reason: "targetFrameRefOrId cannot reference the node's own parent frame.",
      };
    }
    return { ok: true, frameId: targetId };
  };

  for (let i = 0; i < parsed.data.length; i += 1) {
    const op = parsed.data[i];

    if (op.op === "addFrame") {
      if (refs.has(op.ref)) {
        return {
          ok: false,
          status: 400,
          error: "DUPLICATE_PATCH_REF",
          details: `ops[${i}]: ref "${op.ref}" is already defined.`,
        };
      }
      const existingFrames = doc.nodes.filter((n) => n.kind === "frame");
      const id = shortId("frame");
      refs.set(op.ref, id);
      const frame: FrameNode = {
        id,
        kind: "frame",
        position: op.position ?? nextFrameOrigin(doc),
        size: op.size ?? { width: 640, height: 420 },
        data: {
          title: op.title.trim(),
          ...(op.description?.trim() ? { description: op.description.trim() } : {}),
          fill: op.fill ?? "#FFFFFF",
          borderColor: "#CBD5E1",
          clipContent: op.clipContent ?? true,
          order: existingFrames.length,
        },
      };
      const res = addNode(doc, frame);
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.addedFrames += 1;
      affectedFrames.add(id);
      continue;
    }

    if (op.op === "addNode") {
      if (refs.has(op.ref)) {
        return {
          ok: false,
          status: 400,
          error: "DUPLICATE_PATCH_REF",
          details: `ops[${i}]: ref "${op.ref}" is already defined.`,
        };
      }
      const hydrated = hydrateCloudServiceData(op.kind, op.data, op.cloudServiceKey);
      if (!hydrated.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${hydrated.reason}` };
      }
      const id = shortId("n");
      refs.set(op.ref, id);
      const parentId = op.parentRefOrId ? resolveRef(op.parentRefOrId) : undefined;
      const nodeData: Record<string, unknown> = { ...hydrated.data };
      const rawTargetRef =
        op.targetFrameRefOrId ??
        (typeof nodeData.targetFrameId === "string" ? nodeData.targetFrameId : undefined);
      if (rawTargetRef !== undefined) {
        const tf = resolveTargetFrameId(rawTargetRef, doc, parentId, op.kind);
        if (!tf.ok) {
          return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${tf.reason}` };
        }
        nodeData.targetFrameId = tf.frameId;
      }
      const node = {
        id,
        kind: op.kind,
        parentId,
        position: op.position ?? { x: 40, y: 76 },
        size: op.size ?? DEFAULT_SIZES[op.kind],
        data: nodeData,
      } as BoardNode;
      const res = addNode(doc, node);
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.addedNodes += 1;
      if (parentId) affectedFrames.add(parentId);
      continue;
    }

    if (op.op === "connect") {
      const id = shortId("e");
      if (op.ref) refs.set(op.ref, id);
      const source = resolveRef(op.sourceRefOrId);
      const target = resolveRef(op.targetRefOrId);
      const presetPatch = resolveEdgePresetPatch(op.preset);
      const res = addEdge(doc, {
        id,
        source,
        sourcePort: op.sourcePort,
        target,
        targetPort: op.targetPort,
        style: op.style ?? presetPatch.style ?? "orthogonal",
        ...(op.arrowStart !== undefined || presetPatch.arrowStart !== undefined
          ? { arrowStart: op.arrowStart ?? presetPatch.arrowStart }
          : {}),
        arrowEnd: op.arrowEnd ?? presetPatch.arrowEnd ?? "arrow",
        ...(op.strokeStyle !== undefined || presetPatch.strokeStyle !== undefined
          ? { strokeStyle: op.strokeStyle ?? presetPatch.strokeStyle }
          : {}),
        ...(op.strokeWidth !== undefined || presetPatch.strokeWidth !== undefined
          ? { strokeWidth: op.strokeWidth ?? presetPatch.strokeWidth }
          : {}),
        ...(op.color !== undefined || presetPatch.color !== undefined
          ? { color: op.color ?? presetPatch.color }
          : {}),
        ...(op.animated !== undefined || presetPatch.animated !== undefined
          ? { animated: op.animated ?? presetPatch.animated }
          : {}),
        ...(op.label !== undefined ? { label: op.label } : {}),
        ...(op.dashed !== undefined || presetPatch.dashed !== undefined
          ? { dashed: op.dashed ?? presetPatch.dashed }
          : {}),
      });
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.addedEdges += 1;
      const srcParent = doc.nodes.find((n) => n.id === source)?.parentId;
      const tgtParent = doc.nodes.find((n) => n.id === target)?.parentId;
      if (srcParent) affectedFrames.add(srcParent);
      if (tgtParent) affectedFrames.add(tgtParent);
      continue;
    }

    if (op.op === "updateEdge") {
      const edgeId = resolveRef(op.edgeId);
      const existingEdge = doc.edges.find((e) => e.id === edgeId);
      if (!existingEdge) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: Edge "${op.edgeId}" not found.` };
      }
      if (op.reverse) {
        const rev = reverseEdge(doc, edgeId);
        if (!rev.ok) {
          return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${rev.reason}` };
        }
        doc = rev.doc;
      }
      const presetPatch = resolveEdgePresetPatch(op.preset);
      const stylePatch: Record<string, unknown> = { ...presetPatch };
      if (op.style !== undefined) stylePatch.style = op.style;
      if (op.arrowStart !== undefined) stylePatch.arrowStart = op.arrowStart;
      if (op.arrowEnd !== undefined) stylePatch.arrowEnd = op.arrowEnd;
      if (op.strokeStyle !== undefined) stylePatch.strokeStyle = op.strokeStyle;
      if (op.strokeWidth !== undefined) stylePatch.strokeWidth = op.strokeWidth;
      if (op.color !== undefined) stylePatch.color = op.color;
      if (op.animated !== undefined) stylePatch.animated = op.animated;
      if (op.dashed !== undefined) stylePatch.dashed = op.dashed;
      if (op.label !== undefined) stylePatch.label = op.label === null ? undefined : op.label;
      if (Object.keys(stylePatch).length > 0) {
        const upd = updateEdge(doc, edgeId, stylePatch);
        if (!upd.ok) {
          return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${upd.reason}` };
        }
        doc = upd.doc;
      }
      impact.updatedEdges += 1;
      const srcParent = doc.nodes.find((n) => n.id === existingEdge.source)?.parentId;
      const tgtParent = doc.nodes.find((n) => n.id === existingEdge.target)?.parentId;
      if (srcParent) affectedFrames.add(srcParent);
      if (tgtParent) affectedFrames.add(tgtParent);
      continue;
    }

    if (op.op === "insertNodeOnEdge") {
      if (refs.has(op.ref)) {
        return {
          ok: false,
          status: 400,
          error: "DUPLICATE_PATCH_REF",
          details: `ops[${i}]: ref "${op.ref}" is already defined.`,
        };
      }
      const edgeId = resolveRef(op.edgeId);
      const hydrated = hydrateCloudServiceData(op.kind, op.data, op.cloudServiceKey);
      if (!hydrated.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${hydrated.reason}` };
      }
      const res = insertNodeOnEdge(
        doc,
        edgeId,
        (id, pos, parentId) =>
          ({
            id,
            kind: op.kind,
            parentId,
            position: pos,
            size: op.size ?? DEFAULT_SIZES[op.kind],
            data: hydrated.data,
          }) as BoardNode,
        shortId,
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      refs.set(op.ref, res.createdNodeId);
      impact.addedNodes += 1;
      impact.addedEdges += 2;
      impact.deletedEdges += 1;
      const created = doc.nodes.find((n) => n.id === res.createdNodeId);
      if (created?.parentId) affectedFrames.add(created.parentId);
      continue;
    }

    if (op.op === "updateNode") {
      const nodeId = resolveRef(op.nodeId);
      const existing = doc.nodes.find((n) => n.id === nodeId);
      if (!existing) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: Node "${op.nodeId}" not found.` };
      }
      const nextPatch: Record<string, unknown> = { ...op.dataPatch };
      let clearTargetFrame = false;
      if (op.targetFrameRefOrId === null) {
        clearTargetFrame = true;
        delete nextPatch.targetFrameId;
      } else {
        const rawTargetRef =
          op.targetFrameRefOrId ??
          (typeof nextPatch.targetFrameId === "string" ? nextPatch.targetFrameId : undefined);
        if (rawTargetRef !== undefined) {
          const tf = resolveTargetFrameId(rawTargetRef, doc, existing.parentId, existing.kind);
          if (!tf.ok) {
            return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${tf.reason}` };
          }
          nextPatch.targetFrameId = tf.frameId;
        }
      }
      const res = updateNodeData(doc, nodeId, (node) => {
        const merged = { ...node.data, ...nextPatch } as Record<string, unknown>;
        if (clearTargetFrame) delete merged.targetFrameId;
        return { ...node, data: merged } as BoardNode;
      });
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.updatedNodes += 1;
      const node = doc.nodes.find((n) => n.id === nodeId);
      if (node?.kind === "frame") affectedFrames.add(node.id);
      else if (node?.parentId) affectedFrames.add(node.parentId);
      continue;
    }

    if (op.op === "moveNode") {
      const nodeId = resolveRef(op.nodeId);
      const res = moveNode(doc, nodeId, op.position);
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.movedOrReparentedNodes += 1;
      const node = doc.nodes.find((n) => n.id === nodeId);
      if (node?.kind === "frame") affectedFrames.add(node.id);
      else if (node?.parentId) affectedFrames.add(node.parentId);
      continue;
    }

    if (op.op === "reparentNode") {
      const nodeId = resolveRef(op.nodeId);
      const nextParent =
        op.newParentId === null || op.newParentId === undefined
          ? undefined
          : resolveRef(op.newParentId);
      const oldParent = doc.nodes.find((n) => n.id === nodeId)?.parentId;
      const res = reparentNode(doc, nodeId, nextParent);
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.movedOrReparentedNodes += 1;
      if (oldParent) affectedFrames.add(oldParent);
      if (nextParent) affectedFrames.add(nextParent);
      continue;
    }

    if (op.op === "deleteNode") {
      const nodeId = resolveRef(op.nodeId);
      const existing = doc.nodes.find((n) => n.id === nodeId);
      const res = deleteNode(doc, nodeId);
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.deletedNodes += 1;
      if (existing?.kind === "frame") affectedFrames.add(existing.id);
      else if (existing?.parentId) affectedFrames.add(existing.parentId);
      continue;
    }

    if (op.op === "deleteEdge") {
      const res = deleteEdge(doc, resolveRef(op.edgeId));
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.deletedEdges += 1;
      continue;
    }

    if (op.op === "tidyFrame") {
      const frameId = resolveRef(op.frameRefOrId);
      const res = tidyFrame(doc, frameId, op.mode);
      if (!res.ok) {
        return { ok: false, status: 400, error: "PATCH_FAILED", details: `ops[${i}]: ${res.reason}` };
      }
      doc = res.doc;
      impact.tidiedFrames += 1;
      affectedFrames.add(frameId);
    }
  }

  const finalCheck = validateBoardDocument(doc);
  if (!finalCheck.ok) {
    return {
      ok: false,
      status: finalCheck.status,
      error: finalCheck.error,
      details: finalCheck.details,
    };
  }

  impact.affectedFrameIds = [...affectedFrames];
  return {
    ok: true,
    doc: finalCheck.value,
    impact,
    refMap: Object.fromEntries(refs.entries()),
  };
}
