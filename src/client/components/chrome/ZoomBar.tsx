import { useReactFlow, useViewport } from "@xyflow/react";
import { HelpCircle, Map as MapIcon, Maximize2, Minus, Plus } from "lucide-react";

interface ZoomBarProps {
  showMiniMap: boolean;
  onToggleMiniMap: () => void;
  onOpenShortcuts: () => void;
}

export function ZoomBar({
  showMiniMap,
  onToggleMiniMap,
  onOpenShortcuts,
}: ZoomBarProps) {
  const { zoom } = useViewport();
  const rf = useReactFlow();
  const pct = Math.round(zoom * 100);

  return (
    <div className="zoom-pill" data-testid="zoom-pill">
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => void rf.zoomOut({ duration: 150 })}
        title="Zoom out"
      >
        <Minus size={14} />
      </button>
      <button
        type="button"
        className="zoom-pct-btn"
        onClick={() => void rf.zoomTo(1, { duration: 180 })}
        title="Reset zoom to 100%"
        data-testid="zoom-pct"
      >
        {pct}%
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => void rf.zoomIn({ duration: 150 })}
        title="Zoom in"
      >
        <Plus size={14} />
      </button>
      <div className="tool-rail-divider" style={{ width: 1, height: 18, margin: "0 2px" }} />
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => void rf.fitView({ padding: 0.14, duration: 220 })}
        title="Fit board to view"
      >
        <Maximize2 size={13} />
      </button>
      <button
        type="button"
        className={`btn btn-ghost btn-icon ${showMiniMap ? "zoom-btn-active" : ""}`}
        onClick={onToggleMiniMap}
        title={showMiniMap ? "Hide MiniMap" : "Show MiniMap"}
      >
        <MapIcon size={14} />
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={onOpenShortcuts}
        title="Keyboard shortcuts (?)"
        data-testid="open-shortcuts-btn"
      >
        <HelpCircle size={14} />
      </button>
    </div>
  );
}
