import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ArrowUpRight, Box, Database, GitBranch, User } from "lucide-react";
import type { PortId, UmlNode as UmlNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";
import { renderSymbolGlyph } from "./infraIcons.js";

const isLogoIcon = (icon?: string) => Boolean(icon && icon.startsWith("logo-"));

export interface DrillTargetMeta {
  frameId: string;
  orderLabel: string;
  title: string;
  childCount: number;
}

export interface UmlNodeRFData extends Record<string, unknown> {
  model: UmlNodeModel;
  effectiveLocked: boolean;
  drillTarget?: DrillTargetMeta;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (
    id: string,
    patch: Partial<UmlNodeModel["data"]>,
  ) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onOpenPeek?: (nodeId: string, anchorRect: DOMRect) => void;
  onDrillDown?: (nodeId: string, targetFrameId: string) => void;
  onCompositionChange: (composing: boolean) => void;
}

const KIND_META: Record<
  UmlNodeModel["kind"],
  { label: string; Icon: typeof Box }
> = {
  "uml.service": { label: "Service", Icon: Box },
  "uml.decision": { label: "Decision", Icon: GitBranch },
  "uml.database": { label: "Database", Icon: Database },
  "uml.actor": { label: "Actor", Icon: User },
};

function PortHandles() {
  return (
    <>
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </>
  );
}

export function UmlNodeComponent({ data, selected }: NodeProps) {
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
  } = data as unknown as UmlNodeRFData;
  const { label, Icon: FallbackIcon } = KIND_META[model.kind];
  const accent = model.data.accentColor || "#2563EB";
  const insideCount = model.data.insideItems?.length ?? 0;
  const hasSpec = Boolean(model.data.body?.trim());
  const showPeekPill = Boolean(drillTarget || insideCount > 0 || hasSpec);

  const renderPeekControls = () => {
    if (!showPeekPill) return null;
    const pillLabel = drillTarget
      ? `▸ Inside (${drillTarget.childCount})`
      : insideCount > 0
        ? `▸ Inside (${insideCount})`
        : "SPEC";
    const pillTitle = drillTarget
      ? `Peek internals · linked to Frame ${drillTarget.orderLabel} (${drillTarget.title})`
      : insideCount > 0
        ? `Peek ${insideCount} inside items${hasSpec ? " & spec" : ""}`
        : model.data.body!.slice(0, 320);

    return (
      <span className="fb-drill-group nodrag nopan">
        <button
          type="button"
          className={`fb-uml-spec-badge fb-drill-pill ${drillTarget ? "is-linked" : ""}`}
          title={pillTitle}
          onClick={(e) => {
            e.stopPropagation();
            const cardEl = (e.currentTarget.closest(".fb-uml-card, [data-testid^='uml-node-']") as HTMLElement | null) ?? e.currentTarget;
            onOpenPeek?.(model.id, cardEl.getBoundingClientRect());
          }}
          data-testid={drillTarget ? `drill-pill-${model.id}` : `uml-spec-badge-${model.id}`}
        >
          {pillLabel}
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
    );
  };

  if (model.kind === "uml.decision") {
    return (
      <div
        className={isPulsing ? "fb-node-pulse" : undefined}
        style={{ width: "100%", height: "100%", position: "relative" }}
        data-testid={`uml-node-${model.id}`}
      >
        <NodeResizer
          isVisible={Boolean(selected && !effectiveLocked)}
          minWidth={160}
          minHeight={104}
          lineStyle={{ borderColor: accent }}
        />
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            overflow: "visible",
          }}
        >
          <polygon
            points="50,2 98,50 50,98 2,50"
            fill="#FFFFFF"
            stroke={selected ? "#2563EB" : accent}
            strokeWidth={selected ? 2.5 : 1.75}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div
          style={{
            position: "absolute",
            // Keep content cleanly inside the diamond's inscribed 50%×50% box.
            inset: "24% 23%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "safe center",
            textAlign: "center",
            gap: 2,
            overflow: "hidden",
          }}
        >
          <EditableText
            value={model.data.title}
            placeholder="Decision?"
            locked={effectiveLocked}
            style={{
              fontSize: 11.5,
              fontWeight: 600,
              color: "var(--ink-primary)",
              textAlign: "center",
              lineHeight: 1.3,
              overflowWrap: "anywhere",
            }}
            onCommit={(title) =>
              onUpdateNode(model.id, { title: title.trim() || model.data.title })
            }
            onCompositionChange={onCompositionChange}
          />
          {(model.data.subtitle || (selected && !effectiveLocked)) && (
            <EditableText
              value={model.data.subtitle ?? ""}
              placeholder="branch label"
              locked={effectiveLocked}
              style={{
                fontSize: 9.5,
                color: "var(--ink-muted)",
                textAlign: "center",
                lineHeight: 1.3,
                overflowWrap: "anywhere",
              }}
              onCommit={(subtitle) => onUpdateNode(model.id, { subtitle })}
              onCompositionChange={onCompositionChange}
            />
          )}
        </div>
        <PortHandles />
        {showPeekPill && (
          <div className="fb-decision-drill-float nodrag nopan">
            {renderPeekControls()}
          </div>
        )}
        <GhostBranchButtons nodeId={model.id} locked={effectiveLocked} connectedSides={connectedSides} onBranch={onBranch} branchHandlers={branchHandlers} />
      </div>
    );
  }

  return (
    <div
      className={`fb-node-card fb-uml-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: selected ? "#2563EB" : accent }}
      data-testid={`uml-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={140}
        minHeight={88}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-uml-body">
        <div
          className={`fb-uml-icon-tile ${isLogoIcon(model.data.icon) ? "is-logo" : ""}`}
          style={
            isLogoIcon(model.data.icon)
              ? undefined
              : { background: `${accent}14`, color: accent }
          }
        >
          {renderSymbolGlyph(model.data.icon, FallbackIcon, isLogoIcon(model.data.icon) ? 26 : 16)}
        </div>
        <div className="fb-uml-text">
          {(() => {
            const eyebrowText = model.data.serviceLabel
              ? `${model.data.provider ? `${model.data.provider.toUpperCase()} · ` : ""}${model.data.serviceLabel}`
              : model.data.icon && model.data.icon !== "none"
                ? model.data.icon.replace(/^logo-/, "").replace(/-/g, " ")
                : label;
            return (
              <div className="fb-uml-kind" style={{ color: accent }} title={eyebrowText}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block", width: "100%" }}>
                  {eyebrowText}
                </span>
              </div>
            );
          })()}
          <EditableText
            value={model.data.title}
            placeholder="Component title"
            locked={effectiveLocked}
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "var(--ink-primary)",
              lineHeight: 1.35,
            }}
            onCommit={(title) =>
              onUpdateNode(model.id, { title: title.trim() || model.data.title })
            }
            onCompositionChange={onCompositionChange}
          />
          <EditableText
            value={model.data.subtitle ?? ""}
            placeholder="Role / protocol"
            locked={effectiveLocked}
            style={{
              fontSize: 11,
              color: "var(--ink-secondary)",
              lineHeight: 1.35,
            }}
            onCommit={(subtitle) => onUpdateNode(model.id, { subtitle })}
            onCompositionChange={onCompositionChange}
          />
        </div>
      </div>
      {showPeekPill && (
        <div className="fb-uml-drill-footer nodrag nopan">
          {renderPeekControls()}
        </div>
      )}
      <PortHandles />
      <GhostBranchButtons nodeId={model.id} locked={effectiveLocked} connectedSides={connectedSides} onBranch={onBranch} branchHandlers={branchHandlers} />
    </div>
  );
}
