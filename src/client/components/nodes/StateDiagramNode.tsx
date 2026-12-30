import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { ArrowRight, Check, Copy, X } from "lucide-react";
import { formatStateMermaid } from "../../../shared/astrolabFormatters.js";
import type {
  PortId,
  StateDiagramNode as StateDiagramNodeModel,
  StateItem,
} from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { DiagramStepperBar } from "./DiagramStepperBar.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface StateDiagramNodeRFData extends Record<string, unknown> {
  model: StateDiagramNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<StateDiagramNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

const STATE_STYLE: Record<StateItem["kind"], { fill: string; stroke: string; text: string }> = {
  initial: { fill: "#F5F3FF", stroke: "#7C3AED", text: "#4C1D95" },
  normal: { fill: "#FFFFFF", stroke: "#475569", text: "#0F172A" },
  terminal: { fill: "#ECFDF5", stroke: "#059669", text: "#065F46" },
  error: { fill: "#FFF1F2", stroke: "#E11D48", text: "#9F1239" },
};

function StateSvg({
  data,
  activeStateId,
  lastTransitionId,
  onSelectState,
  height,
}: {
  data: StateDiagramNodeModel["data"];
  activeStateId: string;
  lastTransitionId: string | null;
  onSelectState: (id: string) => void;
  height?: number;
}) {
  const n = data.states.length;
  const cols = n <= 3 ? n : Math.ceil(Math.sqrt(n * 1.4));
  const rows = Math.ceil(n / cols);
  const cellW = 132;
  const cellH = 82;
  const svgW = Math.max(360, cols * cellW + 40);
  const svgH = Math.max(150, rows * cellH + 34);

  const posById = new Map<string, { x: number; y: number }>();
  data.states.forEach((s, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    posById.set(s.id, {
      x: 20 + c * cellW + cellW / 2,
      y: 18 + r * cellH + cellH / 2,
    });
  });

  const boxW = 92;
  const boxH = 34;

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      style={{ width: "100%", height: height ?? "100%", display: "block" }}
      role="img"
      aria-label={data.title}
    >
      <defs>
        <marker
          id="fb-state-arr"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
        </marker>
        <marker
          id="fb-state-arr-active"
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#7C3AED" />
        </marker>
      </defs>

      {/* Transitions */}
      {data.transitions.map((tr, i) => {
        const a = posById.get(tr.from);
        const b = posById.get(tr.to);
        if (!a || !b) return null;
        const isLast = tr.id === lastTransitionId;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const curve = tr.from === tr.to ? 38 : (i % 2 === 0 ? 12 : -12);
        const cx = (a.x + b.x) / 2 + nx * curve;
        const cy = (a.y + b.y) / 2 + ny * curve;
        const startX = a.x + (dx / dist) * (boxW / 2 - 4);
        const startY = a.y + (dy / dist) * (boxH / 2 - 2);
        const endX = b.x - (dx / dist) * (boxW / 2 + 2);
        const endY = b.y - (dy / dist) * (boxH / 2 + 2);

        const pathD =
          tr.from === tr.to
            ? `M ${a.x + 14} ${a.y - boxH / 2} C ${a.x + 28} ${a.y - boxH - 18}, ${a.x - 28} ${a.y - boxH - 18}, ${a.x - 14} ${a.y - boxH / 2}`
            : `M ${startX} ${startY} Q ${cx} ${cy} ${endX} ${endY}`;

        const lx = tr.from === tr.to ? a.x : (startX + 2 * cx + endX) / 4;
        const ly = tr.from === tr.to ? a.y - boxH - 8 : (startY + 2 * cy + endY) / 4;

        return (
          <g key={tr.id}>
            <path
              d={pathD}
              fill="none"
              stroke={isLast ? "#7C3AED" : "#64748B"}
              strokeWidth={isLast ? 2.2 : 1.4}
              markerEnd={isLast ? "url(#fb-state-arr-active)" : "url(#fb-state-arr)"}
            />
            <rect
              x={lx - Math.min(40, Math.max(20, tr.event.length * 3.1 + 6))}
              y={ly - 7}
              width={Math.min(80, Math.max(40, tr.event.length * 6.2 + 12))}
              height={14}
              rx={4}
              fill="#FFFFFF"
              stroke={isLast ? "#7C3AED" : "#CBD5E1"}
              strokeWidth="0.9"
            />
            <text
              x={lx}
              y={ly + 3}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight={isLast ? "700" : "600"}
              fill={isLast ? "#5B21B6" : "#475569"}
            >
              {tr.event.slice(0, 14)}
            </text>
          </g>
        );
      })}

      {/* States */}
      {data.states.map((s) => {
        const p = posById.get(s.id)!;
        const st = STATE_STYLE[s.kind];
        const active = s.id === activeStateId;
        return (
          <g
            key={s.id}
            style={{ cursor: "pointer" }}
            onClick={(e) => {
              e.stopPropagation();
              onSelectState(s.id);
            }}
          >
            {active && (
              <rect
                x={p.x - boxW / 2 - 4}
                y={p.y - boxH / 2 - 4}
                width={boxW + 8}
                height={boxH + 8}
                rx={12}
                fill={`${data.accentColor || "#7C3AED"}22`}
                stroke={data.accentColor || "#7C3AED"}
                strokeWidth="1.5"
              />
            )}
            <rect
              x={p.x - boxW / 2}
              y={p.y - boxH / 2}
              width={boxW}
              height={boxH}
              rx={s.kind === "terminal" ? 16 : 8}
              fill={st.fill}
              stroke={active ? data.accentColor || "#7C3AED" : st.stroke}
              strokeWidth={active ? 2 : 1.4}
            />
            {s.kind === "terminal" && (
              <rect
                x={p.x - boxW / 2 + 3}
                y={p.y - boxH / 2 + 3}
                width={boxW - 6}
                height={boxH - 6}
                rx={13}
                fill="none"
                stroke={st.stroke}
                strokeWidth="1"
              />
            )}
            {s.kind === "initial" && (
              <circle cx={p.x - boxW / 2 + 10} cy={p.y} r="3.5" fill={st.stroke} />
            )}
            <text
              x={p.x + (s.kind === "initial" ? 4 : 0)}
              y={p.y + 4}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill={st.text}
            >
              {s.label.slice(0, 12)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function StateDiagramNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as StateDiagramNodeRFData;

  const d = model.data;
  const initialId = useMemo(
    () => d.states.find((s) => s.kind === "initial")?.id ?? d.states[0]?.id ?? "",
    [d.states],
  );

  const [history, setHistory] = useState<Array<{ stateId: string; transitionId: string | null }>>([
    { stateId: initialId, transitionId: null },
  ]);
  const [histIdx, setHistIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!d.states.some((s) => s.id === history[histIdx]?.stateId)) {
      setHistory([{ stateId: initialId, transitionId: null }]);
      setHistIdx(0);
    }
  }, [d.states, history, histIdx, initialId]);

  const currentEntry = history[histIdx] ?? { stateId: initialId, transitionId: null };
  const activeState = d.states.find((s) => s.id === currentEntry.stateId) ?? d.states[0];
  const outgoing = d.transitions.filter((t) => t.from === activeState?.id);

  const takeTransition = (trId: string) => {
    const tr = d.transitions.find((t) => t.id === trId);
    if (!tr) return;
    const nextSlice = history.slice(0, histIdx + 1);
    setHistory([...nextSlice, { stateId: tr.to, transitionId: tr.id }]);
    setHistIdx(nextSlice.length);
  };

  useEffect(() => {
    if (!isPlaying) return;
    if (outgoing.length === 0 || history.length > 24) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      if (outgoing.length === 0) {
        setIsPlaying(false);
        return;
      }
      takeTransition(outgoing[0].id);
    }, 1200);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeState?.id, outgoing.length, history.length]);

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
    navigator.clipboard?.writeText(formatStateMermaid(d)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const accent = d.accentColor || "#7C3AED";
  const canNext = histIdx < history.length - 1 || outgoing.length > 0;

  return (
    <div
      className={`fb-node-card fb-state-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: accent }}
      data-testid={`diagram-state-${model.id}`}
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
              STATE · {d.states.length} STATES
            </span>
            {d.entityName && <span className="fb-corr-pill">{d.entityName}</span>}
          </div>
          <EditableText
            value={d.title}
            placeholder="State machine title"
            locked={effectiveLocked}
            style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-primary)", padding: 0, lineHeight: 1.3 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || d.title })}
            onCompositionChange={onCompositionChange}
          />
        </div>
      </div>

      <DiagramStepperBar
        stepIndex={histIdx}
        totalSteps={Math.max(history.length, outgoing.length > 0 ? histIdx + 2 : history.length)}
        isPlaying={isPlaying}
        onPrev={() => {
          setIsPlaying(false);
          setHistIdx((i) => Math.max(0, i - 1));
        }}
        onTogglePlay={() => {
          if (!isPlaying && outgoing.length === 0) {
            setHistory([{ stateId: initialId, transitionId: null }]);
            setHistIdx(0);
          }
          setIsPlaying((v) => !v);
        }}
        onNext={() => {
          setIsPlaying(false);
          if (histIdx < history.length - 1) setHistIdx((i) => i + 1);
          else if (canNext && outgoing[0]) takeTransition(outgoing[0].id);
        }}
        onReset={() => {
          setIsPlaying(false);
          setHistory([{ stateId: initialId, transitionId: null }]);
          setHistIdx(0);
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
            title="Copy Mermaid stateDiagram-v2"
            data-testid={`state-copy-${model.id}`}
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            <span>{copied ? "Copied" : "MMD"}</span>
          </button>
        }
        testIdPrefix={`state-${model.id}`}
      />

      <div className="fb-diagram-stage nodrag nopan nowheel">
        <StateSvg
          data={d}
          activeStateId={activeState?.id ?? ""}
          lastTransitionId={currentEntry.transitionId}
          onSelectState={(stateId) => {
            setIsPlaying(false);
            const nextSlice = history.slice(0, histIdx + 1);
            setHistory([...nextSlice, { stateId, transitionId: null }]);
            setHistIdx(nextSlice.length);
          }}
        />
      </div>

      <div className="fb-state-footer nodrag nopan">
        <span className="fb-state-active-label" data-testid={`state-active-${model.id}`}>
          State: <strong>{activeState?.label ?? "—"}</strong>
        </span>
        <div className="fb-state-chips">
          {outgoing.length === 0 ? (
            <span className="fb-formal-empty">Terminal state</span>
          ) : (
            outgoing.map((tr) => {
              const target = d.states.find((s) => s.id === tr.to);
              return (
                <button
                  key={tr.id}
                  type="button"
                  className="fb-state-chip"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPlaying(false);
                    takeTransition(tr.id);
                  }}
                  title={[tr.guard ? `Guard: ${tr.guard}` : null, tr.recovery ? `Recovery: ${tr.recovery}` : null]
                    .filter(Boolean)
                    .join(" · ") || tr.event}
                  data-testid={`state-tr-${tr.id}`}
                >
                  <span>{tr.event}</span>
                  <ArrowRight size={10} />
                  <span>{target?.label ?? tr.to}</span>
                </button>
              );
            })
          )}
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
            data-testid="state-expand-modal"
          >
            <div className="fb-formal-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-html-eyebrow" style={{ color: accent }}>
                    INTERACTIVE STATE MACHINE {d.entityName ? `· ${d.entityName}` : ""}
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
              <div className="fb-formal-modal-body">
                <StateSvg
                  data={d}
                  activeStateId={activeState?.id ?? ""}
                  lastTransitionId={currentEntry.transitionId}
                  onSelectState={(stateId) => {
                    const nextSlice = history.slice(0, histIdx + 1);
                    setHistory([...nextSlice, { stateId, transitionId: null }]);
                    setHistIdx(nextSlice.length);
                  }}
                  height={300}
                />
                <div className="fb-state-footer" style={{ borderTop: "1px solid #E2E8F0", paddingTop: 10 }}>
                  <span className="fb-state-active-label">
                    Active state: <strong>{activeState?.label ?? "—"}</strong>
                  </span>
                  <div className="fb-state-chips">
                    {outgoing.map((tr) => {
                      const target = d.states.find((s) => s.id === tr.to);
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          className="fb-state-chip"
                          onClick={() => takeTransition(tr.id)}
                        >
                          <span>{tr.event}</span>
                          <ArrowRight size={10} />
                          <span>{target?.label ?? tr.to}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
