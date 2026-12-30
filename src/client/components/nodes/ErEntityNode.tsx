import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Check, Copy, Database, Maximize2, Plus, Trash2, X } from "lucide-react";
import { formatErSqlDdl } from "../../../shared/astrolabFormatters.js";
import type {
  ErColumn,
  ErEntityNode as ErEntityNodeModel,
  PortId,
} from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface ErEntityNodeRFData extends Record<string, unknown> {
  model: ErEntityNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<ErEntityNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

function makeColId(): string {
  return `col_${Math.random().toString(36).slice(2, 8)}`;
}

export function ErEntityNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as ErEntityNodeRFData;

  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [expanded]);

  const d = model.data;
  const accent = d.accentColor || "#0F766E";
  const ddl = formatErSqlDdl(d);

  const handleCopySql = () => {
    navigator.clipboard?.writeText(ddl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const updateColumn = (colId: string, patch: Partial<ErColumn>) => {
    onUpdateNode(model.id, {
      columns: d.columns.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
    });
  };

  const addColumn = () => {
    onUpdateNode(model.id, {
      columns: [
        ...d.columns,
        {
          id: makeColId(),
          name: `col_${d.columns.length + 1}`,
          dataType: "text",
          pk: false,
          fk: false,
          unique: false,
          nullable: true,
          indexed: false,
        },
      ],
    });
  };

  const deleteColumn = (colId: string) => {
    if (d.columns.length <= 1) return;
    onUpdateNode(model.id, {
      columns: d.columns.filter((c) => c.id !== colId),
    });
  };

  return (
    <div
      className={`fb-node-card fb-er-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: accent }}
      data-testid={`er-entity-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={240}
        minHeight={150}
        lineStyle={{ borderColor: accent }}
      />

      <div className="fb-er-header" style={{ background: `${accent}12` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <Database size={13} color={accent} style={{ flexShrink: 0 }} />
          <div style={{ minWidth: 0, display: "flex", alignItems: "baseline", gap: 2 }}>
            {d.schemaName && <span className="fb-er-schema">{d.schemaName}.</span>}
            <EditableText
              value={d.title}
              placeholder="table_name"
              locked={effectiveLocked}
              style={{
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                fontSize: 12.5,
                fontWeight: 700,
                color: "#0F172A",
                padding: 0,
              }}
              onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || d.title })}
              onCompositionChange={onCompositionChange}
            />
          </div>
        </div>
        <div className="fb-html-controls nodrag nopan">
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleCopySql();
            }}
            title="Copy SQL DDL"
            data-testid={`er-copy-sql-${model.id}`}
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            <span>{copied ? "SQL" : "SQL"}</span>
          </button>
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
            }}
            title="Expand entity & DDL"
            data-testid={`er-expand-${model.id}`}
          >
            <Maximize2 size={11} />
          </button>
        </div>
      </div>

      <div className="fb-er-body nodrag nopan nowheel">
        {d.columns.map((col) => (
          <div key={col.id} className="fb-er-row">
            <div className="fb-er-badges">
              <button
                type="button"
                className={`fb-er-badge ${col.pk ? "is-pk" : "is-muted"}`}
                disabled={effectiveLocked}
                title={effectiveLocked ? "Primary Key" : "Toggle PK"}
                onClick={() => updateColumn(col.id, { pk: !col.pk })}
              >
                PK
              </button>
              <button
                type="button"
                className={`fb-er-badge ${col.fk ? "is-fk" : "is-muted"}`}
                disabled={effectiveLocked}
                title={effectiveLocked ? "Foreign Key" : "Toggle FK"}
                onClick={() => updateColumn(col.id, { fk: !col.fk })}
              >
                FK
              </button>
              {col.unique && <span className="fb-er-badge is-uq">UQ</span>}
              {col.indexed && <span className="fb-er-badge is-idx">IDX</span>}
            </div>
            <div className="fb-er-col-name">
              <EditableText
                value={col.name}
                locked={effectiveLocked}
                style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 11, fontWeight: 600, color: "#0F172A", padding: 0 }}
                onCommit={(name) => updateColumn(col.id, { name: name.trim() || col.name })}
                onCompositionChange={onCompositionChange}
              />
              {col.fk && col.ref && <span className="fb-er-fk-ref">→ {col.ref}</span>}
            </div>
            <div className="fb-er-col-type">
              <EditableText
                value={col.dataType}
                locked={effectiveLocked}
                style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 10.5, color: "#475569", padding: 0 }}
                onCommit={(dataType) => updateColumn(col.id, { dataType: dataType.trim() || col.dataType })}
                onCompositionChange={onCompositionChange}
              />
              {col.nullable && <span className="fb-er-null" title="Nullable">?</span>}
            </div>
            {!effectiveLocked && d.columns.length > 1 && (
              <button
                type="button"
                className="fb-mini-icon-btn"
                title="Delete column"
                onClick={() => deleteColumn(col.id)}
              >
                <Trash2 size={10} />
              </button>
            )}
          </div>
        ))}
      </div>

      {!effectiveLocked && (
        <button
          type="button"
          className="fb-er-add-btn nodrag nopan"
          onClick={(e) => {
            e.stopPropagation();
            addColumn();
          }}
          data-testid={`er-add-col-${model.id}`}
        >
          <Plus size={11} /> Add column
        </button>
      )}

      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
      <GhostBranchButtons
        nodeId={model.id}
        locked={effectiveLocked}
        connectedSides={connectedSides}
        onBranch={onBranch}
        branchHandlers={branchHandlers}
      />

      {expanded &&
        createPortal(
          <div
            className="fb-html-modal-backdrop"
            onClick={(e) => {
              if (e.target === e.currentTarget) setExpanded(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label={d.title}
            data-testid="er-expand-modal"
          >
            <div className="fb-formal-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-html-eyebrow" style={{ color: accent }}>ER DATA ENTITY</div>
                  <strong style={{ fontSize: 16, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
                    {d.schemaName ? `${d.schemaName}.` : ""}{d.title}
                  </strong>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="btn btn-sm" onClick={handleCopySql}>
                    {copied ? <Check size={13} /> : <Copy size={13} />} Copy SQL DDL
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon" onClick={() => setExpanded(false)} style={{ width: 32, height: 32 }}>
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="fb-formal-modal-body">
                {d.notes && <p style={{ fontSize: 12.5, color: "#475569" }}>{d.notes}</p>}
                <pre className="fb-er-ddl-pre">{ddl}</pre>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
