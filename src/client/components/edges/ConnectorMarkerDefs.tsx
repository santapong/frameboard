import { memo } from "react";
import { EDGE_COLORS } from "../../../shared/arrowStyles.js";
import type { ArrowHead, ConnectorEdge } from "../../../shared/schema.js";

const HEADS: Array<Exclude<ArrowHead, "none">> = [
  "arrow",
  "open",
  "diamond",
  "filled-diamond",
  "dot",
  "er-one",
  "er-one-only",
  "er-zero-one",
  "er-many",
  "er-zero-many",
];

function renderMarker(head: Exclude<ArrowHead, "none">, color: string, end: "start" | "end") {
  const slug = color.replace("#", "").toLowerCase();
  const id = `fb-mk-${head}-${slug}-${end}`;
  const isStart = end === "start";
  // orient="auto-start-reverse" automatically flips markers on marker-start!
  if (head === "arrow") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 10 10"
        refX={isStart ? "9" : "9"}
        refY="5"
        markerWidth="6.5"
        markerHeight="6.5"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
      </marker>
    );
  }
  if (head === "open") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto-start-reverse"
      >
        <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </marker>
    );
  }
  if (head === "diamond") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 12 12"
        refX="11"
        refY="6"
        markerWidth="7.5"
        markerHeight="7.5"
        orient="auto-start-reverse"
      >
        <path d="M 0 6 L 6 1 L 12 6 L 6 11 z" fill="#FFFFFF" stroke={color} strokeWidth="1.6" />
      </marker>
    );
  }
  if (head === "filled-diamond") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 12 12"
        refX="11"
        refY="6"
        markerWidth="7.5"
        markerHeight="7.5"
        orient="auto-start-reverse"
      >
        <path d="M 0 6 L 6 1 L 12 6 L 6 11 z" fill={color} />
      </marker>
    );
  }
  if (head === "er-one") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 16 12"
        refX="15"
        refY="6"
        markerWidth="16"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 6 L 15 6 M 10 1 L 10 11" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
      </marker>
    );
  }
  if (head === "er-one-only") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 16 12"
        refX="15"
        refY="6"
        markerWidth="16"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 6 L 15 6 M 8 1 L 8 11 M 12 1 L 12 11" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
      </marker>
    );
  }
  if (head === "er-zero-one") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 16 12"
        refX="15"
        refY="6"
        markerWidth="16"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 6 L 15 6 M 11 1 L 11 11" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="4.8" cy="6" r="2.7" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
      </marker>
    );
  }
  if (head === "er-many") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 16 12"
        refX="15"
        refY="6"
        markerWidth="16"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path
          d="M 0 6 L 6 6 M 6 1 L 6 11 M 6 6 L 15 1 M 6 6 L 15 6 M 6 6 L 15 11"
          fill="none"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </marker>
    );
  }
  if (head === "er-zero-many") {
    return (
      <marker
        key={id}
        id={id}
        viewBox="0 0 16 12"
        refX="15"
        refY="6"
        markerWidth="16"
        markerHeight="12"
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path
          d="M 0 6 L 1 6 M 7 6 L 15 1 M 7 6 L 15 6 M 7 6 L 15 11"
          fill="none"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="3.8" cy="6" r="2.6" fill="#FFFFFF" stroke={color} strokeWidth="1.5" />
      </marker>
    );
  }
  return (
    <marker
      key={id}
      id={id}
      viewBox="0 0 8 8"
      refX="4"
      refY="4"
      markerWidth="5.5"
      markerHeight="5.5"
      orient="auto"
    >
      <circle cx="4" cy="4" r="3" fill={color} />
    </marker>
  );
}

/**
 * Generates SVG marker definitions for every semantic edge color plus any custom
 * hex color present in `edges`, ensuring crisp start/end arrowheads offline.
 */
export const ConnectorMarkerDefs = memo(function ConnectorMarkerDefs({ edges }: { edges: readonly ConnectorEdge[] }) {
  const colorSet = new Set<string>(["#2563EB", "#475569", "#64748B", ...EDGE_COLORS.map((c) => c.hex.toUpperCase())]);
  for (const e of edges) {
    if (e.color) colorSet.add(e.color.toUpperCase());
  }
  const colors = [...colorSet];

  return (
    <svg style={{ position: "absolute", width: 0, height: 0 }} aria-hidden="true">
      <defs>
        {colors.flatMap((color) =>
          HEADS.flatMap((head) => [
            renderMarker(head, color, "start"),
            renderMarker(head, color, "end"),
          ]),
        )}
      </defs>
    </svg>
  );
});
