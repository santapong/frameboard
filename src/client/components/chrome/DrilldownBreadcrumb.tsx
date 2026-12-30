import { ArrowLeft, ChevronRight, Layers, X } from "lucide-react";

export interface DrillCrumb {
  fromFrameId?: string;
  fromFrameTitle: string;
  fromNodeId: string;
  fromNodeTitle: string;
  toFrameId: string;
  toFrameTitle: string;
}

interface DrilldownBreadcrumbProps {
  stack: DrillCrumb[];
  onBack: () => void;
  onJumpToCrumb: (index: number) => void;
  onDismiss: () => void;
}

/**
 * Floating C4 Drill-Down breadcrumb navigation bar displayed whenever the user
 * zooms into a linked detail frame (`Alt+←` pops back to the calling node/frame).
 */
export function DrilldownBreadcrumb({
  stack,
  onBack,
  onJumpToCrumb,
  onDismiss,
}: DrilldownBreadcrumbProps) {
  if (stack.length === 0) return null;
  const active = stack[stack.length - 1]!;

  return (
    <div
      className="drill-breadcrumb-bar"
      data-testid="drill-breadcrumb-bar"
      role="navigation"
      aria-label="C4 drill-down breadcrumb"
    >
      <button
        type="button"
        className="btn btn-sm drill-back-btn"
        onClick={onBack}
        title="Back to parent frame (Alt+←)"
        data-testid="drill-back-btn"
      >
        <ArrowLeft size={13} />
        <span>Back</span>
        <kbd className="drill-kbd">Alt+←</kbd>
      </button>

      <div className="drill-crumb-trail">
        <Layers size={12} style={{ color: "var(--accent)", flexShrink: 0 }} />
        {stack.map((c, idx) => (
          <span key={`${c.fromNodeId}-${c.toFrameId}`} className="drill-crumb-seg">
            <button
              type="button"
              className="drill-crumb-link"
              onClick={() => onJumpToCrumb(idx)}
              title={`Return to ${c.fromFrameTitle} (${c.fromNodeTitle})`}
            >
              {c.fromFrameTitle}
            </button>
            <ChevronRight size={11} style={{ color: "var(--ink-muted)", flexShrink: 0 }} />
            <span className="drill-crumb-node">{c.fromNodeTitle}</span>
            <ChevronRight size={11} style={{ color: "var(--ink-muted)", flexShrink: 0 }} />
          </span>
        ))}
        <span className="drill-crumb-current" title={active.toFrameTitle}>
          {active.toFrameTitle}
        </span>
      </div>

      <button
        type="button"
        className="btn btn-ghost btn-icon"
        style={{ width: 22, height: 22, flexShrink: 0 }}
        onClick={onDismiss}
        title="Hide breadcrumb bar"
      >
        <X size={13} />
      </button>
    </div>
  );
}
