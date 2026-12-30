import { useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import type { PortId } from "../../../shared/schema.js";

export interface BranchHandlers {
  onOpenPicker: (nodeId: string, side: PortId, anchor: { x: number; y: number }) => void;
  onStartWireDrag: (nodeId: string, side: PortId, startClientX: number, startClientY: number) => void;
}

interface GhostBranchButtonsProps {
  nodeId: string;
  locked: boolean;
  connectedSides?: PortId[];
  onBranch?: (nodeId: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
}

const SIDES: Array<{ side: PortId; cls: string; label: string }> = [
  { side: "top", cls: "ghost-top", label: "Click to add/connect or drag to wire (top)" },
  { side: "right", cls: "ghost-right", label: "Click to add/connect or drag to wire (right · Tab)" },
  { side: "bottom", cls: "ghost-bottom", label: "Click to add/connect or drag to wire (bottom)" },
  { side: "left", cls: "ghost-left", label: "Click to add/connect or drag to wire (left)" },
];

/**
 * Smart `+` Ghost Connectors:
 * - Click `+`: opens Quick Add / Connect-to-Existing picker (or falls back to quick branch).
 * - Drag `+`: pulls a live rubber-band wire to any other block (or drop on empty canvas to spawn).
 */
export function GhostBranchButtons({
  nodeId,
  locked,
  connectedSides,
  onBranch,
  branchHandlers,
}: GhostBranchButtonsProps) {
  const dragStateRef = useRef<{ moved: boolean; side: PortId; sx: number; sy: number } | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
      dragStateRef.current = null;
    };
  }, []);

  if (locked || (!onBranch && !branchHandlers)) return null;

  return (
    <>
      {SIDES.map(({ side, cls, label }) => {
        const occupied = Boolean(connectedSides?.includes(side));
        return (
        <button
          key={side}
          type="button"
          className={`ghost-branch-btn nodrag nopan ${cls} ${occupied ? "is-occupied" : ""}`}
          title={label}
          aria-label={label}
          data-testid={`ghost-${side}-${nodeId}`}
          onPointerDown={(e) => {
            if (e.button !== 0 || !branchHandlers) return;
            e.stopPropagation();
            cleanupRef.current?.();
            const sx = e.clientX;
            const sy = e.clientY;
            dragStateRef.current = { moved: false, side, sx, sy };

            const detach = () => {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
              window.removeEventListener("pointercancel", onCancel);
              window.removeEventListener("blur", onCancel);
              if (cleanupRef.current === detach) cleanupRef.current = null;
            };
            const onMove = (ev: PointerEvent) => {
              const st = dragStateRef.current;
              if (!st) return;
              const dist = Math.hypot(ev.clientX - st.sx, ev.clientY - st.sy);
              if (!st.moved && dist > 6) {
                st.moved = true;
                branchHandlers.onStartWireDrag(nodeId, side, sx, sy);
              }
            };
            const onUp = (ev: PointerEvent) => {
              detach();
              const st = dragStateRef.current;
              dragStateRef.current = null;
              if (st && !st.moved) {
                branchHandlers.onOpenPicker(nodeId, side, { x: ev.clientX, y: ev.clientY });
              }
            };
            const onCancel = () => {
              detach();
              dragStateRef.current = null;
            };
            cleanupRef.current = detach;
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
            window.addEventListener("pointercancel", onCancel);
            window.addEventListener("blur", onCancel);
          }}
          onClick={(e) => {
            e.stopPropagation();
            // Fallback when only legacy onBranch handler is wired.
            if (!branchHandlers && onBranch) {
              onBranch(nodeId, side);
            }
          }}
        >
          <Plus size={11} strokeWidth={2.6} />
        </button>
        );
      })}
    </>
  );
}
