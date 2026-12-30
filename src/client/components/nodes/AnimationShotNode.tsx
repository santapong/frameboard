import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { Film, Maximize2, Pause, Play, Upload, Volume2, VolumeX, X } from "lucide-react";
import type {
  AnimationShotNode as AnimationShotNodeModel,
  AnimationShotStatus,
  PortId,
} from "../../../shared/schema.js";
import { fileToMediaPayload } from "../chrome/EmojiMediaPopover.js";
import { EditableText } from "../../ime/EditableText.js";
import { GhostBranchButtons, type BranchHandlers } from "./GhostBranchButtons.js";

export interface AnimationShotNodeRFData extends Record<string, unknown> {
  model: AnimationShotNodeModel;
  effectiveLocked: boolean;
  connectedSides?: PortId[];
  isPulsing?: boolean;
  onUpdateNode: (id: string, patch: Partial<AnimationShotNodeModel["data"]>) => void;
  onBranch?: (id: string, side: PortId) => void;
  branchHandlers?: BranchHandlers;
  onCompositionChange: (composing: boolean) => void;
}

const SHOT_STATUS_ORDER: AnimationShotStatus[] = [
  "idea",
  "board",
  "animatic",
  "rendered",
  "approved",
];

const SHOT_STATUS_STYLE: Record<AnimationShotStatus, { bg: string; fg: string; border: string }> = {
  idea: { bg: "#F1F5F9", fg: "#475569", border: "#CBD5E1" },
  board: { bg: "#FEF3C7", fg: "#92400E", border: "#FCD34D" },
  animatic: { bg: "#DBEAFE", fg: "#1D4ED8", border: "#93C5FD" },
  rendered: { bg: "#EDE9FE", fg: "#5B21B6", border: "#C4B5FD" },
  approved: { bg: "#D1FAE5", fg: "#065F46", border: "#6EE7B7" },
};

const ASPECT_CSS: Record<AnimationShotNodeModel["data"]["aspectRatio"], string> = {
  "16:9": "16 / 9",
  "9:16": "9 / 16",
  "1:1": "1 / 1",
  "4:3": "4 / 3",
};

export function AnimationShotNodeComponent({ data, selected }: NodeProps) {
  const {
    model,
    effectiveLocked,
    connectedSides,
    isPulsing,
    onUpdateNode,
    onBranch,
    branchHandlers,
    onCompositionChange,
  } = data as unknown as AnimationShotNodeRFData;

  const d = model.data;
  const st = SHOT_STATUS_STYLE[d.status];
  const [expanded, setExpanded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Beat timer playback when no videoSrc is attached
  useEffect(() => {
    if (d.videoSrc || !isPlaying) return;
    const durationMs = Math.max(200, d.durationSec * 1000);
    const start = performance.now() - progress * durationMs;
    let raf = 0;
    const tick = (now: number) => {
      const p = (now - start) / durationMs;
      if (p >= 1) {
        setProgress(0);
        setIsPlaying(false);
        return;
      }
      setProgress(Math.max(0, p));
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, d.videoSrc, d.durationSec]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
    if (isPlaying) {
      v.play().catch(() => setIsPlaying(false));
    } else {
      v.pause();
    }
  }, [isPlaying, muted, d.videoSrc]);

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

  const cycleStatus = () => {
    if (effectiveLocked) return;
    const idx = SHOT_STATUS_ORDER.indexOf(d.status);
    onUpdateNode(model.id, { status: SHOT_STATUS_ORDER[(idx + 1) % SHOT_STATUS_ORDER.length] });
  };

  const handleUploadPoster = async (file: File | undefined) => {
    if (!file || effectiveLocked) return;
    try {
      const payload = await fileToMediaPayload(file);
      onUpdateNode(model.id, { posterSrc: payload.src });
    } catch {
      // Ignored; invalid image fails schema/reader silently
    }
  };

  const elapsedSec = (progress * d.durationSec).toFixed(1);

  return (
    <div
      className={`fb-node-card fb-shot-card ${selected ? "selected" : ""} ${isPulsing ? "fb-node-pulse" : ""}`}
      style={{ borderTopColor: st.fg }}
      data-testid={`animation-shot-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={280}
        minHeight={260}
        lineStyle={{ borderColor: st.fg }}
      />

      <div className="fb-formal-header">
        <div className="fb-formal-title-col">
          <div className="fb-formal-meta-row">
            <span className="fb-adr-num">{d.shotCode}</span>
            <span className="fb-corr-pill">{d.durationSec.toFixed(1)}s · {d.fps}fps · {d.aspectRatio}</span>
            <button
              type="button"
              className="fb-status-pill nodrag nopan"
              style={{ background: st.bg, color: st.fg, borderColor: st.border }}
              disabled={effectiveLocked}
              onClick={(e) => {
                e.stopPropagation();
                cycleStatus();
              }}
              data-testid={`shot-status-${model.id}`}
            >
              {d.status}
            </button>
          </div>
          <EditableText
            value={d.title}
            placeholder="Shot title"
            locked={effectiveLocked}
            style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink-primary)", padding: 0, lineHeight: 1.3 }}
            onCommit={(title) => onUpdateNode(model.id, { title: title.trim() || d.title })}
            onCompositionChange={onCompositionChange}
          />
        </div>
        <button
          type="button"
          className="fb-html-btn nodrag nopan"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded(true);
          }}
          title="Expand shot preview"
          data-testid={`shot-expand-${model.id}`}
        >
          <Maximize2 size={11} />
        </button>
      </div>

      {/* Stage viewport */}
      <div className="fb-shot-stage-wrap nodrag nopan">
        <div className="fb-shot-viewport" style={{ aspectRatio: ASPECT_CSS[d.aspectRatio] }}>
          {d.videoSrc ? (
            <video
              ref={videoRef}
              src={d.videoSrc}
              poster={d.posterSrc}
              muted={muted}
              loop
              playsInline
              className="fb-shot-media"
              onTimeUpdate={(e) => {
                const el = e.currentTarget;
                if (el.duration > 0) setProgress(el.currentTime / el.duration);
              }}
            />
          ) : d.posterSrc ? (
            <img src={d.posterSrc} alt={d.title} className="fb-shot-media" />
          ) : (
            <div className="fb-shot-placeholder">
              <Film size={20} color="#64748B" />
              <span>{d.lookStyle || "Storyboard frame"}</span>
              {!effectiveLocked && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/gif,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) => void handleUploadPoster(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="fb-mini-pill-btn"
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload size={10} /> Poster
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="fb-shot-bar">
          <button
            type="button"
            className={`fb-html-btn ${isPlaying ? "is-active" : "is-play"}`}
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying((v) => !v);
            }}
            data-testid={`shot-play-${model.id}`}
          >
            {isPlaying ? <Pause size={11} /> : <Play size={11} />}
            <span>{isPlaying ? "Pause" : `Play ${d.durationSec.toFixed(1)}s`}</span>
          </button>
          <div className="fb-shot-progress">
            <div className="fb-shot-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <span className="fb-stepper-count" data-testid={`shot-time-${model.id}`}>
            {elapsedSec}s
          </span>
          {d.videoSrc && (
            <button
              type="button"
              className="fb-html-btn"
              onClick={(e) => {
                e.stopPropagation();
                setMuted((m) => !m);
              }}
              title={muted ? "Unmute video" : "Mute video"}
            >
              {muted ? <VolumeX size={11} /> : <Volume2 size={11} />}
            </button>
          )}
        </div>
      </div>

      {/* Cues */}
      <div className="fb-shot-cues nodrag nopan nowheel">
        <div className="fb-shot-cue-row">
          <span className="fb-shot-cue-k">CAM</span>
          <EditableText
            value={d.cameraCue}
            placeholder="Lens / framing / move…"
            locked={effectiveLocked}
            style={{ fontSize: 10.5, color: "#334155", padding: 0 }}
            onCommit={(cameraCue) => onUpdateNode(model.id, { cameraCue })}
            onCompositionChange={onCompositionChange}
          />
        </div>
        <div className="fb-shot-cue-row">
          <span className="fb-shot-cue-k">ACT</span>
          <EditableText
            value={d.actionCue}
            placeholder="What moves / changes…"
            locked={effectiveLocked}
            style={{ fontSize: 10.5, color: "#0F172A", padding: 0 }}
            onCommit={(actionCue) => onUpdateNode(model.id, { actionCue })}
            onCompositionChange={onCompositionChange}
          />
        </div>
        <div className="fb-shot-cue-row">
          <span className="fb-shot-cue-k">SFX</span>
          <EditableText
            value={d.audioCue}
            placeholder="Dialogue / SFX / music cue…"
            locked={effectiveLocked}
            style={{ fontSize: 10.5, color: "#475569", padding: 0 }}
            onCommit={(audioCue) => onUpdateNode(model.id, { audioCue })}
            onCompositionChange={onCompositionChange}
          />
        </div>
      </div>

      <div className="fb-shot-carry nodrag nopan">
        <span className="fb-shot-cue-k">NEXT →</span>
        <EditableText
          value={d.carryOverState}
          placeholder="Continuity state carried to next shot…"
          locked={effectiveLocked}
          style={{ fontSize: 10.5, fontWeight: 600, color: "#1E3A8A", padding: 0 }}
          onCommit={(carryOverState) => onUpdateNode(model.id, { carryOverState })}
          onCompositionChange={onCompositionChange}
        />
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
            aria-label={`${d.shotCode}: ${d.title}`}
            data-testid="shot-expand-modal"
          >
            <div className="fb-formal-modal">
              <div className="fb-html-modal-head">
                <div>
                  <div className="fb-formal-meta-row" style={{ marginBottom: 4 }}>
                    <span className="fb-adr-num">{d.shotCode}</span>
                    <span className="fb-corr-pill">{d.durationSec.toFixed(1)}s · {d.fps}fps · {d.aspectRatio}</span>
                    <span className="fb-status-pill" style={{ background: st.bg, color: st.fg, borderColor: st.border }}>
                      {d.status}
                    </span>
                    {d.lookStyle && <span className="fb-corr-pill">{d.lookStyle}</span>}
                  </div>
                  <strong style={{ fontSize: 16 }}>{d.title}</strong>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" onClick={() => setExpanded(false)} style={{ width: 32, height: 32 }}>
                  <X size={16} />
                </button>
              </div>
              <div className="fb-formal-modal-body">
                <div className="fb-shot-viewport" style={{ aspectRatio: ASPECT_CSS[d.aspectRatio], maxHeight: 340, margin: "0 auto 14px" }}>
                  {d.videoSrc ? (
                    <video src={d.videoSrc} poster={d.posterSrc} controls muted loop playsInline className="fb-shot-media" />
                  ) : d.posterSrc ? (
                    <img src={d.posterSrc} alt={d.title} className="fb-shot-media" />
                  ) : (
                    <div className="fb-shot-placeholder">
                      <Film size={28} color="#64748B" />
                      <span>{d.lookStyle || "Storyboard frame (no media attached)"}</span>
                    </div>
                  )}
                </div>
                <section><h4>Camera Cue</h4><p>{d.cameraCue || "—"}</p></section>
                <section><h4>Action Cue</h4><p>{d.actionCue || "—"}</p></section>
                <section><h4>Audio / Dialogue Cue</h4><p>{d.audioCue || "—"}</p></section>
                <section><h4>Carry-Over Continuity State</h4><p>{d.carryOverState || "—"}</p></section>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
