import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ArrowUpRight } from "lucide-react";
import type { CardNode as CardNodeModel, CardStatus, PortId } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";
import type { DrillTargetMeta } from "./UmlNode.js";

export interface CardNodeRFData extends Record<string, unknown> {
  model: CardNodeModel;
  effectiveLocked: boolean;
  drillTarget?: DrillTargetMeta;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<CardNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onOpenPeek?: (nodeId: string, anchorRect: DOMRect) => void;
  onDrillDown?: (nodeId: string, targetFrameId: string) => void;
  onCompositionChange: (composing: boolean) => void;
}

const STATUS_STYLE: Record<
  CardStatus,
  { label: string; bg: string; fg: string }
> = {
  todo: { label: "To Do", bg: "#F1F5F9", fg: "#475569" },
  in_progress: { label: "In Progress", bg: "#EFF6FF", fg: "#1D4ED8" },
  review: { label: "Review", bg: "#FFFBEB", fg: "#B45309" },
  done: { label: "Done", bg: "#ECFDF5", fg: "#047857" },
  note: { label: "Spec Note", bg: "#F5F3FF", fg: "#6D28D9" },
};

export function CardNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    drillTarget,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onOpenPeek,
    onDrillDown,
    onCompositionChange,
  } = data as unknown as CardNodeRFData;
  const status = model.data.status || "note";
  const st = STATUS_STYLE[status];
  const insideCount = model.data.insideItems?.length ?? 0;
  const showDrill = Boolean(drillTarget || insideCount > 0);

  return (
    <div
      className={`fb-node-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      data-testid={`card-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={180}
        minHeight={110}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-card-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0 }}>
          <span
            className="fb-tag"
            style={{ background: st.bg, color: st.fg }}
          >
            {st.label}
          </span>
          {model.data.tag && (
            <span className="fb-tag">#{model.data.tag}</span>
          )}
        </span>
        {showDrill && (
          <span className="fb-drill-group nodrag nopan">
            <button
              type="button"
              className={`fb-uml-spec-badge fb-drill-pill ${drillTarget ? "is-linked" : ""}`}
              title={
                drillTarget
                  ? `Peek internals · Frame ${drillTarget.orderLabel} (${drillTarget.title})`
                  : `Peek ${insideCount} inside items`
              }
              onClick={(e) => {
                e.stopPropagation();
                const cardEl = (e.currentTarget.closest(".fb-node-card") as HTMLElement | null) ?? e.currentTarget;
                onOpenPeek?.(model.id, cardEl.getBoundingClientRect());
              }}
              data-testid={`drill-pill-${model.id}`}
            >
              {drillTarget ? `▸ Inside (${drillTarget.childCount})` : `▸ Inside (${insideCount})`}
            </button>
            {drillTarget && onDrillDown && (
              <button
                type="button"
                className="fb-drill-jump-btn"
                title={`Zoom into Frame ${drillTarget.orderLabel} · ${drillTarget.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onDrillDown(model.id, drillTarget.frameId);
                }}
                data-testid={`drill-jump-${model.id}`}
              >
                <ArrowUpRight size={10} />
              </button>
            )}
          </span>
        )}
      </div>
      <div className="fb-card-body">
        <EditableText
          value={model.data.title}
          placeholder="Card title"
          locked={effectiveLocked}
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: "var(--ink-primary)",
          }}
          onCommit={(title) =>
            onUpdateNode(model.id, { title: title.trim() || model.data.title })
          }
          onCompositionChange={onCompositionChange}
        />
        <div style={{ flex: 1, minHeight: 0 }}>
          <EditableText
            value={model.data.body}
            placeholder="Write details..."
            multiline
            locked={effectiveLocked}
            style={{
              fontSize: 12,
              color: "var(--ink-secondary)",
            }}
            onCommit={(body) => onUpdateNode(model.id, { body })}
            onCompositionChange={onCompositionChange}
          />
        </div>
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
      <GhostBranchButtons nodeId={model.id} locked={effectiveLocked} connectedSides={connectedSides} onBranch={onBranch} branchHandlers={branchHandlers} />
    </div>
  );
}
