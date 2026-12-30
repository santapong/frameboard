import { useState } from "react";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ChevronLeft, ChevronRight, Columns3, Plus, Trash2 } from "lucide-react";
import type { KanbanNode as KanbanNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { generateId } from "./registry.js";

export interface KanbanNodeRFData extends Record<string, unknown> {
  model: KanbanNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<KanbanNodeModel["data"]>) => void;
  onColumnContextMenu?: (e: React.MouseEvent, nodeId: string, colId: string) => void;
  onCardContextMenu?: (e: React.MouseEvent, nodeId: string, colId: string, itemId: string) => void;
  onCompositionChange: (composing: boolean) => void;
}

export function KanbanNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    onUpdateNode,
    onColumnContextMenu,
    onCardContextMenu,
    onCompositionChange,
  } = data as unknown as KanbanNodeRFData;
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const setColumns = (columns: KanbanNodeModel["data"]["columns"]) => {
    onUpdateNode(model.id, { columns });
  };

  const addCard = (colId: string) => {
    const title = (drafts[colId] || "").trim();
    if (!title || effectiveLocked) return;
    setColumns(
      model.data.columns.map((col) =>
        col.id === colId
          ? { ...col, items: [...col.items, { id: generateId("kc"), title }] }
          : col,
      ),
    );
    setDrafts((prev) => ({ ...prev, [colId]: "" }));
  };

  const moveCard = (fromIdx: number, itemId: string, delta: -1 | 1) => {
    const toIdx = fromIdx + delta;
    if (toIdx < 0 || toIdx >= model.data.columns.length) return;
    const item = model.data.columns[fromIdx].items.find((i) => i.id === itemId);
    if (!item) return;
    setColumns(
      model.data.columns.map((col, idx) => {
        if (idx === fromIdx) return { ...col, items: col.items.filter((i) => i.id !== itemId) };
        if (idx === toIdx) return { ...col, items: [...col.items, item] };
        return col;
      }),
    );
  };

  return (
    <div
      className={`fb-node-card ${selected ? "selected" : ""}`}
      data-testid={`kanban-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={400}
        minHeight={210}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-card-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <Columns3 size={14} color="#2563EB" />
          <EditableText
            value={model.data.title}
            locked={effectiveLocked}
            style={{ fontSize: 13, fontWeight: 600, padding: 0 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || model.data.title })}
            onCompositionChange={onCompositionChange}
          />
        </span>
        <span className="fb-tag">
          {model.data.columns.reduce((sum, c) => sum + c.items.length, 0)} cards
        </span>
      </div>

      <div className="kanban-cols nodrag nopan nowheel">
        {model.data.columns.map((col, colIdx) => (
          <div key={col.id} className="kanban-col">
            <div
              className="kanban-col-head"
              onContextMenu={(e) => {
                if (!onColumnContextMenu) return;
                const t = e.target as HTMLElement | null;
                if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
                e.preventDefault();
                e.stopPropagation();
                onColumnContextMenu(e, model.id, col.id);
              }}
            >
              <EditableText
                value={col.title}
                locked={effectiveLocked}
                style={{ fontSize: 11, fontWeight: 700, padding: 0 }}
                onCommit={(title) =>
                  setColumns(
                    model.data.columns.map((c) =>
                      c.id === col.id ? { ...c, title: title.trim() || c.title } : c,
                    ),
                  )
                }
                onCompositionChange={onCompositionChange}
              />
              <span className="kanban-count">{col.items.length}</span>
            </div>

            <div className="kanban-cards">
              {col.items.map((item) => (
                <div
                  key={item.id}
                  className="kanban-card"
                  onContextMenu={(e) => {
                    if (!onCardContextMenu) return;
                    const t = e.target as HTMLElement | null;
                    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onCardContextMenu(e, model.id, col.id, item.id);
                  }}
                >
                  <EditableText
                    value={item.title}
                    locked={effectiveLocked}
                    style={{ fontSize: 11.5, padding: 0, lineHeight: 1.4 }}
                    onCommit={(title) =>
                      setColumns(
                        model.data.columns.map((c) =>
                          c.id === col.id
                            ? {
                                ...c,
                                items: c.items.map((i) =>
                                  i.id === item.id ? { ...i, title: title.trim() || i.title } : i,
                                ),
                              }
                            : c,
                        ),
                      )
                    }
                    onCompositionChange={onCompositionChange}
                  />
                  {!effectiveLocked && (
                    <div className="kanban-card-actions">
                      <button
                        type="button"
                        className="mini-icon-btn"
                        disabled={colIdx === 0}
                        onClick={() => moveCard(colIdx, item.id, -1)}
                        title="Move left"
                      >
                        <ChevronLeft size={11} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        disabled={colIdx === model.data.columns.length - 1}
                        onClick={() => moveCard(colIdx, item.id, 1)}
                        title="Move right"
                      >
                        <ChevronRight size={11} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn danger"
                        onClick={() =>
                          setColumns(
                            model.data.columns.map((c) =>
                              c.id === col.id
                                ? { ...c, items: c.items.filter((i) => i.id !== item.id) }
                                : c,
                            ),
                          )
                        }
                        title="Delete card"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {!effectiveLocked && (
              <div className="inline-add-row">
                <input
                  type="text"
                  className="mini-input"
                  placeholder="+ Card"
                  value={drafts[col.id] || ""}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [col.id]: e.target.value }))
                  }
                  onCompositionStart={() => onCompositionChange(true)}
                  onCompositionEnd={() => onCompositionChange(false)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      addCard(col.id);
                    }
                  }}
                />
                <button
                  type="button"
                  className="mini-icon-btn"
                  onClick={() => addCard(col.id)}
                  title="Add card"
                >
                  <Plus size={12} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
