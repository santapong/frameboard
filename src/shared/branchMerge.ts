import { sortFramesFirst } from "./coordinates.js";
import {
  type BoardDocument,
  type BoardNode,
  type CommentThread,
  type ConnectorEdge,
  type VotingSession,
  validateBoardDocument,
} from "./schema.js";

export type ConflictResolutionChoice = "ours" | "theirs";

export type SemanticConflictKind =
  | "title-both-modified"
  | "node-both-modified"
  | "node-modify-vs-delete"
  | "edge-both-modified"
  | "edge-modify-vs-delete";

export interface SemanticConflict {
  id: string;
  kind: SemanticConflictKind;
  targetId: string;
  label: string;
  fields: string[];
  oursSummary: string;
  theirsSummary: string;
  oursValue: unknown;
  theirsValue: unknown;
}

export interface MergePreviewResult {
  clean: boolean;
  targetBranch: string;
  sourceBranch: string;
  autoMergedCount: number;
  conflicts: SemanticConflict[];
  mergedDoc: BoardDocument | null;
  validationError: string | null;
  agentPrompt: string;
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
}

function same(a: unknown, b: unknown): boolean {
  return stableJson(a) === stableJson(b);
}

function diffFields(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const changed: string[] = [];
  for (const k of keys) {
    if (k === "data" && typeof a.data === "object" && a.data && typeof b.data === "object" && b.data) {
      const da = a.data as Record<string, unknown>;
      const db = b.data as Record<string, unknown>;
      const dKeys = new Set([...Object.keys(da), ...Object.keys(db)]);
      for (const dk of dKeys) {
        if (!same(da[dk], db[dk])) changed.push(`data.${dk}`);
      }
    } else if (!same(a[k], b[k])) {
      changed.push(k);
    }
  }
  return changed.sort();
}

function nodeLabel(n: BoardNode): string {
  const d = n.data as { title?: string; label?: string; text?: string; emoji?: string };
  return d.title || d.label || d.text?.slice(0, 32) || d.emoji || n.id;
}

function summarizeNode(n: BoardNode | undefined): string {
  if (!n) return "(deleted)";
  return `${n.kind} · "${nodeLabel(n)}" @ (${Math.round(n.position.x)}, ${Math.round(n.position.y)})`;
}

function summarizeEdge(e: ConnectorEdge | undefined): string {
  if (!e) return "(deleted)";
  return `${e.source} -> ${e.target}${e.label ? ` ("${e.label}")` : ""} [${e.style}/${e.arrowEnd}]`;
}

/**
 * Pure 3-way semantic graph merge comparing `ours` (target) and `theirs` (source)
 * against their common ancestor `base`. Produces human- and agent-readable
 * field-level conflict descriptions instead of noisy raw JSON line diffs.
 */
export function mergeBoardBranches(
  base: BoardDocument,
  ours: BoardDocument,
  theirs: BoardDocument,
  opts: {
    targetBranch: string;
    sourceBranch: string;
    resolutions?: Record<string, ConflictResolutionChoice>;
  },
): MergePreviewResult {
  const resolutions = opts.resolutions ?? {};
  const conflicts: SemanticConflict[] = [];
  let autoMergedCount = 0;

  // 1. Title merge
  let mergedTitle = ours.title;
  if (base.title === ours.title && base.title !== theirs.title) {
    mergedTitle = theirs.title;
    autoMergedCount += 1;
  } else if (base.title !== ours.title && base.title !== theirs.title && ours.title !== theirs.title) {
    const cid = "title";
    const choice = resolutions[cid];
    if (choice === "ours") mergedTitle = ours.title;
    else if (choice === "theirs") mergedTitle = theirs.title;
    else {
      conflicts.push({
        id: cid,
        kind: "title-both-modified",
        targetId: ours.id,
        label: "Board Title",
        fields: ["title"],
        oursSummary: ours.title,
        theirsSummary: theirs.title,
        oursValue: ours.title,
        theirsValue: theirs.title,
      });
    }
  }

  // 2. Nodes 3-way merge by ID
  const baseNodes = new Map(base.nodes.map((n) => [n.id, n]));
  const oursNodes = new Map(ours.nodes.map((n) => [n.id, n]));
  const theirsNodes = new Map(theirs.nodes.map((n) => [n.id, n]));
  const oursLockedFrames = new Set(
    ours.nodes.filter((n) => n.kind === "frame" && n.locked).map((n) => n.id),
  );
  const isProtectedInOurs = (node: BoardNode | undefined): boolean => {
    if (!node) return false;
    if (node.locked) return true;
    return node.parentId !== undefined && oursLockedFrames.has(node.parentId);
  };
  const allNodeIds = new Set([...baseNodes.keys(), ...oursNodes.keys(), ...theirsNodes.keys()]);
  const mergedNodes: BoardNode[] = [];

  for (const id of allNodeIds) {
    const b = baseNodes.get(id);
    const o = oursNodes.get(id);
    const t = theirsNodes.get(id);

    const oChanged = !same(b, o);
    const tChanged = !same(b, t);

    if (!oChanged && !tChanged) {
      if (o) mergedNodes.push(structuredClone(o));
      continue;
    }
    if (oChanged && !tChanged) {
      if (o) mergedNodes.push(structuredClone(o));
      continue;
    }
    if (!oChanged && tChanged) {
      const lockedInOurs = isProtectedInOurs(o) || isProtectedInOurs(t);
      if (lockedInOurs) {
        const cid = `node:${id}`;
        const choice = resolutions[cid];
        if (choice === "ours") {
          if (o) mergedNodes.push(structuredClone(o));
          continue;
        }
        if (choice === "theirs") {
          if (t) mergedNodes.push(structuredClone(t));
          continue;
        }
        const isDelConflict = !o || !t;
        const fields = [
          "locked",
          ...(o && t
            ? diffFields(o as unknown as Record<string, unknown>, t as unknown as Record<string, unknown>)
            : ["deleted"]),
        ];
        conflicts.push({
          id: cid,
          kind: isDelConflict ? "node-modify-vs-delete" : "node-both-modified",
          targetId: id,
          label: nodeLabel(o ?? t ?? b!),
          fields,
          oursSummary: `${summarizeNode(o)} [locked]`,
          theirsSummary: summarizeNode(t),
          oursValue: o ?? null,
          theirsValue: t ?? null,
        });
        if (o) mergedNodes.push(structuredClone(o));
        continue;
      }
      if (t) mergedNodes.push(structuredClone(t));
      autoMergedCount += 1;
      continue;
    }
    // Both changed — check if identical change (convergent edit = no conflict!)
    if (same(o, t)) {
      if (o) mergedNodes.push(structuredClone(o));
      continue;
    }

    const cid = `node:${id}`;
    const choice = resolutions[cid];
    if (choice === "ours") {
      if (o) mergedNodes.push(structuredClone(o));
      continue;
    }
    if (choice === "theirs") {
      if (t) mergedNodes.push(structuredClone(t));
      continue;
    }

    const isDelConflict = !o || !t;
    const fields =
      o && t
        ? diffFields(o as unknown as Record<string, unknown>, t as unknown as Record<string, unknown>)
        : ["deleted"];
    conflicts.push({
      id: cid,
      kind: isDelConflict ? "node-modify-vs-delete" : "node-both-modified",
      targetId: id,
      label: nodeLabel(o ?? t ?? b!),
      fields,
      oursSummary: summarizeNode(o),
      theirsSummary: summarizeNode(t),
      oursValue: o ?? null,
      theirsValue: t ?? null,
    });
    if (o) mergedNodes.push(structuredClone(o));
  }

  // Detach any surviving child node whose parent frame was deleted (Q1 semantics)
  // and sort frames before children so ReactFlow parentId invariants hold.
  const survivingFrames = new Set(mergedNodes.filter((n) => n.kind === "frame").map((n) => n.id));
  const detachedNodes: BoardNode[] = mergedNodes.map((n) => {
    if (n.kind !== "frame" && n.parentId && !survivingFrames.has(n.parentId)) {
      const deletedFrame = oursNodes.get(n.parentId) ?? theirsNodes.get(n.parentId) ?? baseNodes.get(n.parentId);
      const nextPos = deletedFrame
        ? { x: deletedFrame.position.x + n.position.x, y: deletedFrame.position.y + n.position.y }
        : { ...n.position };
      const { parentId: _removed, ...rest } = n;
      return { ...rest, position: nextPos } as BoardNode;
    }
    return n;
  });
  const orderedNodes = sortFramesFirst(detachedNodes);

  // 3. Edges 3-way merge by ID
  const baseEdges = new Map(base.edges.map((e) => [e.id, e]));
  const oursEdges = new Map(ours.edges.map((e) => [e.id, e]));
  const theirsEdges = new Map(theirs.edges.map((e) => [e.id, e]));
  const allEdgeIds = new Set([...baseEdges.keys(), ...oursEdges.keys(), ...theirsEdges.keys()]);
  const nodeIdSet = new Set(orderedNodes.map((n) => n.id));
  const mergedEdges: ConnectorEdge[] = [];

  for (const id of allEdgeIds) {
    const b = baseEdges.get(id);
    const o = oursEdges.get(id);
    const t = theirsEdges.get(id);
    const oChanged = !same(b, o);
    const tChanged = !same(b, t);

    let chosen: ConnectorEdge | undefined;
    let isAutoMergedFromTheirs = false;
    if (!oChanged && !tChanged) chosen = o;
    else if (oChanged && !tChanged) chosen = o;
    else if (!oChanged && tChanged) {
      chosen = t;
      isAutoMergedFromTheirs = true;
    } else if (same(o, t)) {
      chosen = o;
    } else {
      const cid = `edge:${id}`;
      const choice = resolutions[cid];
      if (choice === "ours") chosen = o;
      else if (choice === "theirs") chosen = t;
      else {
        const isDelConflict = !o || !t;
        const fields =
          o && t
            ? diffFields(o as unknown as Record<string, unknown>, t as unknown as Record<string, unknown>)
            : ["deleted"];
        conflicts.push({
          id: cid,
          kind: isDelConflict ? "edge-modify-vs-delete" : "edge-both-modified",
          targetId: id,
          label: (o ?? t ?? b)?.label || `Connector ${id}`,
          fields,
          oursSummary: summarizeEdge(o),
          theirsSummary: summarizeEdge(t),
          oursValue: o ?? null,
          theirsValue: t ?? null,
        });
        chosen = o;
      }
    }

    // Drop dangling edges only if an endpoint was intentionally removed in a clean/resolved merge.
    if (chosen && nodeIdSet.has(chosen.source) && nodeIdSet.has(chosen.target)) {
      mergedEdges.push(structuredClone(chosen));
      if (isAutoMergedFromTheirs) autoMergedCount += 1;
    } else if (isAutoMergedFromTheirs && !chosen) {
      autoMergedCount += 1;
    }
  }

  // 4. Comments 3-way merge by ID
  let mergedComments: CommentThread[] | undefined;
  if (base.comments !== undefined || ours.comments !== undefined || theirs.comments !== undefined) {
    const baseComments = new Map((base.comments ?? []).map((c) => [c.id, c]));
    const oursComments = new Map((ours.comments ?? []).map((c) => [c.id, c]));
    const theirsComments = new Map((theirs.comments ?? []).map((c) => [c.id, c]));
    const allCommentIds = new Set([
      ...oursComments.keys(),
      ...theirsComments.keys(),
      ...baseComments.keys(),
    ]);
    const list: CommentThread[] = [];
    for (const cid of allCommentIds) {
      const bc = baseComments.get(cid);
      const oc = oursComments.get(cid);
      const tc = theirsComments.get(cid);
      const oCh = !same(bc, oc);
      const tCh = !same(bc, tc);
      if (!oCh && !tCh) {
        if (oc) list.push(structuredClone(oc));
      } else if (oCh && !tCh) {
        if (oc) list.push(structuredClone(oc));
      } else if (!oCh && tCh) {
        if (tc) list.push(structuredClone(tc));
        autoMergedCount += 1;
      } else if (same(oc, tc)) {
        if (oc) list.push(structuredClone(oc));
      } else if (oc && tc && oc.text === tc.text && tc.resolved && !oc.resolved) {
        list.push(structuredClone(tc));
        autoMergedCount += 1;
      } else if (oc) {
        list.push(structuredClone(oc));
      }
    }
    if (list.length > 0 || ours.comments !== undefined) {
      mergedComments = list;
    }
  }

  // 5. Voting 3-way merge per voter key
  let mergedVoting: VotingSession | undefined;
  if (base.voting !== undefined || ours.voting !== undefined || theirs.voting !== undefined) {
    const bv: VotingSession = base.voting ?? { active: false, maxVotesPerPerson: 3, votesByVoter: {} };
    const ov: VotingSession = ours.voting ?? { active: false, maxVotesPerPerson: 3, votesByVoter: {} };
    const tv: VotingSession = theirs.voting ?? { active: false, maxVotesPerPerson: 3, votesByVoter: {} };

    const active = ov.active === bv.active && tv.active !== bv.active ? tv.active : ov.active;
    const maxVotesPerPerson =
      ov.maxVotesPerPerson === bv.maxVotesPerPerson && tv.maxVotesPerPerson !== bv.maxVotesPerPerson
        ? tv.maxVotesPerPerson
        : ov.maxVotesPerPerson;

    const voters = new Set([
      ...Object.keys(bv.votesByVoter),
      ...Object.keys(ov.votesByVoter),
      ...Object.keys(tv.votesByVoter),
    ]);
    const votesByVoter: Record<string, string[]> = {};
    let votingChangedFromTheirs = active !== ov.active || maxVotesPerPerson !== ov.maxVotesPerPerson;
    for (const voter of voters) {
      const bList = bv.votesByVoter[voter];
      const oList = ov.votesByVoter[voter];
      const tList = tv.votesByVoter[voter];
      const oCh = !same(bList, oList);
      const tCh = !same(bList, tList);
      let chosen: string[] | undefined;
      if (!oCh && tCh) {
        chosen = tList;
        votingChangedFromTheirs = true;
      } else {
        chosen = oList;
      }
      if (chosen !== undefined) {
        const filtered = chosen.filter((tid) => nodeIdSet.has(tid));
        if (filtered.length > 0) votesByVoter[voter] = filtered;
      }
    }
    if (votingChangedFromTheirs) autoMergedCount += 1;
    mergedVoting = { active, maxVotesPerPerson, votesByVoter };
  }

  // 6. Metadata 3-way merge (group & tags)
  let mergedMetadata = ours.metadata ? structuredClone(ours.metadata) : undefined;
  if (base.metadata !== undefined || ours.metadata !== undefined || theirs.metadata !== undefined) {
    const bm = base.metadata ?? {};
    const om = ours.metadata ?? {};
    const tm = theirs.metadata ?? {};
    const nextMeta: NonNullable<BoardDocument["metadata"]> = structuredClone(om);

    if (om.group === bm.group && tm.group !== bm.group) {
      if (tm.group !== undefined) nextMeta.group = tm.group;
      else delete nextMeta.group;
      autoMergedCount += 1;
    }

    if (om.lens === bm.lens && tm.lens !== bm.lens) {
      if (tm.lens !== undefined) nextMeta.lens = tm.lens;
      else delete nextMeta.lens;
      autoMergedCount += 1;
    }

    const baseTags = bm.tags ?? [];
    const oursTags = om.tags ?? [];
    const theirsTags = tm.tags ?? [];
    if (!same(baseTags, theirsTags)) {
      const baseSet = new Set(baseTags);
      const oursSet = new Set(oursTags);
      const theirsSet = new Set(theirsTags);
      const mergedTags: string[] = [];
      for (const tag of oursTags) {
        if (baseSet.has(tag) && !theirsSet.has(tag)) continue;
        if (!mergedTags.includes(tag)) mergedTags.push(tag);
      }
      for (const tag of theirsTags) {
        if (!baseSet.has(tag) && !oursSet.has(tag) && !mergedTags.includes(tag)) {
          mergedTags.push(tag);
        }
      }
      const capped = mergedTags.slice(0, 20);
      if (!same(oursTags, capped)) {
        autoMergedCount += 1;
      }
      if (capped.length > 0) nextMeta.tags = capped;
      else delete nextMeta.tags;
    }

    mergedMetadata = Object.keys(nextMeta).length > 0 ? nextMeta : undefined;
  }

  const candidate: BoardDocument = {
    ...structuredClone(ours),
    title: mergedTitle,
    nodes: orderedNodes,
    edges: mergedEdges,
    ...(mergedComments !== undefined ? { comments: mergedComments } : {}),
    ...(mergedVoting !== undefined ? { voting: mergedVoting } : {}),
    ...(mergedMetadata !== undefined ? { metadata: mergedMetadata } : {}),
  };
  if (mergedComments === undefined) delete candidate.comments;
  if (mergedVoting === undefined) delete candidate.voting;
  if (mergedMetadata === undefined) delete candidate.metadata;

  let mergedDoc: BoardDocument | null = null;
  let validationError: string | null = null;
  if (conflicts.length === 0) {
    const check = validateBoardDocument(candidate);
    if (check.ok) mergedDoc = check.value;
    else validationError = check.details;
  }

  const agentPrompt =
    conflicts.length === 0
      ? `No conflicts merging "${opts.sourceBranch}" into "${opts.targetBranch}".`
      : [
          `Resolve ${conflicts.length} Frameboard merge conflict(s) merging "${opts.sourceBranch}" (theirs) into "${opts.targetBranch}" (ours):`,
          ...conflicts.map(
            (c, i) =>
              `${i + 1}. [${c.id}] ${c.label} (${c.kind}; fields: ${c.fields.join(", ")})\n   - ours (${opts.targetBranch}): ${c.oursSummary}\n   - theirs (${opts.sourceBranch}): ${c.theirsSummary}`,
          ),
          `Reply with a resolutions map: { "<conflictId>": "ours" | "theirs" } (or propose a combined patch via propose_patch).`,
        ].join("\n");

  return {
    clean: conflicts.length === 0 && validationError === null,
    targetBranch: opts.targetBranch,
    sourceBranch: opts.sourceBranch,
    autoMergedCount,
    conflicts,
    mergedDoc,
    validationError,
    agentPrompt,
  };
}
