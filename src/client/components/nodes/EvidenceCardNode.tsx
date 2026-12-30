import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { AlertTriangle, Maximize2, X } from "lucide-react";
import type {
  EvidenceCardNode as EvidenceCardNodeModel,
  EvidenceClaimKind,
  EvidenceGate,
  PortId,
} from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface EvidenceCardNodeRFData extends Record<string, unknown> {
  model: EvidenceCardNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<EvidenceCardNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

const CLAIM_META: Record<EvidenceClaimKind, { label: string; color: string; bg: string; border: string }> = {
  observed_fact: { label: "Observed Fact", color: "#065F46", bg: "#D1FAE5", border: "#059669" },
  hypothesis: { label: "Hypothesis", color: "#92400E", bg: "#FEF3C7", border: "#D97706" },
  synthetic_example: { label: "Synthetic Example", color: "#5B21B6", bg: "#EDE9FE", border: "#7C3AED" },
  unknown: { label: "Unknown", color: "#334155", bg: "#E2E8F0", border: "#475569" },
};

const GATE_OPTIONS: Array<{ value: EvidenceGate; label: string; color: string; bg: string }> = [
  { value: "pending", label: "Pending", color: "#475569", bg: "#F1F5F9" },
  { value: "continue", label: "Continue", color: "#065F46", bg: "#D1FAE5" },
  { value: "stop", label: "Stop", color: "#9F1239", bg: "#FFE4E6" },
  { value: "defer", label: "Defer", color: "#92400E", bg: "#FEF3C7" },
  { value: "revise", label: "Revise", color: "#1D4ED8", bg: "#DBEAFE" },
];

export function EvidenceCardNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as EvidenceCardNodeRFData;

  const [expanded, setExpanded] = useState(false);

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
  const cm = CLAIM_META[d.claimKind];
  const hasNum = Boolean(d.numerator?.trim());
  const hasDen = Boolean(d.denominator?.trim());
  const missingDenom = hasNum && !hasDen;

  return (
    <div
      className={`fb-node-card fb-ev-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: cm.border }}
      data-testid={`evidence-card-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={280}
        minHeight={230}
        lineStyle={{ borderColor: cm.border }}
      />

      <div className="fb-formal-header">
        <div className="fb-formal-title-col">
          <div className="fb-formal-meta-row">
            <span className="fb-ev-role">{d.panelRole.toUpperCase()}</span>
            <span
              className="fb-status-pill"
              style={{ background: cm.bg, color: cm.color, borderColor: cm.border }}
            >
              {cm.label}
            </span>
          </div>
          <EditableText
            value={d.title}
            placeholder="Claim or metric title"
            locked={effectiveLocked}
            style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-primary)", padding: 0, lineHeight: 1.3 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || d.title })}
            onCompositionChange={onCompositionChange}
          />
        </div>
        <button
          type="button"
          className="fb-html-btn nodrag nopan"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(true);
          }}
          title="Expand evidence card"
          data-testid={`ev-expand-${model.id}`}
        >
          <Maximize2 size={11} />
        </button>
      </div>

      <div className="fb-formal-body nodrag nopan nowheel">
        {(hasNum || hasDen || d.metricLabel) && (
          <div className="fb-ev-metric-box">
            {d.metricLabel && <div className="fb-ev-metric-label">{d.metricLabel}</div>}
            <div className="fb-ev-ratio-row">
              <span className="fb-ev-num">{d.numerator?.trim() || "—"}</span>
              <span className="fb-ev-slash">/</span>
              <span className="fb-ev-den">{d.denominator?.trim() || "missing denominator"}</span>
            </div>
            {missingDenom && (
              <div className="fb-ev-warn">
                <AlertTriangle size={11} /> Missing denominator — avoid rate claims without base count.
              </div>
            )}
            {d.period && <div className="fb-ev-period">Period: {d.period}</div>}
          </div>
        )}

        {/* Gate row */}
        <div className="fb-ev-gate-row">
          {GATE_OPTIONS.map((g) => {
            const active = d.gate === g.value;
            return (
              <button
                key={g.value}
                type="button"
                className={`fb-ev-gate-btn ${active ? "active" : ""}`}
                style={active ? { background: g.bg, color: g.color, borderColor: g.color } : undefined}
                disabled={effectiveLocked}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateNode(model.id, { gate: g.value });
                }}
                data-testid={`ev-gate-${g.value}-${model.id}`}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        {(d.reversingAssumption || (selected && !effectiveLocked)) && (
          <div className="fb-ev-reverse">
            <span className="fb-adr-block-label">REVERSING ASSUMPTION</span>
            <EditableText
              value={d.reversingAssumption ?? ""}
              placeholder="What fact would reverse this decision?"
              locked={effectiveLocked}
              style={{ fontSize: 11, color: "#78350F", padding: 0, lineHeight: 1.35 }}
              onCommit={(val) => onUpdateNode(model.id, { reversingAssumption: val.trim() || undefined })}
              onCompositionChange={onCompositionChange}
            />
          </div>
        )}

        {d.notes && (
          <EditableText
            value={d.notes}
            multiline
            locked={effectiveLocked}
            style={{ fontSize: 11, color: "#334155", padding: 0, lineHeight: 1.4 }}
            onCommit={(notes) => onUpdateNode(model.id, { notes })}
            onCompositionChange={onCompositionChange}
          />
        )}

        <div className="fb-formal-foot-meta">
          <span>Source: {d.source || "unset"}</span>
          {d.observedAt && <span>{d.observedAt}</span>}
          {d.owner && <span>@{d.owner}</span>}
        </div>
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
            aria-label={d.title}
            data-testid="ev-expand-modal"
          >
            <div className="fb-formal-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-formal-meta-row" style={{ marginBottom: 4 }}>
                    <span className="fb-ev-role">{d.panelRole.toUpperCase()}</span>
                    <span className="fb-status-pill" style={{ background: cm.bg, color: cm.color, borderColor: cm.border }}>
                      {cm.label}
                    </span>
                    <span className="fb-status-pill">Gate: {d.gate.toUpperCase()}</span>
                  </div>
                  <strong style={{ fontSize: 17, color: "#0F172A" }}>{d.title}</strong>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => setExpanded(false)} style={{ width: 32, height: 32 }}>
                  <X size={16} />
                </button>
              </div>
              <div className="fb-formal-modal-body">
                <section>
                  <h4>Quantitative Basis</h4>
                  <p>
                    {d.metricLabel ? `${d.metricLabel}: ` : ""}
                    <strong>{d.numerator || "—"} / {d.denominator || "missing denominator"}</strong>
                    {d.period ? ` (${d.period})` : ""}
                  </p>
                </section>
                <section>
                  <h4>Gate Rule</h4>
                  <p>{d.gateRule || "—"}</p>
                </section>
                <section>
                  <h4>Reversing Assumption</h4>
                  <p>{d.reversingAssumption || "—"}</p>
                </section>
                <section>
                  <h4>Provenance</h4>
                  <p>Source: {d.source || "—"} · Observed: {d.observedAt || "—"} · Owner: {d.owner || "—"}</p>
                </section>
                <section>
                  <h4>Notes</h4>
                  <p style={{ whiteSpace: "pre-wrap" }}>{d.notes || "—"}</p>
                </section>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
