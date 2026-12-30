import { Bot, Globe, User } from "lucide-react";
import type { RemotePeer } from "../../hooks/usePresence.js";

interface PresenceBarProps {
  peers: RemotePeer[];
  selfPeerId: string;
  onJumpToPeer: (peer: RemotePeer) => void;
}

/**
 * Compact Miro-style presence avatar strip in the topbar.
 * Shows active humans, MCP focus beacons, and browser-use agents.
 */
export function PresenceBar({ peers, selfPeerId, onJumpToPeer }: PresenceBarProps) {
  if (peers.length === 0) return null;
  const shown = peers.slice(0, 5);
  const overflow = peers.length - shown.length;

  return (
    <div className="presence-bar" data-testid="presence-bar" aria-label="Active collaborators">
      {shown.map((p) => {
        const isSelf = p.peerId === selfPeerId;
        const Icon = p.kind === "mcp" ? Bot : p.kind === "browser" ? Globe : User;
        const tip = [
          `${p.actor}${isSelf ? " (you)" : ""}`,
          p.kind === "mcp" ? "MCP Agent" : p.kind === "browser" ? "Browser Agent" : "Human",
          p.activity || null,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <button
            key={p.peerId}
            type="button"
            className={`presence-pill ${p.kind}`}
            style={{ borderColor: p.color, background: `${p.color}14`, color: p.color }}
            title={tip}
            onClick={() => onJumpToPeer(p)}
            data-testid={`presence-peer-${p.actor}`}
          >
            <Icon size={11} />
            <span className="presence-name">{isSelf ? p.actor : p.actor}</span>
          </button>
        );
      })}
      {overflow > 0 && <span className="presence-more">+{overflow}</span>}
    </div>
  );
}
