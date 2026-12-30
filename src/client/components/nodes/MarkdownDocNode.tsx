import { useEffect, useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Eye, FileText, Pencil } from "lucide-react";
import type { MarkdownDocNode as MarkdownDocNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { SafeMarkdown } from "./SafeMarkdown.js";

export interface MarkdownDocNodeRFData extends Record<string, unknown> {
  model: MarkdownDocNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<MarkdownDocNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
  externalMode?: { mode: "preview" | "edit"; seq: number };
}

export function MarkdownDocNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange, externalMode } =
    data as unknown as MarkdownDocNodeRFData;
  const [mode, setMode] = useState<"preview" | "edit">("preview");

  useEffect(() => {
    if (externalMode) {
      setMode(externalMode.mode);
    }
  }, [externalMode?.seq, externalMode?.mode]);

  return (
    <div
      className={`fb-node-card ${selected ? "selected" : ""}`}
      data-testid={`markdown-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={260}
        minHeight={180}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-card-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <FileText size={14} color="#7C3AED" />
          <EditableText
            value={model.data.title}
            locked={effectiveLocked}
            style={{ fontSize: 13, fontWeight: 600, padding: 0 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || model.data.title })}
            onCompositionChange={onCompositionChange}
          />
        </span>
        {!effectiveLocked && (
          <button
            type="button"
            className="mini-text-btn nodrag nopan"
            onClick={() => setMode((m) => (m === "preview" ? "edit" : "preview"))}
          >
            {mode === "preview" ? (
              <>
                <Pencil size={11} /> Edit
              </>
            ) : (
              <>
                <Eye size={11} /> Preview
              </>
            )}
          </button>
        )}
      </div>

      <div className="s2c-body nodrag nopan nowheel">
        {mode === "edit" && !effectiveLocked ? (
          <textarea
            className="md-editor-area"
            value={model.data.markdown}
            placeholder="# Heading&#10;- Bullet point&#10;**bold** and `code`"
            onChange={(e) => onUpdateNode(model.id, { markdown: e.target.value })}
            onCompositionStart={() => onCompositionChange(true)}
            onCompositionEnd={() => onCompositionChange(false)}
            onKeyDown={(e) => e.stopPropagation()}
          />
        ) : (
          <SafeMarkdown markdown={model.data.markdown} />
        )}
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
