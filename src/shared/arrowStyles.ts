import type { ArrowHead, ConnectorEdge, EdgeRouting, EdgeStrokeStyle } from "./schema.js";

export const EDGE_COLORS: Array<{ hex: string; name: string }> = [
  { hex: "#475569", name: "Slate" },
  { hex: "#2563EB", name: "Blue (API)" },
  { hex: "#059669", name: "Emerald (OK)" },
  { hex: "#D97706", name: "Amber (Warn)" },
  { hex: "#DC2626", name: "Rose (Error)" },
  { hex: "#7C3AED", name: "Violet (Async)" },
];

export const EDGE_ROUTING_OPTIONS: Array<{ value: EdgeRouting; label: string }> = [
  { value: "orthogonal", label: "Smooth Step" },
  { value: "step", label: "Sharp 90°" },
  { value: "curved", label: "Curved" },
  { value: "straight", label: "Straight" },
];

export const ARROWHEAD_OPTIONS: Array<{ value: ArrowHead; label: string }> = [
  { value: "none", label: "None" },
  { value: "arrow", label: "Arrow (▸)" },
  { value: "open", label: "Open (›)" },
  { value: "diamond", label: "Diamond (◇)" },
  { value: "filled-diamond", label: "Filled (◆)" },
  { value: "dot", label: "Dot (●)" },
  { value: "er-one", label: "ER One (|)" },
  { value: "er-one-only", label: "ER Only One (||)" },
  { value: "er-zero-one", label: "ER Zero/One (o|)" },
  { value: "er-many", label: "ER Many (|<)" },
  { value: "er-zero-many", label: "ER Zero/Many (o<)" },
];

export interface EdgeStylePreset {
  id: string;
  label: string;
  patch: Pick<
    ConnectorEdge,
    "style" | "arrowStart" | "arrowEnd" | "strokeStyle" | "strokeWidth" | "color" | "animated" | "dashed"
  >;
}

export const EDGE_STYLE_PRESETS: readonly EdgeStylePreset[] = [
  {
    id: "rest-api",
    label: "REST / API",
    patch: {
      style: "orthogonal",
      arrowStart: "none",
      arrowEnd: "arrow",
      strokeStyle: "solid",
      strokeWidth: 2,
      color: "#2563EB",
      animated: false,
      dashed: false,
    },
  },
  {
    id: "async-queue",
    label: "Async Queue",
    patch: {
      style: "curved",
      arrowStart: "dot",
      arrowEnd: "arrow",
      strokeStyle: "dashed",
      strokeWidth: 2,
      color: "#7C3AED",
      animated: true,
      dashed: true,
    },
  },
  {
    id: "db-storage",
    label: "DB / Storage",
    patch: {
      style: "orthogonal",
      arrowStart: "none",
      arrowEnd: "filled-diamond",
      strokeStyle: "solid",
      strokeWidth: 2,
      color: "#059669",
      animated: false,
      dashed: false,
    },
  },
  {
    id: "bidirectional",
    label: "Bidirectional",
    patch: {
      style: "orthogonal",
      arrowStart: "arrow",
      arrowEnd: "arrow",
      strokeStyle: "solid",
      strokeWidth: 2,
      color: "#475569",
      animated: false,
      dashed: false,
    },
  },
  {
    id: "error-retry",
    label: "Error / Retry",
    patch: {
      style: "step",
      arrowStart: "none",
      arrowEnd: "open",
      strokeStyle: "dashed",
      strokeWidth: 2,
      color: "#DC2626",
      animated: false,
      dashed: true,
    },
  },
  {
    id: "weak-dep",
    label: "Dependency",
    patch: {
      style: "straight",
      arrowStart: "none",
      arrowEnd: "open",
      strokeStyle: "dotted",
      strokeWidth: 1.5,
      color: "#64748B",
      animated: false,
      dashed: false,
    },
  },
  {
    id: "er-1-to-n",
    label: "ER 1:N",
    patch: {
      style: "orthogonal",
      arrowStart: "er-one-only",
      arrowEnd: "er-zero-many",
      strokeStyle: "solid",
      strokeWidth: 2,
      color: "#0F766E",
      animated: false,
      dashed: false,
    },
  },
  {
    id: "er-m-to-n",
    label: "ER M:N",
    patch: {
      style: "orthogonal",
      arrowStart: "er-many",
      arrowEnd: "er-many",
      strokeStyle: "solid",
      strokeWidth: 2,
      color: "#0F766E",
      animated: false,
      dashed: false,
    },
  },
] as const;

export function resolveEdgeStrokeStyle(edge: {
  strokeStyle?: EdgeStrokeStyle;
  dashed?: boolean;
}): EdgeStrokeStyle {
  if (edge.strokeStyle) return edge.strokeStyle;
  return edge.dashed ? "dashed" : "solid";
}

export function getStrokeDashArray(style: EdgeStrokeStyle): string | undefined {
  if (style === "dashed") return "7 5";
  if (style === "dotted") return "2 4";
  return undefined;
}

export function formatMarkdownArrow(edge: ConnectorEdge): string {
  const stroke = resolveEdgeStrokeStyle(edge);
  const start = edge.arrowStart && edge.arrowStart !== "none" ? "<" : "";
  const end = edge.arrowEnd === "none" ? "" : ">";
  const body = stroke === "dashed" || stroke === "dotted" ? "-.->" : "-->";
  if (!end && !start) return "---";
  if (start && end) return stroke === "solid" ? "<-->" : "<-.->";
  if (start && !end) return "<--";
  return body;
}
