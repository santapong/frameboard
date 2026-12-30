import { useMemo } from "react";
import type { DiffStatus } from "../../../shared/proposalDiff.js";
import type { BoardNode, ConnectorEdge, PortId } from "../../../shared/schema.js";

interface VisualSubCanvasProps {
  nodes: BoardNode[];
  edges: ConnectorEdge[];
  height?: number;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string) => void;
  interactive?: boolean;
  emptyHint?: string;
  testId?: string;
  nodeStatusById?: ReadonlyMap<string, DiffStatus>;
  edgeStatusById?: ReadonlyMap<string, DiffStatus>;
}

interface NodeBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  node: BoardNode;
}

function getNodeSize(node: BoardNode): { w: number; h: number } {
  if (node.size?.width && node.size?.height) {
    return { w: node.size.width, h: node.size.height };
  }
  if (node.kind === "uml.decision") return { w: 184, h: 112 };
  if (node.kind.startsWith("uml.")) return { w: 210, h: 98 };
  if (node.kind === "table") return { w: 460, h: 190 };
  if (node.kind === "callout") return { w: 320, h: 130 };
  if (node.kind === "adr.card") return { w: 380, h: 320 };
  if (node.kind === "evidence.card") return { w: 360, h: 300 };
  if (node.kind === "er.entity") return { w: 300, h: 240 };
  if (node.kind === "diagram.sequence") return { w: 460, h: 320 };
  if (node.kind === "diagram.state") return { w: 440, h: 300 };
  if (node.kind === "animation.shot") return { w: 360, h: 340 };
  return { w: 210, h: 100 };
}

function portCoords(box: NodeBox, port: PortId): { x: number; y: number } {
  switch (port) {
    case "top":
      return { x: box.x + box.w / 2, y: box.y };
    case "bottom":
      return { x: box.x + box.w / 2, y: box.y + box.h };
    case "left":
      return { x: box.x, y: box.y + box.h / 2 };
    case "right":
      return { x: box.x + box.w, y: box.y + box.h / 2 };
  }
}

function nodeTitle(node: BoardNode): string {
  if (node.kind === "adr.card") return `${node.data.adrNumber}: ${node.data.title}`;
  if (node.kind === "animation.shot") return `${node.data.shotCode}: ${node.data.title}`;
  if (node.kind === "er.entity") {
    return node.data.schemaName ? `${node.data.schemaName}.${node.data.title}` : node.data.title;
  }
  const d = node.data as {
    title?: string;
    label?: string;
    text?: string;
    emoji?: string;
    alt?: string;
  };
  return d.title || d.label || d.text?.slice(0, 32) || (d.emoji ? `${d.emoji}` : "") || d.alt || node.id;
}

function nodeSubtitle(node: BoardNode): string {
  if (node.kind === "adr.card") return `ADR · ${node.data.status.toUpperCase()}`;
  if (node.kind === "evidence.card") {
    const k = node.data.claimKind === "observed_fact" ? "FACT" : node.data.claimKind === "synthetic_example" ? "SYNTH" : node.data.claimKind.toUpperCase();
    return `${k} · ${node.data.gate.toUpperCase()}`;
  }
  if (node.kind === "er.entity") return `ER · ${node.data.columns.length} COLS`;
  if (node.kind === "diagram.sequence") return `SEQ · ${node.data.messages.length} STEPS`;
  if (node.kind === "diagram.state") return `STATE · ${node.data.states.length}`;
  if (node.kind === "animation.shot") return `SHOT · ${node.data.durationSec.toFixed(1)}s`;
  const d = node.data as { subtitle?: string; serviceLabel?: string; provider?: string; tone?: string };
  if (d.serviceLabel) {
    return d.provider ? `${d.provider.toUpperCase()} · ${d.serviceLabel}` : d.serviceLabel;
  }
  if (d.subtitle) return d.subtitle;
  if (node.kind === "html.widget") return "HTML · PLAY";
  if (node.kind === "callout") return (d.tone || "note").toUpperCase();
  if (node.kind === "table") return "TABLE";
  return node.kind.replace("uml.", "").replace("doc.", "").toUpperCase();
}

function nodeAccent(node: BoardNode): string {
  if (node.kind === "adr.card") {
    return node.data.status === "accepted" ? "#059669" : node.data.status === "proposed" ? "#D97706" : node.data.status === "superseded" ? "#E11D48" : "#475569";
  }
  if (node.kind === "evidence.card") {
    return node.data.claimKind === "observed_fact" ? "#059669" : node.data.claimKind === "synthetic_example" ? "#7C3AED" : node.data.claimKind === "hypothesis" ? "#D97706" : "#475569";
  }
  if (node.kind === "er.entity") return node.data.accentColor || "#0F766E";
  if (node.kind === "diagram.sequence") return node.data.accentColor || "#2563EB";
  if (node.kind === "diagram.state") return node.data.accentColor || "#7C3AED";
  if (node.kind === "animation.shot") return node.data.status === "approved" ? "#059669" : "#2563EB";
  const d = node.data as { accentColor?: string; borderColor?: string; tone?: string };
  if (d.accentColor) return d.accentColor;
  if (node.kind === "callout") {
    if (d.tone === "warning") return "#D97706";
    if (d.tone === "danger") return "#DC2626";
    if (d.tone === "tip") return "#059669";
    return "#2563EB";
  }
  if (node.kind === "table") return "#475569";
  if (node.kind === "uml.database") return "#059669";
  if (node.kind === "uml.decision") return "#D97706";
  if (node.kind === "uml.actor") return "#475569";
  return "#2563EB";
}

function smoothPath(
  sx: number,
  sy: number,
  sp: PortId,
  tx: number,
  ty: number,
  tp: PortId,
): string {
  const dx = Math.abs(tx - sx);
  const dy = Math.abs(ty - sy);
  const pull = Math.max(26, Math.min(84, Math.hypot(dx, dy) * 0.35));
  const c1x = sx + (sp === "right" ? pull : sp === "left" ? -pull : 0);
  const c1y = sy + (sp === "bottom" ? pull : sp === "top" ? -pull : 0);
  const c2x = tx + (tp === "right" ? pull : tp === "left" ? -pull : 0);
  const c2y = ty + (tp === "bottom" ? pull : tp === "top" ? -pull : 0);
  return `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tx} ${ty}`;
}

/**
 * Reusable zero-dependency mini-canvas diagram renderer.
 * Powers BOTH the In-Place Visual Sub-Canvas Lens (NodePeekPopover)
 * and live interactive Blueprint Previews inside /docs.
 */
export function VisualSubCanvas({
  nodes,
  edges,
  height = 264,
  selectedNodeId,
  onSelectNode,
  interactive = false,
  emptyHint = "No internal components inside this frame yet.",
  testId = "visual-sub-canvas",
  nodeStatusById,
  edgeStatusById,
}: VisualSubCanvasProps) {
  const layout = useMemo(() => {
    const visible = nodes.filter((n) => n.kind !== "frame" && n.kind !== "section");
    if (visible.length === 0) return null;

    const boxes: NodeBox[] = visible.map((node) => {
      const { w, h } = getNodeSize(node);
      return {
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        w,
        h,
        node,
      };
    });

    const boxById = new Map(boxes.map((b) => [b.id, b]));
    const minX = Math.min(...boxes.map((b) => b.x));
    const minY = Math.min(...boxes.map((b) => b.y));
    const maxX = Math.max(...boxes.map((b) => b.x + b.w));
    const maxY = Math.max(...boxes.map((b) => b.y + b.h));

    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(80, maxY - minY);
    const viewW = 640;
    const padX = 28;
    const padY = 24;
    const scale = Math.min(
      (viewW - padX * 2) / contentW,
      (height - padY * 2) / contentH,
      1,
    );
    const drawW = contentW * scale;
    const drawH = contentH * scale;
    const offsetX = (viewW - drawW) / 2 - minX * scale;
    const offsetY = (height - drawH) / 2 - minY * scale;

    const scaledBoxes = boxes.map((b) => ({
      ...b,
      sx: b.x * scale + offsetX,
      sy: b.y * scale + offsetY,
      sw: Math.max(58, b.w * scale),
      sh: Math.max(36, b.h * scale),
    }));
    const scaledById = new Map(scaledBoxes.map((b) => [b.id, b]));

    const internalEdges = edges
      .filter((e) => boxById.has(e.source) && boxById.has(e.target))
      .map((e) => {
        const sBox = scaledById.get(e.source)!;
        const tBox = scaledById.get(e.target)!;
        const s = portCoords(
          { ...sBox, x: sBox.sx, y: sBox.sy, w: sBox.sw, h: sBox.sh },
          e.sourcePort,
        );
        const t = portCoords(
          { ...tBox, x: tBox.sx, y: tBox.sy, w: tBox.sw, h: tBox.sh },
          e.targetPort,
        );
        return {
          edge: e,
          d: smoothPath(s.x, s.y, e.sourcePort, t.x, t.y, e.targetPort),
          mx: (s.x + t.x) / 2,
          my: (s.y + t.y) / 2,
        };
      });

    return { viewW, viewH: height, boxes: scaledBoxes, edges: internalEdges };
  }, [edges, height, nodes]);

  if (!layout) {
    return (
      <div className="visual-subcanvas-empty" style={{ height }} data-testid={testId}>
        <span>{emptyHint}</span>
      </div>
    );
  }

  return (
    <div
      className="visual-subcanvas-wrap"
      style={{ height }}
      data-testid={testId}
    >
      <svg
        viewBox={`0 0 ${layout.viewW} ${layout.viewH}`}
        preserveAspectRatio="xMidYMid meet"
        className="visual-subcanvas-svg"
        role="img"
        aria-label="Diagram preview"
      >
        <defs>
          <marker
            id={`vsc-arrow-${testId}`}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#64748B" />
          </marker>
          <marker
            id={`vsc-arrow-added-${testId}`}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#10B981" />
          </marker>
          <marker
            id={`vsc-arrow-modified-${testId}`}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#D97706" />
          </marker>
          <marker
            id={`vsc-arrow-deleted-${testId}`}
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="5.5"
            markerHeight="5.5"
            orient="auto-start-reverse"
          >
            <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#EF4444" />
          </marker>
        </defs>

        {layout.edges.map(({ edge, d, mx, my }) => {
          const eStatus = edgeStatusById?.get(edge.id);
          const stroke =
            eStatus === "added"
              ? "#10B981"
              : eStatus === "modified"
                ? "#D97706"
                : eStatus === "deleted"
                  ? "#EF4444"
                  : edge.color || "#64748B";
          const markerId =
            eStatus === "added"
              ? `vsc-arrow-added-${testId}`
              : eStatus === "modified"
                ? `vsc-arrow-modified-${testId}`
                : eStatus === "deleted"
                  ? `vsc-arrow-deleted-${testId}`
                  : `vsc-arrow-${testId}`;
          const labelText = edge.label
            ? edge.label.length > 20
              ? `${edge.label.slice(0, 19)}…`
              : edge.label
            : "";
          return (
            <g key={edge.id} opacity={eStatus === "deleted" ? 0.7 : 1}>
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={eStatus === "added" || eStatus === "modified" ? "1.9" : "1.5"}
                strokeDasharray={
                  eStatus === "deleted" || edge.dashed || edge.strokeStyle === "dashed"
                    ? "4 3"
                    : undefined
                }
                markerEnd={`url(#${markerId})`}
                opacity={0.88}
              />
              {labelText && (
                <g transform={`translate(${mx}, ${my})`}>
                  <rect
                    x={-Math.max(24, labelText.length * 2.55 + 8)}
                    y={-8}
                    width={Math.max(48, labelText.length * 5.1 + 16)}
                    height={15}
                    rx={7.5}
                    fill={
                      eStatus === "added"
                        ? "#ECFDF5"
                        : eStatus === "modified"
                          ? "#FFFBEB"
                          : eStatus === "deleted"
                            ? "#FEF2F2"
                            : "#FFFFFF"
                    }
                    stroke={
                      eStatus === "added"
                        ? "#6EE7B7"
                        : eStatus === "modified"
                          ? "#FCD34D"
                          : eStatus === "deleted"
                            ? "#FCA5A5"
                            : "#CBD5E1"
                    }
                    strokeWidth="0.9"
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="7.4"
                    fontWeight="600"
                    fill="#334155"
                  >
                    {labelText}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {layout.boxes.map((b) => {
          const accent = nodeAccent(b.node);
          const nStatus = nodeStatusById?.get(b.id);
          const isSelected = selectedNodeId === b.id;
          const isDecision = b.node.kind === "uml.decision";
          const isCallout = b.node.kind === "callout";
          const isTable = b.node.kind === "table";
          const hasDrill = Boolean((b.node.data as { targetFrameId?: string }).targetFrameId);
          const diffFill =
            nStatus === "added"
              ? "#ECFDF5"
              : nStatus === "modified"
                ? "#FFFBEB"
                : nStatus === "deleted"
                  ? "#FEF2F2"
                  : undefined;
          const diffStroke =
            nStatus === "added"
              ? "#10B981"
              : nStatus === "modified"
                ? "#F59E0B"
                : nStatus === "deleted"
                  ? "#EF4444"
                  : undefined;
          const diffGlyph =
            nStatus === "added" ? "+" : nStatus === "modified" ? "~" : nStatus === "deleted" ? "−" : "";
          const title = nodeTitle(b.node);
          const sub = nodeSubtitle(b.node);
          const truncatedTitle =
            title.length > Math.max(12, Math.floor(b.sw / 4.9))
              ? `${title.slice(0, Math.max(11, Math.floor(b.sw / 4.9) - 1))}…`
              : title;
          const truncatedSub =
            sub.length > Math.max(12, Math.floor(b.sw / 4.5))
              ? `${sub.slice(0, Math.max(11, Math.floor(b.sw / 4.5) - 1))}…`
              : sub;

          return (
            <g
              key={b.id}
              className={interactive ? "visual-subcanvas-node is-interactive" : "visual-subcanvas-node"}
              opacity={nStatus === "deleted" ? 0.78 : 1}
              onClick={
                interactive && onSelectNode
                  ? (e) => {
                      e.stopPropagation();
                      onSelectNode(b.id);
                    }
                  : undefined
              }
              data-testid={`subcanvas-node-${b.id}`}
            >
              {isDecision ? (
                <>
                  <polygon
                    points={`${b.sx + b.sw / 2},${b.sy} ${b.sx + b.sw},${b.sy + b.sh / 2} ${b.sx + b.sw / 2},${b.sy + b.sh} ${b.sx},${b.sy + b.sh / 2}`}
                    fill={isSelected ? "#EFF6FF" : diffFill ?? "#FFFFFF"}
                    stroke={isSelected ? "#2563EB" : diffStroke ?? accent}
                    strokeWidth={isSelected || diffStroke ? 2.1 : 1.5}
                    strokeDasharray={nStatus === "deleted" ? "4 2" : undefined}
                  />
                  <text
                    x={b.sx + b.sw / 2}
                    y={b.sy + b.sh / 2 - 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="8.3"
                    fontWeight="700"
                    fill="#0F172A"
                  >
                    {truncatedTitle}
                  </text>
                  <text
                    x={b.sx + b.sw / 2}
                    y={b.sy + b.sh / 2 + 8}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize="6.7"
                    fill="#64748B"
                  >
                    {truncatedSub}
                  </text>
                </>
              ) : (
                <>
                  <rect
                    x={b.sx}
                    y={b.sy}
                    width={b.sw}
                    height={b.sh}
                    rx={6}
                    fill={
                      isSelected
                        ? "#EFF6FF"
                        : diffFill ?? (isCallout ? `${accent}10` : isTable ? "#F8FAFC" : "#FFFFFF")
                    }
                    stroke={isSelected ? "#2563EB" : diffStroke ?? (isCallout ? `${accent}88` : "#CBD5E1")}
                    strokeWidth={isSelected || diffStroke ? 2.0 : 1.1}
                    strokeDasharray={nStatus === "deleted" ? "4 2" : undefined}
                  />
                  {!isCallout && (
                    <rect
                      x={b.sx}
                      y={b.sy}
                      width={b.sw}
                      height={3.2}
                      rx={1.6}
                      fill={isSelected ? "#2563EB" : diffStroke ?? accent}
                    />
                  )}
                  <text
                    x={b.sx + 8}
                    y={b.sy + Math.min(16, b.sh * 0.3)}
                    fontSize="6.4"
                    fontWeight="700"
                    fill={accent}
                    letterSpacing="0.03em"
                  >
                    {truncatedSub}
                  </text>
                  <text
                    x={b.sx + 8}
                    y={b.sy + Math.min(30, b.sh * 0.56)}
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#0F172A"
                  >
                    {truncatedTitle}
                  </text>
                  {isCallout && b.sh >= 50 && (
                    <text
                      x={b.sx + 8}
                      y={b.sy + Math.min(44, b.sh * 0.78)}
                      fontSize="6.8"
                      fill="#475569"
                    >
                      {((b.node.data as { body?: string }).body ?? "").replace(/\s+/g, " ").slice(0, Math.max(24, Math.floor(b.sw / 4.2)))}…
                    </text>
                  )}
                  {isTable && b.sh >= 52 && (
                    <g opacity="0.55">
                      <line x1={b.sx + 8} y1={b.sy + 38} x2={b.sx + b.sw - 8} y2={b.sy + 38} stroke="#94A3B8" strokeWidth="0.9" />
                      <line x1={b.sx + 8} y1={b.sy + 50} x2={b.sx + b.sw - 8} y2={b.sy + 50} stroke="#CBD5E1" strokeWidth="0.7" />
                      <line x1={b.sx + 8} y1={b.sy + 62} x2={b.sx + b.sw - 8} y2={b.sy + 62} stroke="#CBD5E1" strokeWidth="0.7" />
                    </g>
                  )}
                  {hasDrill && (
                    <g transform={`translate(${b.sx + b.sw - 18}, ${b.sy + b.sh - 14})`}>
                      <rect x={0} y={0} width={14} height={10} rx={3} fill="#DBEAFE" stroke="#93C5FD" strokeWidth="0.7" />
                      <text x={7} y={5.3} textAnchor="middle" dominantBaseline="central" fontSize="6.5" fontWeight="700" fill="#1D4ED8">
                        ▸
                      </text>
                    </g>
                  )}
                </>
              )}
              {diffGlyph && diffStroke && (
                <g transform={`translate(${b.sx + b.sw - 13}, ${b.sy - 5})`}>
                  <rect x={0} y={0} width={14} height={12} rx={6} fill={diffStroke} stroke="#FFFFFF" strokeWidth="1" />
                  <text x={7} y={6.2} textAnchor="middle" dominantBaseline="central" fontSize="8" fontWeight="800" fill="#FFFFFF">
                    {diffGlyph}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
