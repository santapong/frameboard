import { ArrowLeftRight, Sparkles, Trash2, Wand2 } from "lucide-react";
import {
  ARROWHEAD_OPTIONS,
  EDGE_COLORS,
  EDGE_ROUTING_OPTIONS,
  EDGE_STYLE_PRESETS,
  resolveEdgeStrokeStyle,
} from "../../../shared/arrowStyles.js";
import type { ArrowHead, ConnectorEdge, EdgeRouting, EdgeStrokeStyle } from "../../../shared/schema.js";

interface EdgeStyleBarProps {
  edge: ConnectorEdge;
  onUpdate: (patch: Partial<Omit<ConnectorEdge, "id" | "source" | "target">>) => void;
  onAutoRoute?: () => void;
  onReverse: () => void;
  onDelete: () => void;
  onInsertMid: () => void;
}

/**
 * Compact Miro-style floating arrow toolbar shown when any connector is selected.
 * Keeps one-click presets, routing, start/end arrowheads, stroke style, color,
 * thickness, animation, smart auto-route, and mid-edge `+` split right at the user's fingertips.
 */
export function EdgeStyleBar({
  edge,
  onUpdate,
  onAutoRoute,
  onReverse,
  onDelete,
  onInsertMid,
}: EdgeStyleBarProps) {
  const strokeStyle = resolveEdgeStrokeStyle(edge);
  const currentColor = (edge.color || "#475569").toUpperCase();

  return (
    <div className="floating-edge-bar" data-testid="floating-edge-bar">
      <div className="edge-bar-row">
        {EDGE_STYLE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className="edge-preset-chip"
            onClick={() => onUpdate(preset.patch)}
            title={`Apply "${preset.label}" style`}
            data-testid={`edge-preset-${preset.id}`}
          >
            <span
              className="edge-preset-dot"
              style={{ background: preset.patch.color || "#475569" }}
            />
            {preset.label}
          </button>
        ))}
      </div>
      <div className="edge-bar-row">
        <select
          className="edge-mini-select"
          value={edge.style}
          onChange={(e) => onUpdate({ style: e.target.value as EdgeRouting })}
          title="Line routing"
          data-testid="edge-routing-select"
        >
          {EDGE_ROUTING_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        <select
          className="edge-mini-select"
          value={edge.arrowStart || "none"}
          onChange={(e) => onUpdate({ arrowStart: e.target.value as ArrowHead })}
          title="Start arrowhead"
          data-testid="edge-start-select"
        >
          {ARROWHEAD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              Start: {o.label}
            </option>
          ))}
        </select>

        <select
          className="edge-mini-select"
          value={edge.arrowEnd}
          onChange={(e) => onUpdate({ arrowEnd: e.target.value as ArrowHead })}
          title="End arrowhead"
          data-testid="edge-end-select"
        >
          {ARROWHEAD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              End: {o.label}
            </option>
          ))}
        </select>

        <select
          className="edge-mini-select"
          value={strokeStyle}
          onChange={(e) => {
            const next = e.target.value as EdgeStrokeStyle;
            onUpdate({ strokeStyle: next, dashed: next === "dashed" });
          }}
          title="Stroke pattern"
        >
          <option value="solid">Solid</option>
          <option value="dashed">Dashed</option>
          <option value="dotted">Dotted</option>
        </select>

        <select
          className="edge-mini-select"
          value={String(edge.strokeWidth ?? 2)}
          onChange={(e) => onUpdate({ strokeWidth: Number(e.target.value) })}
          title="Line thickness"
        >
          <option value="1.5">Thin</option>
          <option value="2">Med</option>
          <option value="3">Thick</option>
        </select>

        <div className="edge-color-row">
          {EDGE_COLORS.map((c) => (
            <button
              key={c.hex}
              type="button"
              className={`edge-color-dot ${currentColor === c.hex ? "active" : ""}`}
              style={{ background: c.hex }}
              title={c.name}
              onClick={() => onUpdate({ color: c.hex })}
            />
          ))}
        </div>

        <button
          type="button"
          className={`btn btn-sm ${edge.animated ? "btn-primary" : ""}`}
          style={{ padding: "3px 7px", fontSize: 11 }}
          onClick={() => onUpdate({ animated: !edge.animated })}
          title="Toggle animated flow"
          data-testid="edge-animate-btn"
        >
          <Sparkles size={12} /> Flow
        </button>

        {onAutoRoute && (
          <button
            type="button"
            className="btn btn-sm"
            style={{ padding: "3px 7px", fontSize: 11 }}
            onClick={onAutoRoute}
            title="Auto-pick unobstructed ports & smart route around cards"
            data-testid="edge-auto-route-btn"
          >
            <Wand2 size={11} /> Auto
          </button>
        )}

        <button
          type="button"
          className="btn btn-sm"
          style={{ padding: "3px 7px", fontSize: 11 }}
          onClick={onInsertMid}
          title="Insert block in middle of arrow"
        >
          + Split
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onReverse}
          title="Reverse direction"
        >
          <ArrowLeftRight size={13} />
        </button>
        <button
          type="button"
          className="btn btn-danger btn-icon"
          onClick={onDelete}
          title="Delete connector"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}
