import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Check, Copy, Maximize2, Plus, Trash2, X } from "lucide-react";
import { formatAdrMarkdown } from "../../../shared/astrolabFormatters.js";
import type {
  AdrCardNode as AdrCardNodeModel,
  AdrConsequence,
  AdrStatus,
  PortId,
} from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface AdrCardNodeRFData extends Record<string, unknown> {
  model: AdrCardNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<AdrCardNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

const STATUS_ORDER: AdrStatus[] = ["proposed", "accepted", "deprecated", "superseded"];

const STATUS_STYLE: Record<AdrStatus, { bg: string; fg: string; border: string; label: string }> = {
  proposed: { bg: "#FEF3C7", fg: "#92400E", border: "#FCD34D", label: "Proposed" },
  accepted: { bg: "#D1FAE5", fg: "#065F46", border: "#6EE7B7", label: "Accepted" },
  deprecated: { bg: "#F1F5F9", fg: "#475569", border: "#CBD5E1", label: "Deprecated" },
  superseded: { bg: "#FFE4E6", fg: "#9F1239", border: "#FDA4AF", label: "Superseded" },
};

const POLARITY_META: Record<AdrConsequence["polarity"], { sym: string; bg: string; fg: string }> = {
  positive: { sym: "+", bg: "#ECFDF5", fg: "#065F46" },
  negative: { sym: "−", bg: "#FFF1F2", fg: "#9F1239" },
  neutral: { sym: "•", bg: "#F1F5F9", fg: "#334155" },
};

function makeLocalId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function AdrCardNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as AdrCardNodeRFData;

  const [tab, setTab] = useState<"summary" | "impact" | "options">("summary");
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
  const st = STATUS_STYLE[d.status];
  const posCount = d.consequences.filter((c) => c.polarity === "positive").length;
  const negCount = d.consequences.filter((c) => c.polarity === "negative").length;

  const cycleStatus = () => {
    if (effectiveLocked) return;
    const idx = STATUS_ORDER.indexOf(d.status);
    const next = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
    onUpdateNode(model.id, { status: next });
  };

  const handleCopyMd = () => {
    const md = formatAdrMarkdown(d);
    navigator.clipboard?.writeText(md).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const addConsequence = (polarity: AdrConsequence["polarity"]) => {
    onUpdateNode(model.id, {
      consequences: [
        ...d.consequences,
        { id: makeLocalId("c"), polarity, text: "New consequence" },
      ],
    });
  };

  const addAlternative = () => {
    onUpdateNode(model.id, {
      alternatives: [
        ...d.alternatives,
        { id: makeLocalId("alt"), option: "Alternative option", reasonRejected: "Reason rejected" },
      ],
    });
  };

  return (
    <div
      className={`fb-node-card fb-adr-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: st.border === "#CBD5E1" ? "#475569" : st.fg }}
      data-testid={`adr-card-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={300}
        minHeight={240}
        lineStyle={{ borderColor: "#2563EB" }}
      />

      {/* Header */}
      <div className="fb-formal-header">
        <div className="fb-formal-title-col">
          <div className="fb-formal-meta-row">
            <span className="fb-adr-num">{d.adrNumber}</span>
            <button
              type="button"
              className="fb-status-pill nodrag nopan"
              style={{ background: st.bg, color: st.fg, borderColor: st.border }}
              disabled={effectiveLocked}
              onClick={(e) => {
                e.stopPropagation();
                cycleStatus();
              }}
              title={effectiveLocked ? `Status: ${st.label}` : "Click to cycle ADR status"}
              data-testid={`adr-status-${model.id}`}
            >
              {st.label}
            </button>
          </div>
          <EditableText
            value={d.title}
            placeholder="ADR title"
            locked={effectiveLocked}
            style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-primary)", padding: 0, lineHeight: 1.3 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || d.title })}
            onCompositionChange={onCompositionChange}
          />
        </div>
        <div className="fb-html-controls nodrag nopan">
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleCopyMd();
            }}
            title="Copy ADR as Markdown"
            data-testid={`adr-copy-${model.id}`}
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            <span>{copied ? "Copied" : ".md"}</span>
          </button>
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
            }}
            title="Expand full ADR"
            data-testid={`adr-expand-${model.id}`}
          >
            <Maximize2 size={11} />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="fb-formal-tabs nodrag nopan">
        <button
          type="button"
          className={`fb-formal-tab ${tab === "summary" ? "active" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            setTab("summary");
          }}
          data-testid={`adr-tab-summary-${model.id}`}
        >
          Summary
        </button>
        <button
          type="button"
          className={`fb-formal-tab ${tab === "impact" ? "active" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            setTab("impact");
          }}
          data-testid={`adr-tab-impact-${model.id}`}
        >
          Impact (+{posCount}/−{negCount})
        </button>
        <button
          type="button"
          className={`fb-formal-tab ${tab === "options" ? "active" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            setTab("options");
          }}
          data-testid={`adr-tab-options-${model.id}`}
        >
          Options ({d.alternatives.length})
        </button>
      </div>

      {/* Body */}
      <div className="fb-formal-body nodrag nopan nowheel">
        {tab === "summary" && (
          <div className="fb-adr-stack">
            <div className="fb-adr-block">
              <div className="fb-adr-block-label">CONTEXT</div>
              <EditableText
                value={d.context}
                placeholder="Forces, constraints, and problem statement…"
                multiline
                locked={effectiveLocked}
                style={{ fontSize: 11.5, color: "#334155", padding: 0, lineHeight: 1.45 }}
                onCommit={(context) => onUpdateNode(model.id, { context })}
                onCompositionChange={onCompositionChange}
              />
            </div>
            <div className="fb-adr-block is-decision">
              <div className="fb-adr-block-label">DECISION</div>
              <EditableText
                value={d.decision}
                placeholder="What we chose to do…"
                multiline
                locked={effectiveLocked}
                style={{ fontSize: 11.5, color: "#0F172A", fontWeight: 500, padding: 0, lineHeight: 1.45 }}
                onCommit={(decision) => onUpdateNode(model.id, { decision })}
                onCompositionChange={onCompositionChange}
              />
            </div>
            {(d.owner || d.date || (d.status === "superseded" && d.supersededBy)) && (
              <div className="fb-formal-foot-meta">
                {d.owner && <span>Owner: {d.owner}</span>}
                {d.date && <span>Date: {d.date}</span>}
                {d.status === "superseded" && d.supersededBy && (
                  <span>Superseded by: {d.supersededBy}</span>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "impact" && (
          <div className="fb-adr-stack">
            {d.consequences.length === 0 && (
              <div className="fb-formal-empty">No consequences recorded yet.</div>
            )}
            {d.consequences.map((c) => {
              const pm = POLARITY_META[c.polarity];
              return (
                <div
                  key={c.id}
                  className="fb-adr-conseq-row"
                  style={{ background: pm.bg, color: pm.fg }}
                >
                  <span className="fb-adr-sym">{pm.sym}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <EditableText
                      value={c.text}
                      locked={effectiveLocked}
                      style={{ fontSize: 11, color: pm.fg, padding: 0, lineHeight: 1.35 }}
                      onCommit={(text) =>
                        onUpdateNode(model.id, {
                          consequences: d.consequences.map((x) =>
                            x.id === c.id ? { ...x, text: text.trim() || x.text } : x,
                          ),
                        })
                      }
                      onCompositionChange={onCompositionChange}
                    />
                  </div>
                  {!effectiveLocked && (
                    <button
                      type="button"
                      className="fb-mini-icon-btn"
                      title="Remove consequence"
                      onClick={() =>
                        onUpdateNode(model.id, {
                          consequences: d.consequences.filter((x) => x.id !== c.id),
                        })
                      }
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
              );
            })}
            {!effectiveLocked && (
              <div className="fb-inline-add-row">
                <button type="button" className="fb-mini-pill-btn" onClick={() => addConsequence("positive")}>
                  <Plus size={10} /> Pro
                </button>
                <button type="button" className="fb-mini-pill-btn" onClick={() => addConsequence("negative")}>
                  <Plus size={10} /> Con
                </button>
                <button type="button" className="fb-mini-pill-btn" onClick={() => addConsequence("neutral")}>
                  <Plus size={10} /> Neutral
                </button>
              </div>
            )}
          </div>
        )}

        {tab === "options" && (
          <div className="fb-adr-stack">
            {d.alternatives.length === 0 && (
              <div className="fb-formal-empty">No alternatives documented.</div>
            )}
            {d.alternatives.map((alt) => (
              <div key={alt.id} className="fb-adr-alt-row">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                  <EditableText
                    value={alt.option}
                    locked={effectiveLocked}
                    style={{ fontSize: 11.5, fontWeight: 700, color: "#0F172A", padding: 0 }}
                    onCommit={(option) =>
                      onUpdateNode(model.id, {
                        alternatives: d.alternatives.map((x) =>
                          x.id === alt.id ? { ...x, option: option.trim() || x.option } : x,
                        ),
                      })
                    }
                    onCompositionChange={onCompositionChange}
                  />
                  {!effectiveLocked && (
                    <button
                      type="button"
                      className="fb-mini-icon-btn"
                      title="Remove option"
                      onClick={() =>
                        onUpdateNode(model.id, {
                          alternatives: d.alternatives.filter((x) => x.id !== alt.id),
                        })
                      }
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
                <EditableText
                  value={alt.reasonRejected}
                  placeholder="Why rejected…"
                  locked={effectiveLocked}
                  style={{ fontSize: 10.5, color: "#64748B", padding: 0, lineHeight: 1.35 }}
                  onCommit={(reasonRejected) =>
                    onUpdateNode(model.id, {
                      alternatives: d.alternatives.map((x) =>
                        x.id === alt.id ? { ...x, reasonRejected } : x,
                      ),
                    })
                  }
                  onCompositionChange={onCompositionChange}
                />
              </div>
            ))}
            {!effectiveLocked && (
              <button type="button" className="fb-mini-pill-btn" onClick={addAlternative}>
                <Plus size={10} /> Add alternative
              </button>
            )}
            {d.references.length > 0 && (
              <div className="fb-adr-refs">
                <div className="fb-adr-block-label">REFERENCES</div>
                {d.references.map((r, i) => (
                  <div key={`${i}-${r}`} className="fb-adr-ref-item">
                    {r}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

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
            aria-label={`${d.adrNumber}: ${d.title}`}
            data-testid="adr-expand-modal"
          >
            <div className="fb-formal-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-formal-meta-row" style={{ marginBottom: 4 }}>
                    <span className="fb-adr-num">{d.adrNumber}</span>
                    <span className="fb-status-pill" style={{ background: st.bg, color: st.fg, borderColor: st.border }}>
                      {st.label}
                    </span>
                    {d.date && <span style={{ fontSize: 11, color: "#64748B" }}>{d.date}</span>}
                    {d.owner && <span style={{ fontSize: 11, color: "#64748B" }}>Owner: {d.owner}</span>}
                  </div>
                  <strong style={{ fontSize: 17, color: "#0F172A" }}>{d.title}</strong>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button type="button" className="btn btn-sm" onClick={handleCopyMd}>
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied ADR .md" : "Copy ADR .md"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon" onClick={() => setExpanded(false)} style={{ width: 32, height: 32 }}>
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="fb-formal-modal-body">
                <section>
                  <h4>Context</h4>
                  <p style={{ whiteSpace: "pre-wrap" }}>{d.context || "—"}</p>
                </section>
                <section>
                  <h4>Decision</h4>
                  <p style={{ whiteSpace: "pre-wrap" }}>{d.decision || "—"}</p>
                </section>
                <section>
                  <h4>Consequences</h4>
                  {d.consequences.length === 0 ? (
                    <p>—</p>
                  ) : (
                    <div className="fb-adr-stack">
                      {d.consequences.map((c) => {
                        const pm = POLARITY_META[c.polarity];
                        return (
                          <div key={c.id} className="fb-adr-conseq-row" style={{ background: pm.bg, color: pm.fg }}>
                            <span className="fb-adr-sym">{pm.sym}</span>
                            <span>{c.text}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
                <section>
                  <h4>Alternatives Considered</h4>
                  {d.alternatives.length === 0 ? (
                    <p>—</p>
                  ) : (
                    <div className="fb-adr-stack">
                      {d.alternatives.map((a) => (
                        <div key={a.id} className="fb-adr-alt-row">
                          <strong>{a.option}</strong>
                          <div style={{ fontSize: 12, color: "#475569" }}>Rejected: {a.reasonRejected || "—"}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
                {d.references.length > 0 && (
                  <section>
                    <h4>References</h4>
                    <ul>
                      {d.references.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
