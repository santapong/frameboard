import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Code2, Maximize2, Pause, Play, RotateCcw, Shield, X } from "lucide-react";
import {
  buildSandboxedSrcDoc,
  HTML_WIDGET_PRESETS,
  getHtmlWidgetPreset,
} from "../../../shared/htmlWidgetPresets.js";
import type { HtmlWidgetNode as HtmlWidgetNodeModel, PortId } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface HtmlWidgetNodeRFData extends Record<string, unknown> {
  model: HtmlWidgetNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<HtmlWidgetNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

/**
 * Interactive Playable HTML Box (`html.widget`):
 * - Strictly sandboxed via `<iframe sandbox="allow-scripts" referrerPolicy="no-referrer">`
 *   plus injected CSP (`default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: https:; font-src data:;`).
 * - NEVER enables `allow-same-origin`, `allow-top-navigation`, `allow-popups`, `allow-modals`, or `allow-forms`.
 * - Resting state disables iframe pointer events so dragging/panning stays effortless;
 *   clicking Play unlocks full interactivity inline or in the spacious Expand modal.
 */
export function HtmlWidgetNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as HtmlWidgetNodeRFData;

  const [isPlaying, setIsPlaying] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [codeDraft, setCodeDraft] = useState(model.data.html);

  useEffect(() => {
    setCodeDraft(model.data.html);
  }, [model.data.html]);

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

  const accent = model.data.accentColor || "#2563EB";
  const srcDoc = useMemo(() => buildSandboxedSrcDoc(model.data.html), [model.data.html]);
  const presetMeta = getHtmlWidgetPreset(model.data.preset);

  const commitCode = () => {
    onUpdateNode(model.id, { html: codeDraft });
    setEditingCode(false);
    setRunKey((k) => k + 1);
  };

  return (
    <div
      className={`fb-node-card fb-html-card ${selected ? "selected" : ""} ${isPlaying ? "is-playing" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: isPlaying ? "#2563EB" : accent }}
      data-testid={`html-widget-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={260}
        minHeight={210}
        lineStyle={{ borderColor: "#2563EB" }}
      />

      {/* Header */}
      <div className="fb-html-header">
        <div className="fb-html-title-col">
          <div className="fb-html-eyebrow" style={{ color: accent }}>
            <Shield size={10} />
            <span>HTML · {model.data.preset ? presetMeta.badge : "SANDBOX"}</span>
          </div>
          <EditableText
            value={model.data.title}
            placeholder="Interactive HTML title"
            locked={effectiveLocked}
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: "var(--ink-primary)",
              lineHeight: 1.3,
              padding: 0,
            }}
            onCommit={(title) =>
              onUpdateNode(model.id, { title: title.trim() || model.data.title })
            }
            onCompositionChange={onCompositionChange}
          />
        </div>

        <div className="fb-html-controls nodrag nopan">
          <button
            type="button"
            className={`fb-html-btn ${isPlaying ? "is-active" : "is-play"}`}
            onClick={(e) => {
              e.stopPropagation();
              setEditingCode(false);
              setIsPlaying((v) => !v);
            }}
            title={isPlaying ? "Pause interaction (allows dragging)" : "Play / interact inside HTML"}
            data-testid={`html-play-${model.id}`}
          >
            {isPlaying ? <Pause size={11} /> : <Play size={11} />}
            <span>{isPlaying ? "Pause" : "Play"}</span>
          </button>
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              setRunKey((k) => k + 1);
            }}
            title="Replay / reset widget state"
            data-testid={`html-replay-${model.id}`}
          >
            <RotateCcw size={11} />
          </button>
          {!effectiveLocked && (
            <button
              type="button"
              className={`fb-html-btn ${editingCode ? "is-active" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setIsPlaying(false);
                setEditingCode((v) => !v);
              }}
              title="Edit HTML / CSS / JS source"
              data-testid={`html-code-${model.id}`}
            >
              <Code2 size={11} />
            </button>
          )}
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded(true);
            }}
            title="Expand interactive stage"
            data-testid={`html-expand-${model.id}`}
          >
            <Maximize2 size={11} />
          </button>
        </div>
      </div>

      {(model.data.description || (selected && !effectiveLocked)) && (
        <div className="fb-html-desc">
          <EditableText
            value={model.data.description ?? ""}
            placeholder="Describe what this interactive box demonstrates…"
            locked={effectiveLocked}
            style={{ fontSize: 10.5, color: "var(--ink-muted)", padding: 0, lineHeight: 1.35 }}
            onCommit={(description) =>
              onUpdateNode(model.id, { description: description.trim() || undefined })
            }
            onCompositionChange={onCompositionChange}
          />
        </div>
      )}

      {/* Stage or Inline Editor */}
      <div className={`fb-html-stage ${isPlaying || editingCode ? "nodrag nopan nowheel" : ""}`}>
        {editingCode ? (
          <div className="fb-html-editor nodrag nopan nowheel">
            <div className="fb-html-editor-bar">
              <select
                className="fb-html-preset-select"
                value={model.data.preset ?? "blank"}
                onChange={(e) => {
                  const preset = getHtmlWidgetPreset(e.target.value);
                  setCodeDraft(preset.html);
                  onUpdateNode(model.id, {
                    preset: preset.id,
                    title: preset.label,
                    description: preset.description,
                    html: preset.html,
                  });
                  setRunKey((k) => k + 1);
                }}
                aria-label="Load interactive HTML preset"
              >
                {HTML_WIDGET_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    Preset: {p.label} ({p.badge})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ padding: "2px 8px", fontSize: 11 }}
                onClick={commitCode}
                data-testid={`html-apply-${model.id}`}
              >
                Apply &amp; Preview
              </button>
            </div>
            <textarea
              className="fb-html-textarea"
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value)}
              spellCheck={false}
              aria-label="HTML source code"
              data-testid={`html-textarea-${model.id}`}
            />
          </div>
        ) : (
          <>
            <iframe
              key={`${runKey}-${model.data.html.length}`}
              title={model.data.title}
              srcDoc={srcDoc}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              className={`fb-html-iframe ${isPlaying ? "is-playing" : ""}`}
              data-testid={`html-iframe-${model.id}`}
            />
            {!isPlaying && (
              <div
                className="fb-html-play-veil"
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  setIsPlaying(true);
                }}
              >
                <button
                  type="button"
                  className="fb-html-veil-btn nodrag nopan"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPlaying(true);
                  }}
                >
                  <Play size={11} /> Click Play to interact
                </button>
              </div>
            )}
          </>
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
            aria-label={model.data.title}
            data-testid="html-expand-modal"
          >
            <div className="fb-html-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-html-eyebrow" style={{ color: accent }}>
                    <Shield size={11} />
                    <span>SANDBOXED INTERACTIVE HTML · {presetMeta.astrolabRef}</span>
                  </div>
                  <strong style={{ fontSize: 15, color: "#0F172A" }}>{model.data.title}</strong>
                  {model.data.description && (
                    <div style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}>
                      {model.data.description}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setRunKey((k) => k + 1)}
                  >
                    <RotateCcw size={13} /> Replay
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => setExpanded(false)}
                    title="Close (Esc)"
                    style={{ width: 32, height: 32 }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className={`fb-html-modal-body ${!effectiveLocked ? "with-editor" : ""}`}>
                <iframe
                  key={`modal-${runKey}-${model.data.html.length}`}
                  title={`${model.data.title} (expanded)`}
                  srcDoc={srcDoc}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  className="fb-html-modal-iframe"
                  data-testid="html-expand-iframe"
                />
                {!effectiveLocked && (
                  <div className="fb-html-modal-editor">
                    <div className="fb-html-editor-bar">
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>
                        HTML / CSS / JS Source
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: "3px 10px", fontSize: 11.5 }}
                        onClick={commitCode}
                      >
                        Apply &amp; Run
                      </button>
                    </div>
                    <textarea
                      className="fb-html-textarea"
                      value={codeDraft}
                      onChange={(e) => setCodeDraft(e.target.value)}
                      spellCheck={false}
                      aria-label="Expanded HTML source editor"
                    />
                    <div className="fb-html-sec-note">
                      Isolated iframe (<code>sandbox="allow-scripts"</code> · no parent DOM, cookies, or API access).
                    </div>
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
