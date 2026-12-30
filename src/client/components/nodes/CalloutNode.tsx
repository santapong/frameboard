import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { AlertOctagon, AlertTriangle, Info, Lightbulb, Quote } from "lucide-react";
import type { CalloutNode as CalloutNodeModel, CalloutTone } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface CalloutNodeRFData extends Record<string, unknown> {
  model: CalloutNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<CalloutNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
}

export const CALLOUT_TONES: Record<
  CalloutTone,
  { bg: string; border: string; bar: string; ink: string; label: string; Icon: typeof Info }
> = {
  info: { bg: "#EFF6FF", border: "#BFDBFE", bar: "#2563EB", ink: "#1E3A8A", label: "INFO", Icon: Info },
  tip: { bg: "#ECFDF5", border: "#A7F3D0", bar: "#059669", ink: "#064E3B", label: "TIP / ADR", Icon: Lightbulb },
  warning: { bg: "#FFFBEB", border: "#FDE68A", bar: "#D97706", ink: "#78350F", label: "WARNING", Icon: AlertTriangle },
  danger: { bg: "#FEF2F2", border: "#FECACA", bar: "#DC2626", ink: "#7F1D1D", label: "RISK / STOP", Icon: AlertOctagon },
  note: { bg: "#F8FAFC", border: "#CBD5E1", bar: "#475569", ink: "#0F172A", label: "NOTE", Icon: Quote },
};

export function CalloutNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange } =
    data as unknown as CalloutNodeRFData;
  const meta = CALLOUT_TONES[model.data.tone || "info"];
  const Icon = meta.Icon;

  return (
    <div
      className={`fb-callout ${selected ? "selected" : ""}`}
      style={{
        background: meta.bg,
        borderColor: meta.border,
        borderLeftColor: meta.bar,
      }}
      data-testid={`callout-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={200}
        minHeight={82}
        lineStyle={{ borderColor: meta.bar }}
      />
      <div className="fb-callout-head" style={{ color: meta.bar }}>
        <Icon size={14} />
        <EditableText
          value={model.data.title}
          locked={effectiveLocked}
          placeholder="Key point..."
          style={{ fontSize: 12.5, fontWeight: 700, color: meta.ink, padding: 0 }}
          onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || model.data.title })}
          onCompositionChange={onCompositionChange}
        />
      </div>
      <div className="fb-callout-body">
        <EditableText
          value={model.data.body}
          multiline
          locked={effectiveLocked}
          placeholder="Add decision rationale, assumption, or constraint..."
          style={{ fontSize: 12, color: meta.ink, opacity: 0.9, padding: 0 }}
          onCommit={(body) => onUpdateNode(model.id, { body })}
          onCompositionChange={onCompositionChange}
        />
      </div>
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
