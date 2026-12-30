import { useViewport } from "@xyflow/react";

export interface GuideLines {
  vertical: number[];
  horizontal: number[];
}

/**
 * Renders subtle Lucidchart/Miro-style dashed alignment snap guides
 * in world coordinates while dragging nodes.
 */
export function AlignmentGuides({ guides }: { guides: GuideLines }) {
  const { x, y, zoom } = useViewport();
  if (guides.vertical.length === 0 && guides.horizontal.length === 0) {
    return null;
  }

  return (
    <svg
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 35,
      }}
    >
      {guides.vertical.map((vx, i) => {
        const sx = vx * zoom + x;
        return (
          <line
            key={`v-${i}`}
            x1={sx}
            y1={0}
            x2={sx}
            y2="100%"
            stroke="#2563EB"
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.75}
          />
        );
      })}
      {guides.horizontal.map((hy, i) => {
        const sy = hy * zoom + y;
        return (
          <line
            key={`h-${i}`}
            x1={0}
            y1={sy}
            x2="100%"
            y2={sy}
            stroke="#2563EB"
            strokeWidth={1}
            strokeDasharray="4 4"
            opacity={0.75}
          />
        );
      })}
    </svg>
  );
}
