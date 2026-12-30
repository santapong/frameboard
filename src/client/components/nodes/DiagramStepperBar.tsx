import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Maximize2, Pause, Play, RotateCcw } from "lucide-react";

interface DiagramStepperBarProps {
  stepIndex: number;
  totalSteps: number;
  isPlaying: boolean;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onReset: () => void;
  onExpand?: () => void;
  extraRight?: ReactNode;
  testIdPrefix: string;
}

/**
 * Shared playback & step bar for `diagram.sequence` and `diagram.state`.
 * Always remains interactive in locked / `?view=readonly` mode.
 */
export function DiagramStepperBar({
  stepIndex,
  totalSteps,
  isPlaying,
  onPrev,
  onTogglePlay,
  onNext,
  onReset,
  onExpand,
  extraRight,
  testIdPrefix,
}: DiagramStepperBarProps) {
  const safeTotal = Math.max(1, totalSteps);
  const displayStep = Math.min(safeTotal, Math.max(1, stepIndex + 1));

  return (
    <div className="fb-stepper-bar nodrag nopan">
      <div className="fb-stepper-group">
        <button
          type="button"
          className="fb-html-btn"
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
          disabled={stepIndex <= 0}
          title="Previous step"
          data-testid={`${testIdPrefix}-prev`}
        >
          <ChevronLeft size={11} />
        </button>
        <button
          type="button"
          className={`fb-html-btn ${isPlaying ? "is-active" : "is-play"}`}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay();
          }}
          title={isPlaying ? "Pause walkthrough" : "Play step-by-step"}
          data-testid={`${testIdPrefix}-play`}
        >
          {isPlaying ? <Pause size={11} /> : <Play size={11} />}
          <span>{isPlaying ? "Pause" : "Play"}</span>
        </button>
        <button
          type="button"
          className="fb-html-btn"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          disabled={stepIndex >= safeTotal - 1}
          title="Next step"
          data-testid={`${testIdPrefix}-next`}
        >
          <ChevronRight size={11} />
        </button>
        <button
          type="button"
          className="fb-html-btn"
          onClick={(e) => {
            e.stopPropagation();
            onReset();
          }}
          title="Reset to start"
          data-testid={`${testIdPrefix}-reset`}
        >
          <RotateCcw size={11} />
        </button>
        <span className="fb-stepper-count" data-testid={`${testIdPrefix}-step`}>
          {displayStep} / {safeTotal}
        </span>
      </div>
      <div className="fb-stepper-group">
        {extraRight}
        {onExpand && (
          <button
            type="button"
            className="fb-html-btn"
            onClick={(e) => {
              e.stopPropagation();
              onExpand();
            }}
            title="Expand diagram"
            data-testid={`${testIdPrefix}-expand`}
          >
            <Maximize2 size={11} />
          </button>
        )}
      </div>
    </div>
  );
}
