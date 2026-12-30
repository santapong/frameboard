import { useMemo } from "react";
import { ArrowLeft, ArrowUpRight, Copy, Download, FileCode2 } from "lucide-react";
import { exportBoardToMarkdown } from "../../../shared/markdownExport.js";
import { toFrameboardFilename } from "../../../shared/fileFormat.js";
import type { BoardDocument, FrameNode } from "../../../shared/schema.js";
import { buildFrameSvg } from "../../export/frameExporter.js";
import { SafeMarkdown } from "./../nodes/SafeMarkdown.js";

interface SpecDocViewProps {
  doc: BoardDocument;
  version: number;
  onBackToCanvas: () => void;
  onJumpToFrame: (frameId: string) => void;
  onNotify: (msg: string) => void;
}

/**
 * Feature #6 (Whimsical-style Doc-Synced View):
 * Renders each Frame as a live crisp SVG preview right alongside its
 * synchronized Markdown specification for effortless PDLC/SDLC & AI handoffs.
 */
export function SpecDocView({
  doc,
  version,
  onBackToCanvas,
  onJumpToFrame,
  onNotify,
}: SpecDocViewProps) {
  const frames = useMemo<FrameNode[]>(
    () =>
      (doc.nodes.filter((n) => n.kind === "frame") as FrameNode[]).sort(
        (a, b) => a.data.order - b.data.order,
      ),
    [doc.nodes],
  );

  const fullMarkdown = useMemo(
    () => exportBoardToMarkdown(doc, { version }),
    [doc, version],
  );

  const frameSections = useMemo(() => {
    const framesById = new Map(frames.map((f) => [f.id, f]));
    return frames.map((frame) => {
      const { svg } = buildFrameSvg(doc, frame.id);
      const drillLinks = doc.nodes
        .filter((n) => n.parentId === frame.id && (n.kind.startsWith("uml.") || n.kind === "card"))
        .flatMap((n) => {
          const tfId = (n.data as { targetFrameId?: string }).targetFrameId;
          const tf = tfId ? framesById.get(tfId) : undefined;
          if (!tf) return [];
          return [
            {
              nodeId: n.id,
              nodeTitle: (n.data as { title?: string }).title ?? n.id,
              targetFrameId: tf.id,
              targetLabel: `${String(tf.data.order + 1).padStart(2, "0")} · ${tf.data.title}`,
            },
          ];
        });
      return {
        frame,
        drillLinks,
        svgDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
        sectionMd: exportBoardToMarkdown(doc, {
          frameId: frame.id,
          version,
        }),
      };
    });
  }, [doc, frames, version]);

  const copyMd = async () => {
    try {
      await navigator.clipboard.writeText(fullMarkdown);
      onNotify("Copied Markdown spec to clipboard");
    } catch {
      onNotify("Could not copy automatically — use Download .md");
    }
  };

  return (
    <div className="spec-view" data-testid="spec-doc-view">
      <div className="spec-view-inner">
        <div className="spec-view-head">
          <div>
            <button type="button" className="btn btn-sm" onClick={onBackToCanvas}>
              <ArrowLeft size={14} /> Back to Canvas
            </button>
            <h1 style={{ margin: "14px 0 4px", fontSize: 26, letterSpacing: "-0.02em" }}>
              {doc.title}
            </h1>
            <div style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
              Doc-Synced Spec · <code>v{version}</code> · {frames.length} frame
              {frames.length === 1 ? "" : "s"} · {doc.nodes.length} items ·{" "}
              {doc.edges.length} connectors
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={() => void copyMd()}>
              <Copy size={13} /> Copy Markdown
            </button>
            <a
              className="btn btn-primary btn-sm"
              href={`/api/boards/${encodeURIComponent(doc.id)}/export.md?download=1`}
              download={toFrameboardFilename(doc.title, "md", doc.id)}
            >
              <Download size={13} /> Download .md
            </a>
          </div>
        </div>

        {frames.length === 0 ? (
          <div className="empty-state">
            No frames on this board yet. Add frames on the canvas to generate synced sections.
          </div>
        ) : (
          frameSections.map(({ frame, drillLinks, svgDataUrl, sectionMd }) => (
            <section key={frame.id} className="spec-frame-section">
              <div className="spec-frame-meta">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <span className="fb-frame-num">
                    {String(frame.data.order + 1).padStart(2, "0")}
                  </span>
                  <h2 style={{ margin: 0, fontSize: 17 }}>{frame.data.title}</h2>
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onJumpToFrame(frame.id)}
                >
                  <FileCode2 size={13} /> Open in Canvas
                </button>
              </div>

              {drillLinks.length > 0 && (
                <div className="spec-drill-links">
                  <span className="spec-drill-label">C4 Drill-Down:</span>
                  {drillLinks.map((lk) => (
                    <button
                      key={`${lk.nodeId}-${lk.targetFrameId}`}
                      type="button"
                      className="spec-drill-btn"
                      onClick={() => onJumpToFrame(lk.targetFrameId)}
                    >
                      <span>{lk.nodeTitle}</span>
                      <ArrowUpRight size={11} />
                      <span>{lk.targetLabel}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="spec-frame-preview">
                <img
                  src={svgDataUrl}
                  alt={frame.data.title}
                  style={{ width: "100%", height: "auto", display: "block", borderRadius: 8 }}
                />
              </div>

              <div className="spec-frame-md">
                <SafeMarkdown markdown={sectionMd} />
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
