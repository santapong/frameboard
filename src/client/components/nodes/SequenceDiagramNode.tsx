import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Check, Copy, X } from "lucide-react";
import { formatSequenceMermaid } from "../../../shared/astrolabFormatters.js";
import type {
  PortId,
  SequenceDiagramNode as SequenceDiagramNodeModel,
  SequenceMessageKind,
} from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { DiagramStepperBar } from "./DiagramStepperBar.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface SequenceDiagramNodeRFData extends Record<string, unknown> {
  model: SequenceDiagramNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<SequenceDiagramNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

const MSG_COLOR: Record<SequenceMessageKind, { stroke: string; dash?: string; badge: string }> = {
  sync: { stroke: "#2563EB", badge: "SYNC" },
  async: { stroke: "#7C3AED", dash: "5 4", badge: "ASYNC" },
  reply: { stroke: "#475569", dash: "4 3", badge: "REPLY" },
  timeout: { stroke: "#D97706", dash: "5 3", badge: "TIMEOUT" },
  error: { stroke: "#DC2626", dash: "3 3", badge: "ERROR" },
};

function SequenceSvg({
  data,
  activeStep,
  onSelectStep,
  height,
}: {
  data: SequenceDiagramNodeModel["data"];
  activeStep: number;
  onSelectStep: (idx: number) => void;
  height?: number;
}) {
  const pCount = Math.max(2, data.participants.length);
  const colW = Math.max(108, Math.round(460 / pCount));
  const svgW = pCount * colW;
  const topH = 44;
  const rowH = 38;
  const svgH = Math.max(130, topH + data.messages.length * rowH + 22);
  const xById = new Map<string, number>();
  data.participants.forEach((p, idx) => {
    xById.set(p.id, idx * colW + colW / 2);
  });

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      style={{ width: "100%", height: height ?? "100%", display: "block" }}
      role="img"
      aria-label={data.title}
    >
      {/* Lifelines */}
      {data.participants.map((p, idx) => {
        const cx = idx * colW + colW / 2;
        const pColor = p.color || data.accentColor || "#2563EB";
        return (
          <g key={p.id}>
            <line
              x1={cx}
              y1={36}
              x2={cx}
              y2={svgH - 8}
              stroke="#CBD5E1"
              strokeWidth="1.4"
              strokeDasharray="4 4"
            />
            <rect
              x={cx - Math.min(colW / 2 - 6, 58)}
              y={6}
              width={Math.min(colW - 12, 116)}
              height={28}
              rx={6}
              fill="#FFFFFF"
              stroke={pColor}
              strokeWidth="1.4"
            />
            <text
              x={cx}
              y={24}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill="#0F172A"
            >
              {p.name.slice(0, 14)}
            </text>
          </g>
        );
      })}

      {/* Messages */}
      {data.messages.map((m, idx) => {
        const y = topH + idx * rowH + 22;
        const x1 = xById.get(m.from) ?? colW / 2;
        const x2 = xById.get(m.to) ?? svgW - colW / 2;
        const st = MSG_COLOR[m.kind];
        const isActive = idx === activeStep;
        const isFuture = idx > activeStep;
        const dir = x2 >= x1 ? 1 : -1;
        const isSelf = m.from === m.to;
        const midX = isSelf ? x1 + 36 : (x1 + x2) / 2;
        const shortLabel = m.label.length > 28 ? `${m.label.slice(0, 27)}…` : m.label;

        return (
          <g
            key={m.id}
            style={{ cursor: "pointer", opacity: isFuture ? 0.32 : 1 }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStep(idx);
            }}
          >
            {isActive && (
              <rect
                x={4}
                y={y - 18}
                width={svgW - 8}
                height={30}
                rx={6}
                fill={`${st.stroke}14`}
                stroke={`${st.stroke}55`}
                strokeWidth="1"
              />
            )}
            {isSelf ? (
              <path
                d={`M ${x1} ${y - 4} L ${x1 + 28} ${y - 4} L ${x1 + 28} ${y + 8} L ${x1 + 3} ${y + 8}`}
                fill="none"
                stroke={st.stroke}
                strokeWidth={isActive ? 2.2 : 1.5}
                strokeDasharray={st.dash}
              />
            ) : (
              <>
                <line
                  x1={x1}
                  y1={y + 2}
                  x2={x2 - dir * 5}
                  y2={y + 2}
                  stroke={st.stroke}
                  strokeWidth={isActive ? 2.3 : 1.5}
                  strokeDasharray={st.dash}
                />
                {m.kind === "timeout" || m.kind === "error" ? (
                  <path
                    d={`M ${x2 - 5} ${y - 3} L ${x2 + 5} ${y + 7} M ${x2 + 5} ${y - 3} L ${x2 - 5} ${y + 7}`}
                    stroke={st.stroke}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                ) : (
                  <polygon
                    points={`${x2},${y + 2} ${x2 - dir * 7},${y - 2.5} ${x2 - dir * 7},${y + 6.5}`}
                    fill={st.stroke}
                  />
                )}
              </>
            )}
            <text
              x={midX}
              y={y - 4}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight={isActive ? "700" : "600"}
              fill={isActive ? "#0F172A" : "#334155"}
            >
              {idx + 1}. {shortLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function SequenceDiagramNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as SequenceDiagramNodeRFData;

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const d = model.data;
  const total = d.messages.length;
  const safeIdx = Math.min(Math.max(0, stepIndex), Math.max(0, total - 1));
  const activeMsg = d.messages[safeIdx];

  useEffect(() => {
    if (!isPlaying) return;
    if (safeIdx >= total - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStepIndex((cur) => {
        if (cur >= total - 1) {
          setIsPlaying(false);
          return total - 1;
        }
        return cur + 1;
      });
    }, 1400);
    return () => window.clearInterval(timer);
  }, [isPlaying, safeIdx, total]);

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

  const handleCopyMermaid = () => {
    navigator.clipboard?.writeText(formatSequenceMermaid(d)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const accent = d.accentColor || "#2563EB";
  const activeMeta = activeMsg ? MSG_COLOR[activeMsg.kind] : MSG_COLOR.sync;

  return (
    <div
      className={`fb-node-card fb-seq-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: accent }}
      data-testid={`diagram-sequence-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={320}
        minHeight={230}
        lineStyle={{ borderColor: accent }}
      />

      <div className="fb-formal-header">
        <div className="fb-formal-title-col">
          <div className="fb-formal-meta-row">
            <span className="fb-html-eyebrow" style={{ color: accent }}>
              SEQUENCE · {d.participants.length} ACTORS
            </span>
            {d.correlationId && <span className="fb-corr-pill">{d.correlationId}</span>}
          </div>
          <EditableText
            value={d.title}
            placeholder="Sequence title"
            locked={effectiveLocked}
            style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-primary)", padding: 0, lineHeight: 1.3 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || d.title })}
            onCompositionChange={onCompositionChange}
          />
        </div>
      </div>

      <DiagramStepperBar
        stepIndex={safeIdx}
        totalSteps={total}
        isPlaying={isPlaying}
        onPrev={() => {
          setIsPlaying(false);
          setStepIndex((i) => Math.max(0, i - 1));
        }}
        onTogglePlay={() => {
          if (!isPlaying && safeIdx >= total - 1) setStepIndex(0);
          setIsPlaying((v) => !v);
        }}
        onNext={() => {
          setIsPlaying(false);
          setStepIndex((i) => Math.min(total - 1, i + 1));
        }}
        onReset={() => {
          setIsPlaying(false);
          setStepIndex(0);
        }}
        onExpand={() => setExpanded(true)}
        extraRight={
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              handleCopyMermaid();
            }}
            title="Copy Mermaid sequenceDiagram"
            data-testid={`seq-copy-${model.id}`}
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            <span>{copied ? "Copied" : "MMD"}</span>
          </button>
        }
        testIdPrefix={`seq-${model.id}`}
      />

      <div className="fb-diagram-stage nodrag nopan nowheel">
        <SequenceSvg data={d} activeStep={safeIdx} onSelectStep={(idx) => { setIsPlaying(false); setStepIndex(idx); }} />
      </div>

      {activeMsg && (
        <div className="fb-seq-caption" style={{ borderLeftColor: activeMeta.stroke }}>
          <div className="fb-seq-caption-top">
            <span className="fb-seq-kind-badge" style={{ background: `${activeMeta.stroke}1A`, color: activeMeta.stroke }}>
              {activeMeta.badge}
            </span>
            <strong>{activeMsg.label}</strong>
            {activeMsg.latency && <span className="fb-seq-latency">{activeMsg.latency}</span>}
          </div>
          {activeMsg.note && <div className="fb-seq-note">{activeMsg.note}</div>}
        </div>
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
            data-testid="seq-expand-modal"
          >
            <div className="fb-formal-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-html-eyebrow" style={{ color: accent }}>
                    INTERACTIVE SEQUENCE DIAGRAM {d.correlationId ? `· ${d.correlationId}` : ""}
                  </div>
                  <strong style={{ fontSize: 16 }}>{d.title}</strong>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="btn btn-sm" onClick={handleCopyMermaid}>
                    {copied ? <Check size={13} /> : <Copy size={13} />} Copy Mermaid
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon" onClick={() => setExpanded(false)} style={{ width: 32, height: 32 }}>
                    <X size={16} />
                  </button>
                </div>
              </div>
              <DiagramStepperBar
                stepIndex={safeIdx}
                totalSteps={total}
                isPlaying={isPlaying}
                onPrev={() => { setIsPlaying(false); setStepIndex((i) => Math.max(0, i - 1)); }}
                onTogglePlay={() => {
                  if (!isPlaying && safeIdx >= total - 1) setStepIndex(0);
                  setIsPlaying((v) => !v);
                }}
                onNext={() => { setIsPlaying(false); setStepIndex((i) => Math.min(total - 1, i + 1)); }}
                onReset={() => { setIsPlaying(false); setStepIndex(0); }}
                testIdPrefix={`seq-modal-${model.id}`}
              />
              <div className="fb-formal-modal-body">
                <SequenceSvg
                  data={d}
                  activeStep={safeIdx}
                  onSelectStep={(idx) => { setIsPlaying(false); setStepIndex(idx); }}
                  height={320}
                />
                {activeMsg && (
                  <div className="fb-seq-caption" style={{ borderLeftColor: activeMeta.stroke, marginTop: 10 }}>
                    <div className="fb-seq-caption-top">
                      <span className="fb-seq-kind-badge" style={{ background: `${activeMeta.stroke}1A`, color: activeMeta.stroke }}>
                        {activeMeta.badge}
                      </span>
                      <strong>{activeMsg.label}</strong>
                      {activeMsg.latency && <span className="fb-seq-latency">{activeMsg.latency}</span>}
                    </div>
                    {activeMsg.note && <div className="fb-seq-note">{activeMsg.note}</div>}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
