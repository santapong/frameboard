import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { CalendarRange, Plus, Trash2 } from "lucide-react";
import type { TimelineMilestone, TimelineNode as TimelineNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { generateId } from "./registry.js";

export interface TimelineNodeRFData extends Record<string, unknown> {
  model: TimelineNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<TimelineNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
}

const STATUS_CYCLE: TimelineMilestone["status"][] = ["planned", "active", "done", "blocked"];

const STATUS_STYLE: Record<
  TimelineMilestone["status"],
  { bg: string; dot: string; fg: string; label: string }
> = {
  planned: { bg: "#F1F5F9", dot: "#94A3B8", fg: "#475569", label: "Planned" },
  active: { bg: "#EFF6FF", dot: "#2563EB", fg: "#1D4ED8", label: "Active" },
  done: { bg: "#ECFDF5", dot: "#059669", fg: "#047857", label: "Done" },
  blocked: { bg: "#FEF2F2", dot: "#DC2626", fg: "#B91C1C", label: "Blocked" },
};

export function TimelineNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange } =
    data as unknown as TimelineNodeRFData;

  const setMilestones = (next: TimelineMilestone[]) =>
    onUpdateNode(model.id, { milestones: next });

  const addMilestone = () => {
    if (effectiveLocked || model.data.milestones.length >= 12) return;
    setMilestones([
      ...model.data.milestones,
      { id: generateId("ms"), title: "Milestone", date: "W" + (model.data.milestones.length + 1), status: "planned" },
    ]);
  };

  return (
    <div
      className={`fb-node-card ${selected ? "selected" : ""}`}
      data-testid={`timeline-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={360}
        minHeight={148}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-card-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <CalendarRange size={14} color="#2563EB" />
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
            onClick={addMilestone}
            disabled={model.data.milestones.length >= 12}
          >
            <Plus size={11} /> Milestone
          </button>
        )}
      </div>

      <div className="fb-timeline-track nodrag nopan nowheel">
        <div className="fb-timeline-line" />
        <div className="fb-timeline-items">
          {model.data.milestones.map((ms) => {
            const st = STATUS_STYLE[ms.status];
            return (
              <div key={ms.id} className="fb-timeline-step">
                <button
                  type="button"
                  className="fb-timeline-dot"
                  style={{ background: st.dot }}
                  title={`Status: ${st.label} (click to cycle)`}
                  disabled={effectiveLocked}
                  onClick={() => {
                    const nextIdx = (STATUS_CYCLE.indexOf(ms.status) + 1) % STATUS_CYCLE.length;
                    setMilestones(
                      model.data.milestones.map((m) =>
                        m.id === ms.id ? { ...m, status: STATUS_CYCLE[nextIdx] } : m,
                      ),
                    );
                  }}
                />
                <div className="fb-timeline-card" style={{ background: st.bg }}>
                  <EditableText
                    value={ms.title}
                    locked={effectiveLocked}
                    style={{ fontSize: 11.5, fontWeight: 600, color: "#0F172A", padding: 0 }}
                    onCommit={(title) =>
                      setMilestones(
                        model.data.milestones.map((m) =>
                          m.id === ms.id ? { ...m, title: title.trim() || m.title } : m,
                        ),
                      )
                    }
                    onCompositionChange={onCompositionChange}
                  />
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                    <EditableText
                      value={ms.date}
                      locked={effectiveLocked}
                      placeholder="date"
                      style={{ fontSize: 10.5, color: st.fg, padding: 0 }}
                      onCommit={(date) =>
                        setMilestones(
                          model.data.milestones.map((m) => (m.id === ms.id ? { ...m, date } : m)),
                        )
                      }
                      onCompositionChange={onCompositionChange}
                    />
                    {!effectiveLocked && model.data.milestones.length > 1 && (
                      <button
                        type="button"
                        className="mini-icon-btn danger"
                        title="Remove milestone"
                        onClick={() =>
                          setMilestones(model.data.milestones.filter((m) => m.id !== ms.id))
                        }
                      >
                        <Trash2 size={10} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
