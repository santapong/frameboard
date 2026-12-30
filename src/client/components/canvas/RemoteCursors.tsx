import { useViewport } from "@xyflow/react";
import { Globe, MousePointer2 } from "lucide-react";
import type { RemotePeer } from "../../hooks/usePresence.js";

/**
 * Renders live world-space cursors for human and browser-use peers ONLY.
 * (MCP agents intentionally show frame focus beacons instead of fake cursors.)
 */
export function RemoteCursors({ peers }: { peers: RemotePeer[] }) {
  const { x: vx, y: vy, zoom } = useViewport();
  const withCursor = peers.filter((p) => p.kind !== "mcp" && p.cursor !== null);
  if (withCursor.length === 0) return null;

  return (
    <div className="remote-cursors-layer" aria-hidden="true">
      {withCursor.map((p) => {
        const sx = p.cursor!.x * zoom + vx;
        const sy = p.cursor!.y * zoom + vy;
        return (
          <div
            key={p.peerId}
            className="remote-cursor"
            style={{ transform: `translate3d(${sx}px, ${sy}px, 0)` }}
          >
            <MousePointer2
              size={16}
              fill={p.color}
              color="#FFFFFF"
              strokeWidth={1.6}
            />
            <span className="remote-cursor-tag" style={{ background: p.color }}>
              {p.kind === "browser" && <Globe size={10} />}
              {p.actor}
            </span>
          </div>
        );
      })}
    </div>
  );
}
