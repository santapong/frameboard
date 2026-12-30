import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import type { EmojiNode as EmojiNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface EmojiNodeRFData extends Record<string, unknown> {
  model: EmojiNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<EmojiNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
}

export function EmojiNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange } =
    data as unknown as EmojiNodeRFData;
  const size = Math.max(36, Math.round(Math.min(model.size.width, model.size.height) * 0.56));

  return (
    <div
      className={`fb-emoji-node ${selected ? "selected" : ""}`}
      style={model.data.bgTint ? { background: model.data.bgTint } : undefined}
      data-testid={`emoji-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={72}
        minHeight={72}
        keepAspectRatio
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-emoji-glyph" style={{ fontSize: size, lineHeight: 1.05 }}>
        {model.data.emoji}
      </div>
      {(model.data.label || selected) && (
        <div className="fb-emoji-label">
          <EditableText
            value={model.data.label ?? ""}
            placeholder="caption"
            locked={effectiveLocked}
            style={{ fontSize: 11, textAlign: "center", color: "var(--ink-secondary)", padding: 0 }}
            onCommit={(label) => onUpdateNode(model.id, { label: label.trim() || undefined })}
            onCompositionChange={onCompositionChange}
          />
        </div>
      )}
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
