import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import type { PortId, StickyNode as StickyNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";
import { STICKY_TONES } from "./registry.js";

export interface StickyNodeRFData extends Record<string, unknown> {
  model: StickyNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<StickyNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

export function StickyNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onBranch, branchHandlers, onCompositionChange } =
    data as unknown as StickyNodeRFData;
  const tone = STICKY_TONES[model.data.tone || "amber"];

  return (
    <div
      className={`fb-sticky ${selected ? "selected" : ""}`}
      style={{ background: tone.bg, borderColor: tone.border }}
      data-testid={`sticky-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={130}
        minHeight={96}
        lineStyle={{ borderColor: tone.bar }}
      />
      <div className="fb-sticky-bar" style={{ background: tone.bar }} />
      <div className="fb-sticky-body">
        <EditableText
          value={model.data.text}
          placeholder="Write a note..."
          multiline
          locked={effectiveLocked}
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: tone.ink,
          }}
          onCommit={(text) => onUpdateNode(model.id, { text })}
          onCompositionChange={onCompositionChange}
        />
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
      <GhostBranchButtons nodeId={model.id} locked={effectiveLocked} onBranch={onBranch} branchHandlers={branchHandlers} />
    </div>
  );
}
