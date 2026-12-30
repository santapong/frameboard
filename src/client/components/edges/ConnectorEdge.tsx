import { memo } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from "@xyflow/react";
import { Plus } from "lucide-react";
import { getStrokeDashArray, resolveEdgeStrokeStyle } from "../../../shared/arrowStyles.js";
import type { ArrowHead, ConnectorEdge as ConnectorEdgeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface ConnectorEdgeRFData extends Record<string, unknown> {
  model: ConnectorEdgeModel;
  routedPath?: string;
  routedLabelX?: number;
  routedLabelY?: number;
  diffStatus?: "added" | "modified" | "deleted";
  onUpdateLabel: (id: string, label: string) => void;
  onEdgeLabelContextMenu?: (e: React.MouseEvent, edgeId: string) => void;
  onInsertNodeMidEdge?: (edgeId: string) => void;
  onCompositionChange: (composing: boolean) => void;
}

function markerUrl(head: ArrowHead | undefined, color: string, end: "start" | "end"): string | undefined {
  if (!head || head === "none") return undefined;
  const slug = color.replace("#", "").toLowerCase();
  return `url(#fb-mk-${head}-${slug}-${end})`;
}

export const ConnectorEdgeComponent = memo(function ConnectorEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps) {
  const {
    model,
    routedPath,
    routedLabelX,
    routedLabelY,
    diffStatus,
    onUpdateLabel,
    onEdgeLabelContextMenu,
    onInsertNodeMidEdge,
    onCompositionChange,
  } = data as unknown as ConnectorEdgeRFData;

  const hasRouted =
    routedPath !== undefined && routedLabelX !== undefined && routedLabelY !== undefined;
  const fallback = hasRouted
    ? null
    : model.style === "straight"
      ? getStraightPath({ sourceX, sourceY, targetX, targetY })
      : model.style === "curved"
        ? getBezierPath({
            sourceX,
            sourceY,
            sourcePosition,
            targetX,
            targetY,
            targetPosition,
          })
        : getSmoothStepPath({
            sourceX,
            sourceY,
            sourcePosition,
            targetX,
            targetY,
            targetPosition,
            borderRadius: model.style === "step" ? 0 : 8,
          });

  const edgePath = hasRouted ? routedPath : fallback![0];
  const labelX = hasRouted ? routedLabelX : fallback![1];
  const labelY = hasRouted ? routedLabelY : fallback![2];

  const baseColor = model.color || "#475569";
  const diffColor =
    diffStatus === "added"
      ? "#10B981"
      : diffStatus === "modified"
        ? "#F59E0B"
        : diffStatus === "deleted"
          ? "#EF4444"
          : null;
  const stroke = diffColor ?? (selected ? "#2563EB" : baseColor);
  const strokeStyle = resolveEdgeStrokeStyle(model);
  const dashArray =
    diffStatus === "added" || diffStatus === "deleted"
      ? "6 4"
      : getStrokeDashArray(strokeStyle);
  const width = (model.strokeWidth ?? 1.8) + (selected || diffStatus ? 0.6 : 0);

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerStart={markerUrl(model.arrowStart, diffColor ? baseColor : selected ? "#2563EB" : baseColor, "start")}
        markerEnd={markerUrl(model.arrowEnd, diffColor ? baseColor : selected ? "#2563EB" : baseColor, "end")}
        className={model.animated ? "fb-edge-animated" : undefined}
        style={{
          stroke,
          strokeWidth: width,
          strokeDasharray: dashArray,
          opacity: diffStatus === "deleted" ? 0.55 : 1,
        }}
      />
      {(model.label || selected) && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan nowheel fb-edge-label-wrap"
            onContextMenu={(e) => {
              if (!onEdgeLabelContextMenu) return;
              const t = e.target as HTMLElement | null;
              if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
              e.preventDefault();
              e.stopPropagation();
              onEdgeLabelContextMenu(e, model.id);
            }}
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              zIndex: 25,
            }}
          >
            <div
              style={{
                background: "#FFFFFF",
                border: `1px solid ${selected ? "#2563EB" : model.color || "#CBD5E1"}`,
                borderRadius: 6,
                padding: "1px 7px",
                fontSize: 11,
                fontWeight: 500,
                color: selected ? "#1D4ED8" : "#334155",
                boxShadow: "0 1px 2px rgba(15, 23, 42, 0.06)",
                minWidth: 28,
                whiteSpace: "nowrap",
              }}
            >
              <EditableText
                value={model.label ?? ""}
                placeholder="label"
                onCommit={(label) => onUpdateLabel(model.id, label)}
                onCompositionChange={onCompositionChange}
                style={{ fontSize: 11, padding: 0, textAlign: "center" }}
              />
            </div>
            {selected && onInsertNodeMidEdge && (
              <button
                type="button"
                className="edge-mid-plus-btn"
                title="Insert a block in the middle of this arrow"
                aria-label="Insert node on connector"
                data-testid={`edge-mid-plus-${model.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onInsertNodeMidEdge(model.id);
                }}
              >
                <Plus size={11} strokeWidth={2.6} />
              </button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
