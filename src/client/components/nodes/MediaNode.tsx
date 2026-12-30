import { useEffect, useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ImageOff } from "lucide-react";
import type { MediaNode as MediaNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface MediaNodeRFData extends Record<string, unknown> {
  model: MediaNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<MediaNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
}

export function MediaNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange } =
    data as unknown as MediaNodeRFData;
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [model.data.src]);

  const isGif = model.data.mimeType === "image/gif";

  return (
    <div
      className={`fb-node-card fb-media-node ${selected ? "selected" : ""}`}
      data-testid={`media-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={140}
        minHeight={110}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-media-stage">
        {broken ? (
          <div className="fb-media-fallback">
            <ImageOff size={22} />
            <span>Could not load image</span>
          </div>
        ) : (
          <img
            src={model.data.src}
            alt={model.data.alt || "Media"}
            draggable={false}
            onError={() => setBroken(true)}
            onLoad={() => setBroken(false)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: model.data.fit || "contain",
              display: "block",
            }}
          />
        )}
        {isGif && <span className="fb-gif-badge">GIF</span>}
      </div>
      {(model.data.caption || selected) && (
        <div className="fb-media-caption">
          <EditableText
            value={model.data.caption ?? ""}
            placeholder="Add caption..."
            locked={effectiveLocked}
            style={{ fontSize: 11.5, color: "var(--ink-secondary)", padding: 0 }}
            onCommit={(caption) => onUpdateNode(model.id, { caption: caption.trim() || undefined })}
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
