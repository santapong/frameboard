import { useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import {
  ArrowUp,
  Crop,
  Download,
  LayoutGrid,
  Lock,
  Maximize2,
  Unlock,
} from "lucide-react";
import type { LayoutMode } from "../../../shared/layout.js";
import type { FrameNode as FrameNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface FrameReferenceMeta {
  nodeId: string;
  nodeTitle: string;
  parentFrameId?: string;
}

export interface FrameNodeRFData extends Record<string, unknown> {
  model: FrameNodeModel;
  isDropTarget?: boolean;
  referencedBy?: FrameReferenceMeta[];
  onJumpToParentNode?: (nodeId: string, parentFrameId?: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onToggleLock: (id: string, locked: boolean) => void;
  onToggleClip: (id: string, clipContent: boolean) => void;
  onTidyFrame: (id: string, mode: LayoutMode) => void;
  onClusterStickies?: (id: string) => void;
  onExportFrame: (id: string, format: "png" | "svg" | "pdf") => void;
  onCompositionChange: (composing: boolean) => void;
}

export function FrameNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    isDropTarget,
    referencedBy,
    onJumpToParentNode,
    onUpdateTitle,
    onToggleLock,
    onToggleClip,
    onTidyFrame,
    onClusterStickies,
    onExportFrame,
    onCompositionChange,
  } = data as unknown as FrameNodeRFData;

  const [menuOpen, setMenuOpen] = useState<"export" | "tidy" | null>(null);
  const locked = Boolean(model.locked);
  const clipContent = model.data.clipContent;
  const orderLabel = String(model.data.order + 1).padStart(2, "0");

  return (
    <div
      className={`fb-frame ${selected ? "selected" : ""} ${
        isDropTarget ? "drop-target" : ""
      }`}
      style={{
        background: model.data.fill,
        borderColor: isDropTarget
          ? "var(--accent)"
          : selected
            ? "var(--accent)"
            : model.data.borderColor,
      }}
      data-testid={`frame-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !locked)}
        minWidth={260}
        minHeight={180}
        lineStyle={{ borderColor: "#2563EB" }}
        handleStyle={{
          width: 8,
          height: 8,
          borderRadius: 2,
          border: "1px solid #2563EB",
          background: "#FFFFFF",
        }}
      />

      <div className="fb-frame-header">
        <div className="fb-frame-title-wrap">
          <span className="fb-frame-num">{orderLabel}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <EditableText
              value={model.data.title}
              placeholder="Frame title"
              locked={locked}
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: "var(--ink-primary)",
                overflow: "hidden",
              }}
              onCommit={(title) =>
                onUpdateTitle(model.id, title.trim() || model.data.title)
              }
              onCompositionChange={onCompositionChange}
              data-testid={`frame-title-${model.id}`}
            />
          </div>
          {model.data.description?.trim() && (
            <span
              className="fb-frame-desc-pill"
              title={model.data.description}
              data-testid={`frame-desc-${model.id}`}
            >
              {model.data.description.split("\n")[0]}
            </span>
          )}
          {referencedBy && referencedBy.length > 0 && (
            <button
              type="button"
              className="fb-frame-ref-pill nodrag nopan"
              title={`Referenced from: ${referencedBy.map((r) => r.nodeTitle).join(", ")}`}
              onClick={(e) => {
                e.stopPropagation();
                onJumpToParentNode?.(referencedBy[0]!.nodeId, referencedBy[0]!.parentFrameId);
              }}
              data-testid={`frame-ref-${model.id}`}
            >
              <ArrowUp size={10} />
              <span>
                From: {referencedBy[0]!.nodeTitle}
                {referencedBy.length > 1 ? ` +${referencedBy.length - 1}` : ""}
              </span>
            </button>
          )}
        </div>

        <div className="fb-frame-actions nodrag nopan">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title={
              clipContent
                ? "Content clipped to frame bounds (click to allow overflow)"
                : "Content overflow allowed (click to clip)"
            }
            onClick={(e) => {
              e.stopPropagation();
              onToggleClip(model.id, !clipContent);
            }}
            style={{ color: clipContent ? "var(--accent)" : "var(--ink-muted)" }}
          >
            {clipContent ? <Crop size={14} /> : <Maximize2 size={14} />}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title={locked ? "Unlock frame" : "Lock frame"}
            onClick={(e) => {
              e.stopPropagation();
              onToggleLock(model.id, !locked);
            }}
            style={{ color: locked ? "var(--warning)" : "var(--ink-muted)" }}
            data-testid={`frame-lock-${model.id}`}
          >
            {locked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>

          <div className="export-menu">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              title={locked ? "Unlock frame to tidy layout" : "Tidy frame layout"}
              disabled={locked}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => (prev === "tidy" ? null : "tidy"));
              }}
              data-testid={`frame-tidy-btn-${model.id}`}
            >
              <LayoutGrid size={14} />
            </button>
            {menuOpen === "tidy" && (
              <div
                className="export-dropdown"
                onMouseLeave={() => setMenuOpen(null)}
              >
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ justifyContent: "flex-start" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(null);
                    onTidyFrame(model.id, "flow-lr");
                  }}
                >
                  Flow (Left → Right)
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ justifyContent: "flex-start" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(null);
                    onTidyFrame(model.id, "grid");
                  }}
                >
                  Tidy Grid
                </button>
                {onClusterStickies && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: "flex-start" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(null);
                      onClusterStickies(model.id);
                    }}
                  >
                    Cluster Stickies by Color
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="export-menu">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              title="Export this frame"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => (prev === "export" ? null : "export"));
              }}
              data-testid={`frame-export-btn-${model.id}`}
            >
              <Download size={14} />
            </button>
            {menuOpen === "export" && (
              <div
                className="export-dropdown"
                onMouseLeave={() => setMenuOpen(null)}
              >
                {(["png", "svg", "pdf"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: "flex-start" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen(null);
                      onExportFrame(model.id, fmt);
                    }}
                  >
                    Export {fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div
        className="fb-frame-body"
        style={{
          overflow: clipContent ? "hidden" : "visible",
          pointerEvents: "none",
        }}
      />

      {/* Hidden/subtle frame handles if someone intentionally links to a frame */}
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
