import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Plus, Table2, Trash2 } from "lucide-react";
import {
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  type TableNode as TableNodeModel,
} from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";

export interface TableNodeRFData extends Record<string, unknown> {
  model: TableNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<TableNodeModel["data"]>) => void;
  onCellContextMenu?: (e: React.MouseEvent, nodeId: string, rowIdx: number, colIdx: number) => void;
  onCompositionChange: (composing: boolean) => void;
}

export function TableNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCellContextMenu, onCompositionChange } =
    data as unknown as TableNodeRFData;
  const { headers, rows } = model.data;

  const addRow = () => {
    if (effectiveLocked || rows.length >= MAX_TABLE_ROWS) return;
    onUpdateNode(model.id, { rows: [...rows, headers.map(() => "")] });
  };

  const addCol = () => {
    if (effectiveLocked || headers.length >= MAX_TABLE_COLS) return;
    onUpdateNode(model.id, {
      headers: [...headers, `Col ${headers.length + 1}`],
      rows: rows.map((r) => [...r, ""]),
    });
  };

  const removeRow = (rIdx: number) => {
    if (effectiveLocked || rows.length <= 1) return;
    onUpdateNode(model.id, { rows: rows.filter((_, i) => i !== rIdx) });
  };

  return (
    <div
      className={`fb-node-card ${selected ? "selected" : ""}`}
      data-testid={`table-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={300}
        minHeight={150}
        lineStyle={{ borderColor: "#2563EB" }}
      />
      <div className="fb-card-header">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: 1, minWidth: 0 }}>
          <Table2 size={14} color="#475569" />
          <EditableText
            value={model.data.title}
            locked={effectiveLocked}
            style={{ fontSize: 13, fontWeight: 600, padding: 0 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || model.data.title })}
            onCompositionChange={onCompositionChange}
          />
        </span>
        {!effectiveLocked && (
          <div className="nodrag nopan" style={{ display: "flex", gap: 4, flexShrink: 0 }}>
            <button type="button" className="mini-text-btn" onClick={addCol} disabled={headers.length >= MAX_TABLE_COLS}>
              <Plus size={11} /> Col
            </button>
            <button type="button" className="mini-text-btn" onClick={addRow} disabled={rows.length >= MAX_TABLE_ROWS}>
              <Plus size={11} /> Row
            </button>
          </div>
        )}
      </div>

      <div className="tbl-wrap nodrag nopan nowheel">
        <table className="fb-table">
          <thead>
            <tr>
              {headers.map((h, cIdx) => (
                <th
                  key={`h-${cIdx}`}
                  onContextMenu={(e) => {
                    if (!onCellContextMenu) return;
                    const t = e.target as HTMLElement | null;
                    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onCellContextMenu(e, model.id, -1, cIdx);
                  }}
                >
                  <EditableText
                    value={h}
                    locked={effectiveLocked}
                    style={{ fontSize: 11, fontWeight: 700, padding: 0 }}
                    onCommit={(val) =>
                      onUpdateNode(model.id, {
                        headers: headers.map((old, i) => (i === cIdx ? val : old)),
                      })
                    }
                    onCompositionChange={onCompositionChange}
                  />
                </th>
              ))}
              {!effectiveLocked && <th style={{ width: 24 }} />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={`r-${rIdx}`}>
                {row.map((cell, cIdx) => (
                  <td
                    key={`c-${rIdx}-${cIdx}`}
                    onContextMenu={(e) => {
                      if (!onCellContextMenu) return;
                      const t = e.target as HTMLElement | null;
                      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onCellContextMenu(e, model.id, rIdx, cIdx);
                    }}
                  >
                    <EditableText
                      value={cell}
                      placeholder="—"
                      locked={effectiveLocked}
                      style={{ fontSize: 12, padding: 0 }}
                      onCommit={(val) =>
                        onUpdateNode(model.id, {
                          rows: rows.map((r, ri) =>
                            ri === rIdx
                              ? r.map((old, ci) => (ci === cIdx ? val : old))
                              : r,
                          ),
                        })
                      }
                      onCompositionChange={onCompositionChange}
                    />
                  </td>
                ))}
                {!effectiveLocked && (
                  <td>
                    <button
                      type="button"
                      className="mini-icon-btn danger"
                      disabled={rows.length <= 1}
                      onClick={() => removeRow(rIdx)}
                      title="Delete row"
                    >
                      <Trash2 size={10} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </div>
  );
}
