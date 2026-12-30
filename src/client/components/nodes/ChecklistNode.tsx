import { useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ArrowDown, ArrowUp, CheckSquare, Plus, Trash2 } from "lucide-react";
import type { ChecklistNode as ChecklistNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { generateId } from "./registry.js";

export interface ChecklistNodeRFData extends Record<string, unknown> {
  model: ChecklistNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<ChecklistNodeModel["data"]>) => void;
  onItemContextMenu?: (e: React.MouseEvent, nodeId: string, itemIdx: number, itemId: string) => void;
  onCompositionChange: (composing: boolean) => void;
}

export function ChecklistNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onItemContextMenu, onCompositionChange } =
    data as unknown as ChecklistNodeRFData;
  const [newItemText, setNewItemText] = useState("");
  const doneCount = model.data.items.filter((i) => i.done).length;

  const setItems = (items: ChecklistNodeModel["data"]["items"]) => {
    onUpdateNode(model.id, { items });
  };

  const addItem = () => {
    const text = newItemText.trim();
    if (!text || effectiveLocked) return;
    setItems([...model.data.items, { id: generateId("chk"), text, done: false }]);
    setNewItemText("");
  };

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= model.data.items.length) return;
    const copy = [...model.data.items];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setItems(copy);
  };

  return (
    <div
      className={`fb-node-card ${selected ? "selected" : ""}`}
      data-testid={`checklist-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={220}
        minHeight={160}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-card-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <CheckSquare size={14} color="#0F766E" />
          <EditableText
            value={model.data.title}
            locked={effectiveLocked}
            style={{ fontSize: 13, fontWeight: 600, padding: 0 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || model.data.title })}
            onCompositionChange={onCompositionChange}
          />
        </span>
        <span className="fb-tag" style={{ background: "#ECFDF5", color: "#047857" }}>
          {doneCount}/{model.data.items.length}
        </span>
      </div>

      <div className="s2c-body nodrag nopan nowheel">
        {model.data.items.map((item, idx) => (
          <div
            key={item.id}
            className="chk-row"
            onContextMenu={(e) => {
              if (!onItemContextMenu) return;
              const t = e.target as HTMLElement | null;
              if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) {
                if (t.tagName !== "INPUT" || (t as HTMLInputElement).type !== "checkbox") return;
              }
              e.preventDefault();
              e.stopPropagation();
              onItemContextMenu(e, model.id, idx, item.id);
            }}
          >
            <input
              type="checkbox"
              checked={item.done}
              disabled={effectiveLocked}
              onChange={(e) =>
                setItems(
                  model.data.items.map((it) =>
                    it.id === item.id ? { ...it, done: e.target.checked } : it,
                  ),
                )
              }
            />
            <span
              style={{
                flex: 1,
                minWidth: 0,
                textDecoration: item.done ? "line-through" : "none",
                color: item.done ? "var(--ink-muted)" : "var(--ink-primary)",
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              <EditableText
                value={item.text}
                locked={effectiveLocked}
                style={{ padding: 0, fontSize: 12 }}
                onCommit={(text) =>
                  setItems(
                    model.data.items.map((it) =>
                      it.id === item.id ? { ...it, text } : it,
                    ),
                  )
                }
                onCompositionChange={onCompositionChange}
              />
            </span>
            {!effectiveLocked && (
              <div className="chk-actions">
                <button
                  type="button"
                  className="mini-icon-btn"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  title="Move up"
                >
                  <ArrowUp size={11} />
                </button>
                <button
                  type="button"
                  className="mini-icon-btn"
                  disabled={idx === model.data.items.length - 1}
                  onClick={() => move(idx, 1)}
                  title="Move down"
                >
                  <ArrowDown size={11} />
                </button>
                <button
                  type="button"
                  className="mini-icon-btn danger"
                  onClick={() => setItems(model.data.items.filter((it) => it.id !== item.id))}
                  title="Delete item"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            )}
          </div>
        ))}

        {!effectiveLocked && (
          <div className="inline-add-row">
            <input
              type="text"
              className="mini-input"
              placeholder="Add item..."
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              onCompositionStart={() => onCompositionChange(true)}
              onCompositionEnd={() => onCompositionChange(false)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  addItem();
                }
              }}
            />
            <button type="button" className="mini-icon-btn" onClick={addItem} title="Add">
              <Plus size={13} />
            </button>
          </div>
        )}
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
