import type { BoardDocument, EdgeRouting, PortId } from "./schema.js";

export interface Point {
  x: number;
  y: number;
}

export interface WorldRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoutedEdgeResult {
  path: string;
  labelX: number;
  labelY: number;
  points: Point[];
  detoured: boolean;
}

const OBSTACLE_PAD = 12;
const CLEAR_SEG_PAD = 8;
const STUB_LEN = 18;
const PERIM_PAD = 30;
const BEND_PENALTY = 42;
const MAX_GRID_AXIS = 44;

const PORT_NORMALS: Record<PortId, Point> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
};

export function portNormal(port: PortId): Point {
  return PORT_NORMALS[port];
}

export function portAnchor(rect: WorldRect, port: PortId): Point {
  switch (port) {
    case "left":
      return { x: rect.x, y: rect.y + rect.h / 2 };
    case "right":
      return { x: rect.x + rect.w, y: rect.y + rect.h / 2 };
    case "top":
      return { x: rect.x + rect.w / 2, y: rect.y };
    case "bottom":
      return { x: rect.x + rect.w / 2, y: rect.y + rect.h };
  }
}

/**
 * Extracts world-space obstacle rectangles for all solid diagram nodes
 * (excluding container frames and translucent section zones).
 */
export function buildObstacleRects(
  doc: BoardDocument,
  livePositions?: Record<string, Point>,
  liveSizes?: Record<string, { width: number; height: number }>,
): WorldRect[] {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const worldPos = (id: string): Point => {
    const n = byId.get(id);
    if (!n) return { x: 0, y: 0 };
    const local = livePositions?.[id] ?? n.position;
    if (!n.parentId) return local;
    const p = byId.get(n.parentId);
    const parentPos = p ? livePositions?.[p.id] ?? p.position : { x: 0, y: 0 };
    return { x: parentPos.x + local.x, y: parentPos.y + local.y };
  };

  const rects: WorldRect[] = [];
  for (const n of doc.nodes) {
    if (n.kind === "frame" || n.kind === "section") continue;
    const pos = worldPos(n.id);
    const sz = liveSizes?.[n.id] ?? n.size;
    rects.push({ id: n.id, x: pos.x, y: pos.y, w: sz.width, h: sz.height });
  }
  return rects;
}

function rectsOverlap(a: LabelRect, b: LabelRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function expandRect(r: WorldRect | LabelRect, pad: number): LabelRect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}

function pointInRect(p: Point, r: LabelRect): boolean {
  return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
}

/**
 * Checks if an axis-aligned segment (a -> b) strictly crosses the interior of rect `r`.
 */
function orthoSegmentHitsRect(a: Point, b: Point, r: LabelRect): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  // Strict interior overlap so routes can glide along a padded rectangle edge.
  return maxX > r.x + 0.5 && minX < r.x + r.w - 0.5 && maxY > r.y + 0.5 && minY < r.y + r.h - 0.5;
}

/**
 * Liang-Barsky / sampled intersection test for arbitrary (possibly diagonal) segment.
 */
export function segmentHitsRect(a: Point, b: Point, r: LabelRect): boolean {
  if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) {
    return orthoSegmentHitsRect(a, b, r);
  }
  const steps = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 14));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (pointInRect(p, r)) return true;
  }
  return false;
}

function polylineHitsObstacles(pts: Point[], obstacles: LabelRect[]): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    for (const r of obstacles) {
      if (orthoSegmentHitsRect(pts[i], pts[i + 1], r)) return true;
    }
  }
  return false;
}

function dedupeSorted(vals: number[], eps = 1.5): number[] {
  const sorted = vals.slice().sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(v - out[out.length - 1]) > eps) {
      out.push(v);
    }
  }
  return out;
}

function simplifyOrtho(pts: Point[]): Point[] {
  if (pts.length <= 2) return pts;
  const deduped: Point[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = deduped[deduped.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) > 0.5) {
      deduped.push(pts[i]);
    }
  }
  if (deduped.length <= 2) return deduped;
  const out: Point[] = [deduped[0]];
  for (let i = 1; i < deduped.length - 1; i++) {
    const a = out[out.length - 1];
    const b = deduped[i];
    const c = deduped[i + 1];
    const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
    const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
    if (!sameX && !sameY) out.push(b);
  }
  out.push(deduped[deduped.length - 1]);
  return out;
}

function buildSvgPath(pts: Point[], radius: number): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (radius <= 0 || pts.length === 2) {
    return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  }
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const l1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const l2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    if (r < 0.5) {
      d += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      continue;
    }
    const p1x = curr.x - ((curr.x - prev.x) / l1) * r;
    const p1y = curr.y - ((curr.y - prev.y) / l1) * r;
    const p2x = curr.x + ((next.x - curr.x) / l2) * r;
    const p2y = curr.y + ((next.y - curr.y) / l2) * r;
    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function findNearestIndex(arr: number[], val: number): number {
  let best = 0;
  let bestD = Math.abs(arr[0] - val);
  for (let i = 1; i < arr.length; i++) {
    const d = Math.abs(arr[i] - val);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function buildDirectCandidates(start: Point, sPort: PortId, end: Point, tPort: PortId): Point[][] {
  const sn = portNormal(sPort);
  const tn = portNormal(tPort);
  const sHoriz = sn.x !== 0;
  const tHoriz = tn.x !== 0;
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;

  const cands: Point[][] = [];
  if (sHoriz && tHoriz) {
    cands.push([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
  } else if (!sHoriz && !tHoriz) {
    cands.push([start, { x: start.x, y: midY }, { x: end.x, y: midY }, end]);
  } else if (sHoriz && !tHoriz) {
    cands.push([start, { x: end.x, y: start.y }, end]);
    cands.push([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
  } else {
    cands.push([start, { x: start.x, y: end.y }, end]);
    cands.push([start, { x: start.x, y: midY }, { x: end.x, y: midY }, end]);
  }
  return cands;
}

function safeStubPoint(
  anchor: Point,
  port: PortId,
  otherObs: WorldRect[],
): Point {
  const n = portNormal(port);
  let maxLen = STUB_LEN;
  for (const o of otherObs) {
    if (n.x === 1 && anchor.y >= o.y - 4 && anchor.y <= o.y + o.h + 4 && o.x >= anchor.x) {
      maxLen = Math.min(maxLen, Math.max(4, (o.x - anchor.x) * 0.5));
    } else if (n.x === -1 && anchor.y >= o.y - 4 && anchor.y <= o.y + o.h + 4 && o.x + o.w <= anchor.x) {
      maxLen = Math.min(maxLen, Math.max(4, (anchor.x - (o.x + o.w)) * 0.5));
    } else if (n.y === 1 && anchor.x >= o.x - 4 && anchor.x <= o.x + o.w + 4 && o.y >= anchor.y) {
      maxLen = Math.min(maxLen, Math.max(4, (o.y - anchor.y) * 0.5));
    } else if (n.y === -1 && anchor.x >= o.x - 4 && anchor.x <= o.x + o.w + 4 && o.y + o.h <= anchor.y) {
      maxLen = Math.min(maxLen, Math.max(4, (anchor.y - (o.y + o.h)) * 0.5));
    }
  }
  return { x: anchor.x + n.x * maxLen, y: anchor.y + n.y * maxLen };
}

function downsampleKeepingEndpoints(sorted: number[], maxLen: number): number[] {
  if (sorted.length <= maxLen) return sorted;
  const keep = new Set<number>([sorted[0], sorted[sorted.length - 1]]);
  const step = (sorted.length - 1) / (maxLen - 1);
  for (let i = 1; i < maxLen - 1; i++) {
    keep.add(sorted[Math.round(i * step)]);
  }
  return Array.from(keep).sort((a, b) => a - b);
}

/**
 * Compact A* orthogonal pathfinder on a sparse coordinate lattice derived from
 * obstacle bounding boxes + outer corridor perimeter.
 */
function aStarOrtho(start: Point, end: Point, rawObstacles: WorldRect[], pad = 4): Point[] | null {
  const padded = rawObstacles.map((o) => expandRect(o, pad));
  let minX = Math.min(start.x, end.x);
  let maxX = Math.max(start.x, end.x);
  let minY = Math.min(start.y, end.y);
  let maxY = Math.max(start.y, end.y);

  const xsRaw = [start.x, end.x, (start.x + end.x) / 2];
  const ysRaw = [start.y, end.y, (start.y + end.y) / 2];

  for (const o of rawObstacles) {
    const l = o.x - OBSTACLE_PAD;
    const r = o.x + o.w + OBSTACLE_PAD;
    const t = o.y - OBSTACLE_PAD;
    const b = o.y + o.h + OBSTACLE_PAD;
    xsRaw.push(l, r);
    ysRaw.push(t, b);
    minX = Math.min(minX, l);
    maxX = Math.max(maxX, r);
    minY = Math.min(minY, t);
    maxY = Math.max(maxY, b);
  }

  xsRaw.push(minX - PERIM_PAD, maxX + PERIM_PAD);
  ysRaw.push(minY - PERIM_PAD, maxY + PERIM_PAD);

  let xs = dedupeSorted(xsRaw);
  let ys = dedupeSorted(ysRaw);

  // Add tight-gap corridor midpoints so stubs between stacked cards can escape laterally.
  if (xs.length < 24) {
    const mids: number[] = [];
    for (let i = 0; i < xs.length - 1; i++) mids.push((xs[i] + xs[i + 1]) / 2);
    xs = dedupeSorted([...xs, ...mids]);
  }
  if (ys.length < 24) {
    const mids: number[] = [];
    for (let i = 0; i < ys.length - 1; i++) mids.push((ys[i] + ys[i + 1]) / 2);
    ys = dedupeSorted([...ys, ...mids]);
  }
  // Never drop outer escape perimeter or endpoints when capping lattice resolution.
  xs = downsampleKeepingEndpoints(dedupeSorted([...xs, start.x, end.x]), MAX_GRID_AXIS);
  ys = downsampleKeepingEndpoints(dedupeSorted([...ys, start.y, end.y]), MAX_GRID_AXIS);
  if (!xs.some((v) => Math.abs(v - start.x) < 1)) xs = dedupeSorted([...xs, start.x]);
  if (!xs.some((v) => Math.abs(v - end.x) < 1)) xs = dedupeSorted([...xs, end.x]);
  if (!ys.some((v) => Math.abs(v - start.y) < 1)) ys = dedupeSorted([...ys, start.y]);
  if (!ys.some((v) => Math.abs(v - end.y) < 1)) ys = dedupeSorted([...ys, end.y]);

  const W = xs.length;
  const H = ys.length;
  const sx = findNearestIndex(xs, start.x);
  const sy = findNearestIndex(ys, start.y);
  const tx = findNearestIndex(xs, end.x);
  const ty = findNearestIndex(ys, end.y);

  // Encode state = (y * W + x) * 5 + dir (0=none, 1=R, 2=L, 3=D, 4=U)
  const dirs = [
    { id: 1, dx: 1, dy: 0 },
    { id: 2, dx: -1, dy: 0 },
    { id: 3, dx: 0, dy: 1 },
    { id: 4, dx: 0, dy: -1 },
  ];
  const stateCount = W * H * 5;
  const gScore = new Float64Array(stateCount);
  gScore.fill(Infinity);
  const parent = new Int32Array(stateCount);
  parent.fill(-1);
  const closed = new Uint8Array(stateCount);

  const startState = (sy * W + sx) * 5;
  gScore[startState] = 0;

  const heapStates: number[] = [startState];
  const heapF: number[] = [Math.abs(xs[tx] - xs[sx]) + Math.abs(ys[ty] - ys[sy])];
  const pushHeap = (state: number, f: number) => {
    let i = heapStates.length;
    heapStates.push(state);
    heapF.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= heapF[i]) break;
      [heapStates[p], heapStates[i]] = [heapStates[i], heapStates[p]];
      [heapF[p], heapF[i]] = [heapF[i], heapF[p]];
      i = p;
    }
  };
  const popHeap = (): number => {
    const top = heapStates[0];
    const lastState = heapStates.pop()!;
    const lastF = heapF.pop()!;
    if (heapStates.length > 0) {
      heapStates[0] = lastState;
      heapF[0] = lastF;
      let i = 0;
      const n = heapStates.length;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && heapF[l] < heapF[s]) s = l;
        if (r < n && heapF[r] < heapF[s]) s = r;
        if (s === i) break;
        [heapStates[i], heapStates[s]] = [heapStates[s], heapStates[i]];
        [heapF[i], heapF[s]] = [heapF[s], heapF[i]];
        i = s;
      }
    }
    return top;
  };

  let goalState = -1;
  let guard = 0;
  while (heapStates.length > 0 && guard < 4500) {
    guard++;
    const cur = popHeap();

    if (closed[cur]) continue;
    closed[cur] = 1;

    const dir = cur % 5;
    const cell = (cur - dir) / 5;
    const cx = cell % W;
    const cy = (cell - cx) / W;

    if (cx === tx && cy === ty) {
      goalState = cur;
      break;
    }

    const pA = { x: xs[cx], y: ys[cy] };
    for (const d of dirs) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
      const nextState = (ny * W + nx) * 5 + d.id;
      if (closed[nextState]) continue;

      const pB = { x: xs[nx], y: ys[ny] };
      let blocked = false;
      for (const r of padded) {
        if (orthoSegmentHitsRect(pA, pB, r)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      const stepDist = Math.abs(pB.x - pA.x) + Math.abs(pB.y - pA.y);
      const turnCost = dir !== 0 && dir !== d.id ? BEND_PENALTY : 0;
      const candG = gScore[cur] + stepDist + turnCost;
      if (candG < gScore[nextState]) {
        gScore[nextState] = candG;
        parent[nextState] = cur;
        const h = Math.abs(xs[tx] - pB.x) + Math.abs(ys[ty] - pB.y);
        pushHeap(nextState, candG + h);
      }
    }
  }

  if (goalState === -1) return null;
  const pathPts: Point[] = [];
  let s = goalState;
  while (s !== -1) {
    const dir = s % 5;
    const cell = (s - dir) / 5;
    const cx = cell % W;
    const cy = (cell - cx) / W;
    pathPts.push({ x: xs[cx], y: ys[cy] });
    s = parent[s];
  }
  pathPts.reverse();
  return pathPts;
}

function estimateLabelSize(label: string): { w: number; h: number } {
  const estChars = Math.max(4, label.length);
  return { w: estChars * 6.5 + 16, h: 22 };
}

function rectOverlapMetrics(a: LabelRect, b: LabelRect): { area: number; minPen: number } {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (ox <= 0 || oy <= 0) return { area: 0, minPen: 0 };
  return { area: ox * oy, minPen: Math.min(ox, oy) };
}

/**
 * Selects the clearest position for an edge label pill, avoiding all solid nodes
 * and any previously placed label pills using continuous penetration scoring.
 */
export function pickLabelPoint(
  pts: Point[],
  label: string | undefined,
  allObstacles: WorldRect[],
  claimedLabels: LabelRect[],
): Point {
  if (pts.length < 2) return pts[0] ?? { x: 0, y: 0 };
  const sz = label ? estimateLabelSize(label) : { w: 32, h: 20 };

  interface Seg {
    a: Point;
    b: Point;
    len: number;
    horiz: boolean;
  }
  const segs: Seg[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 6) continue;
    segs.push({ a, b, len, horiz: Math.abs(b.y - a.y) < 2 });
  }
  segs.sort((u, v) => {
    const uFits = u.len >= sz.w + 8 ? 1 : 0;
    const vFits = v.len >= sz.w + 8 ? 1 : 0;
    if (uFits !== vFits) return vFits - uFits;
    if (u.horiz !== v.horiz && Math.abs(u.len - v.len) < 50) return u.horiz ? -1 : 1;
    return v.len - u.len;
  });

  let pMinX = Infinity;
  let pMaxX = -Infinity;
  let pMinY = Infinity;
  let pMaxY = -Infinity;
  for (const pt of pts) {
    if (pt.x < pMinX) pMinX = pt.x;
    if (pt.x > pMaxX) pMaxX = pt.x;
    if (pt.y < pMinY) pMinY = pt.y;
    if (pt.y > pMaxY) pMaxY = pt.y;
  }
  const padX = sz.w + 96;
  const padY = sz.h + 96;
  const bMinX = pMinX - padX;
  const bMaxX = pMaxX + padX;
  const bMinY = pMinY - padY;
  const bMaxY = pMaxY + padY;

  const localObs: WorldRect[] = [];
  for (const o of allObstacles) {
    if (o.x + o.w >= bMinX && o.x <= bMaxX && o.y + o.h >= bMinY && o.y <= bMaxY) {
      localObs.push(o);
    }
  }
  const obsHalo = localObs.map((o) => expandRect(o, 5));
  const claimedHalo: LabelRect[] = [];
  for (const l of claimedLabels) {
    if (l.x + l.w >= bMinX && l.x <= bMaxX && l.y + l.h >= bMinY && l.y <= bMaxY) {
      claimedHalo.push(expandRect(l, 3));
    }
  }

  const fbA = segs[0]?.a ?? pts[0];
  const fbB = segs[0]?.b ?? pts[1];
  let bestPt: Point = { x: (fbA.x + fbB.x) / 2, y: (fbA.y + fbB.y) / 2 };
  let bestScore = Infinity;

  const scorePoint = (p: Point, segBonus: number, cutoff: number): number => {
    const box: LabelRect = { x: p.x - sz.w / 2, y: p.y - sz.h / 2, w: sz.w, h: sz.h };
    let score = segBonus;
    for (const o of localObs) {
      const m = rectOverlapMetrics(box, o);
      if (m.area > 0) {
        score += 10_000 + m.area * 10 + m.minPen * 250;
        if (score >= cutoff) return score;
      }
    }
    for (const r of obsHalo) {
      const m = rectOverlapMetrics(box, r);
      if (m.area > 0) {
        score += m.area * 3 + m.minPen * 20;
        if (score >= cutoff) return score;
      }
    }
    for (const l of claimedHalo) {
      const m = rectOverlapMetrics(box, l);
      if (m.area > 0) {
        score += 3_000 + m.area * 8 + m.minPen * 100;
        if (score >= cutoff) return score;
      }
    }
    return score;
  };

  const evaluateCandidate = (bx: number, by: number, nx: number, ny: number, basePenalty: number) => {
    if (basePenalty >= bestScore) return false;
    const offsetSet = new Set<number>([0, -18, 18, -32, 32]);
    // If centered box hits an obstacle, dynamically compute escape offsets clear of that obstacle.
    const centerBox: LabelRect = { x: bx - sz.w / 2, y: by - sz.h / 2, w: sz.w, h: sz.h };
    for (const o of localObs) {
      if (!rectsOverlap(centerBox, o)) continue;
      const isHorizNormal = Math.abs(nx) > Math.abs(ny);
      if (isHorizNormal) {
        const halfLabel = sz.w / 2;
        const signX = nx >= 0 ? 1 : -1;
        offsetSet.add((o.x - halfLabel - 6 - bx) * signX);
        offsetSet.add((o.x + o.w + halfLabel + 6 - bx) * signX);
      } else {
        const halfLabel = sz.h / 2;
        const signY = ny >= 0 ? 1 : -1;
        offsetSet.add((o.y - halfLabel - 6 - by) * signY);
        offsetSet.add((o.y + o.h + halfLabel + 6 - by) * signY);
      }
    }
    for (const off of offsetSet) {
      const candBase = basePenalty + Math.abs(off) * 2.5;
      if (candBase >= bestScore) continue;
      const pt = { x: bx + nx * off, y: by + ny * off };
      const s = scorePoint(pt, candBase, bestScore);
      if (s < bestScore) {
        bestScore = s;
        bestPt = pt;
        if (s === 0) return true;
      }
    }
    return false;
  };

  // First check midpoints of short jogs (< 8px), which sit dead-center in tight horizontal/vertical gaps.
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > 0 && len < 8) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const prev = pts[i - 1] ?? a;
      const next = pts[i + 2] ?? b;
      const spanHoriz = Math.abs(next.x - prev.x) >= Math.abs(next.y - prev.y);
      const nx = spanHoriz ? 0 : 1;
      const ny = spanHoriz ? -1 : 0;
      if (evaluateCandidate(mx, my, nx, ny, 0)) break;
    }
  }

  if (bestScore > 0) {
    for (let si = 0; si < segs.length; si++) {
      if (si * 15 >= bestScore) break;
      const seg = segs[si];
      const nx = seg.len > 0 ? -(seg.b.y - seg.a.y) / seg.len : 0;
      const ny = seg.len > 0 ? (seg.b.x - seg.a.x) / seg.len : -1;
      const ts = [0.5, 0.35, 0.65, 0.25, 0.75];
      let done = false;
      for (const t of ts) {
        const bx = seg.a.x + (seg.b.x - seg.a.x) * t;
        const by = seg.a.y + (seg.b.y - seg.a.y) * t;
        const penalty = si * 15 + Math.abs(t - 0.5) * 40;
        if (evaluateCandidate(bx, by, nx, ny, penalty)) {
          done = true;
          break;
        }
      }
      if (done) break;
    }
  }

  // Always reserve the chosen label box so subsequent edges dodge it.
  if (label) {
    claimedLabels.push({
      x: bestPt.x - sz.w / 2,
      y: bestPt.y - sz.h / 2,
      w: sz.w,
      h: sz.h,
    });
  }
  return bestPt;
}

/**
 * Evaluates all 16 (sourcePort, targetPort) pairs and selects the pair that
 * minimizes obstacle intersections and awkward stub reversals.
 */
export function pickBestPorts(
  source: WorldRect,
  target: WorldRect,
  obstacles: WorldRect[],
): { sourcePort: PortId; targetPort: PortId } {
  const ports: PortId[] = ["right", "left", "bottom", "top"];
  const others = obstacles
    .filter((o) => o.id !== source.id && o.id !== target.id)
    .map((o) => expandRect(o, 4));
  const sc = { x: source.x + source.w / 2, y: source.y + source.h / 2 };
  const tc = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
  const vx = tc.x - sc.x;
  const vy = tc.y - sc.y;

  let best: { sourcePort: PortId; targetPort: PortId } = { sourcePort: "right", targetPort: "left" };
  let bestScore = Infinity;

  for (const sp of ports) {
    const sn = portNormal(sp);
    const a = portAnchor(source, sp);
    const alignS = sn.x * vx + sn.y * vy;
    for (const tp of ports) {
      const tn = portNormal(tp);
      const b = portAnchor(target, tp);
      const alignT = -(tn.x * vx + tn.y * vy);
      const dist = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const sStub = { x: a.x + sn.x * STUB_LEN, y: a.y + sn.y * STUB_LEN };
      const tStub = { x: b.x + tn.x * STUB_LEN, y: b.y + tn.y * STUB_LEN };

      let hitPenalty = 0;
      if (segmentHitsRect(a, b, expandRect(source, -2))) hitPenalty += 500;
      if (segmentHitsRect(a, b, expandRect(target, -2))) hitPenalty += 500;
      for (const r of others) {
        if (segmentHitsRect(sStub, tStub, r)) hitPenalty += 800;
      }

      const dirPenalty = (alignS < 0 ? 220 : 0) + (alignT < 0 ? 220 : 0);
      const score = dist + hitPenalty + dirPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = { sourcePort: sp, targetPort: tp };
      }
    }
  }
  return best;
}

/**
 * Main obstacle-avoiding router used by ConnectorEdgeComponent / BoardCanvas.
 * Respects unobstructed straight/curved styles, and automatically routes around
 * solid cards whenever a direct path would cut through an intermediate node.
 */
export function routeObstacleAvoidingEdge(params: {
  sourceId: string;
  targetId: string;
  sourceX: number;
  sourceY: number;
  sourcePort: PortId;
  targetX: number;
  targetY: number;
  targetPort: PortId;
  style: EdgeRouting;
  obstacles: WorldRect[];
  label?: string;
  claimedLabels?: LabelRect[];
}): RoutedEdgeResult {
  const {
    sourceId,
    targetId,
    sourceX,
    sourceY,
    sourcePort,
    targetX,
    targetY,
    targetPort,
    style,
    obstacles,
    label,
  } = params;
  const claimed = params.claimedLabels ?? [];

  const start: Point = { x: sourceX, y: sourceY };
  const end: Point = { x: targetX, y: targetY };

  const minX = Math.min(start.x, end.x) - 180;
  const maxX = Math.max(start.x, end.x) + 180;
  const minY = Math.min(start.y, end.y) - 180;
  const maxY = Math.max(start.y, end.y) + 180;

  const otherObs = obstacles.filter(
    (o) =>
      o.id !== sourceId &&
      o.id !== targetId &&
      o.x + o.w >= minX &&
      o.x <= maxX &&
      o.y + o.h >= minY &&
      o.y <= maxY,
  );
  const paddedOthers = otherObs.map((o) => expandRect(o, CLEAR_SEG_PAD));

  // Unobstructed straight line stays sleek & crisp.
  if (style === "straight") {
    const blocked = paddedOthers.some((r) => segmentHitsRect(start, end, r));
    if (!blocked) {
      const pts = [start, end];
      const lp = pickLabelPoint(pts, label, obstacles, claimed);
      return {
        path: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
        labelX: lp.x,
        labelY: lp.y,
        points: pts,
        detoured: false,
      };
    }
  }

  // Unobstructed Bézier curve stays smooth; if blocked, detour via orthogonal A*.
  if (style === "curved") {
    const sn = portNormal(sourcePort);
    const tn = portNormal(targetPort);
    const pull = Math.max(36, Math.min(110, Math.hypot(end.x - start.x, end.y - start.y) * 0.35));
    const c1 = { x: start.x + sn.x * pull, y: start.y + sn.y * pull };
    const c2 = { x: end.x + tn.x * pull, y: end.y + tn.y * pull };
    let blocked = false;
    for (let i = 1; i < 16 && !blocked; i++) {
      const t = i / 16;
      const mt = 1 - t;
      const p = {
        x: mt ** 3 * start.x + 3 * mt ** 2 * t * c1.x + 3 * mt * t ** 2 * c2.x + t ** 3 * end.x,
        y: mt ** 3 * start.y + 3 * mt ** 2 * t * c1.y + 3 * mt * t ** 2 * c2.y + t ** 3 * end.y,
      };
      for (const r of paddedOthers) {
        if (pointInRect(p, r)) {
          blocked = true;
          break;
        }
      }
    }
    if (!blocked) {
      const mid = {
        x: 0.125 * start.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * end.x,
        y: 0.125 * start.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * end.y,
      };
      const lp = pickLabelPoint([start, mid, end], label, obstacles, claimed);
      return {
        path: `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`,
        labelX: lp.x,
        labelY: lp.y,
        points: [start, mid, end],
        detoured: false,
      };
    }
  }

  // Orthogonal / step (plus detoured straight/curved).
  const sStub = safeStubPoint(start, sourcePort, otherObs);
  const tStub = safeStubPoint(end, targetPort, otherObs);
  const radius = style === "step" ? 0 : 8;

  // Include source & target rects ONLY for the inner path so stubs exit/enter cleanly.
  const srcTargetObs = obstacles.filter((o) => o.id === sourceId || o.id === targetId);
  const allObsForAStar = [...otherObs, ...srcTargetObs.map((o) => ({ ...o, x: o.x + 2, y: o.y + 2, w: Math.max(4, o.w - 4), h: Math.max(4, o.h - 4) }))];
  const allPaddedForDirect = allObsForAStar.map((o) => expandRect(o, CLEAR_SEG_PAD));

  for (const cand of buildDirectCandidates(sStub, sourcePort, tStub, targetPort)) {
    if (!polylineHitsObstacles(cand, allPaddedForDirect)) {
      const full = simplifyOrtho([start, ...cand, end]);
      const lp = pickLabelPoint(full, label, obstacles, claimed);
      return {
        path: buildSvgPath(full, radius),
        labelX: lp.x,
        labelY: lp.y,
        points: full,
        detoured: false,
      };
    }
  }

  // Fallback 1: A* with 4px corridor clearance; Fallback 2: tight 1px clearance.
  let routed = aStarOrtho(sStub, tStub, allObsForAStar, 4);
  if (!routed) {
    routed = aStarOrtho(sStub, tStub, allObsForAStar, 1);
  }
  // Fallback 3: guaranteed perimeter orthogonal channel (never cuts diagonally across cards).
  if (!routed) {
    const outerTop = Math.min(...allObsForAStar.map((o) => o.y), sStub.y, tStub.y) - PERIM_PAD;
    const outerBot = Math.max(...allObsForAStar.map((o) => o.y + o.h), sStub.y, tStub.y) + PERIM_PAD;
    const useTop = Math.abs(sStub.y - outerTop) + Math.abs(tStub.y - outerTop) <= Math.abs(sStub.y - outerBot) + Math.abs(tStub.y - outerBot);
    const channelY = useTop ? outerTop : outerBot;
    routed = [sStub, { x: sStub.x, y: channelY }, { x: tStub.x, y: channelY }, tStub];
  }
  const full = simplifyOrtho([start, ...routed, end]);
  const lp = pickLabelPoint(full, label, obstacles, claimed);
  return {
    path: buildSvgPath(full, radius),
    labelX: lp.x,
    labelY: lp.y,
    points: full,
    detoured: true,
  };
}
