import { useState } from "react";
import { AlertTriangle, BookOpenCheck, ShieldCheck, Sparkles, Wand2, X } from "lucide-react";
import {
  BOARD_LENS_IDS,
  getRoleLensMeta,
  type BoardLintReport,
  type LintQuickFix,
} from "../../../shared/boardLint.js";
import type { BoardLens } from "../../../shared/schema.js";

type LintFilter = "all" | "layout-arch" | "technical-depth";

interface LintPopoverProps {
  report: BoardLintReport;
  lens: BoardLens;
  readOnly: boolean;
  onChangeLens?: (lens: BoardLens) => void;
  onFocusNode: (nodeId: string) => void;
  onFocusFrame: (frameId: string) => void;
  onQuickFix: (fix: LintQuickFix) => void;
  onClose: () => void;
}

/**
 * Floating Multi-Role Depth Lint panel (CTO / CEO / CFO / CMO / COO).
 * Zero-LLM deterministic checks covering layout hygiene, architecture boundaries,
 * and recommended role-specific depth specs (`frame.description`, `uml.data.body`, edge labels).
 */
export function LintPopover({
  report,
  lens,
  readOnly,
  onChangeLens,
  onFocusNode,
  onFocusFrame,
  onQuickFix,
  onClose,
}: LintPopoverProps) {
  const [filter, setFilter] = useState<LintFilter>("all");
  const { summary, issues } = report;
  const roleMeta = getRoleLensMeta(lens);

  const filtered = issues.filter((iss) => {
    if (filter === "layout-arch") {
      return iss.category === "layout" || iss.category === "architecture";
    }
    if (filter === "technical-depth") {
      return iss.category === "technical-depth";
    }
    return true;
  });

  const scoreColor =
    summary.depthScore >= 80 ? "#059669" : summary.depthScore >= 50 ? "#D97706" : "#DC2626";

  return (
    <aside className="lint-popover" data-testid="lint-panel" aria-label={roleMeta.panelTitle}>
      <div className="panel-header" style={{ padding: "10px 12px 8px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {summary.warnings > 0 ? (
            <AlertTriangle size={14} color="#D97706" />
          ) : (
            <ShieldCheck size={14} color="#059669" />
          )}
          <span>{roleMeta.panelTitle}</span>
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onClose}
          title="Close lint panel"
        >
          <X size={14} />
        </button>
      </div>

      <div className="lens-switcher-row" role="group" aria-label="Role Depth Lens">
        {BOARD_LENS_IDS.map((id) => {
          const m = getRoleLensMeta(id);
          const active = id === lens;
          return (
            <button
              key={id}
              type="button"
              className={`lens-pill-btn ${active ? "active" : ""}`}
              style={
                active
                  ? { borderColor: m.accentColor, color: m.accentColor, background: `${m.accentColor}12` }
                  : undefined
              }
              disabled={readOnly || !onChangeLens}
              onClick={() => onChangeLens?.(id)}
              title={m.label}
              data-testid={`lens-btn-${id}`}
            >
              {m.roleCode}
            </button>
          );
        })}
      </div>

      <div className="lint-summary-box">
        <div className="lint-score-row">
          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-secondary)" }}>
            {roleMeta.scoreLabel}
          </span>
          <strong style={{ fontSize: 15, color: scoreColor }} data-testid="lint-depth-score">
            {summary.depthScore}%
          </strong>
        </div>
        <div className="lint-depth-bar">
          <div
            className="lint-depth-fill"
            style={{ width: `${summary.depthScore}%`, background: scoreColor }}
          />
        </div>
        <div className="lint-stats-row">
          <span className={summary.warnings > 0 ? "lint-stat-warn" : "lint-stat-ok"}>
            {summary.warnings} warning{summary.warnings === 1 ? "" : "s"}
          </span>
          <span className="lint-stat-rec">
            {summary.recommendations} {roleMeta.statTipsLabel}
            {summary.recommendations === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      <div className="lint-guide-box">
        <BookOpenCheck size={13} style={{ flexShrink: 0, marginTop: 1, color: roleMeta.accentColor }} />
        <span>
          <strong>{roleMeta.roleCode} depth:</strong> {roleMeta.recommendedSummary}
        </span>
      </div>

      <div className="lint-filter-row">
        <button
          type="button"
          className={`lint-filter-pill ${filter === "all" ? "active" : ""}`}
          onClick={() => setFilter("all")}
        >
          All ({issues.length})
        </button>
        <button
          type="button"
          className={`lint-filter-pill ${filter === "layout-arch" ? "active" : ""}`}
          onClick={() => setFilter("layout-arch")}
        >
          Layout &amp; Arch ({summary.breakdown.layout + summary.breakdown.architecture})
        </button>
        <button
          type="button"
          className={`lint-filter-pill ${filter === "technical-depth" ? "active" : ""}`}
          onClick={() => setFilter("technical-depth")}
        >
          {roleMeta.filterTabLabel} ({summary.breakdown.technicalDepth})
        </button>
      </div>

      <div className="lint-list">
        {filtered.length === 0 ? (
          <div className="drawer-empty" style={{ padding: "20px 12px" }}>
            <Sparkles size={16} color="#059669" style={{ marginBottom: 6 }} />
            <div>Clean! No issues in this view.</div>
          </div>
        ) : (
          filtered.slice(0, 60).map((iss) => (
            <div key={iss.id} className={`lint-issue-card sev-${iss.severity}`}>
              <div className="lint-issue-top">
                <span className={`lint-sev-badge sev-${iss.severity}`}>
                  {iss.severity === "warning" ? "WARNING" : roleMeta.specBadgeLabel}
                </span>
                <span className="lint-code">{iss.code}</span>
              </div>
              <div className="lint-issue-title">{iss.title}</div>
              <div className="lint-issue-msg">{iss.message}</div>
              <div className="lint-rec-box">
                <strong>Recommended detail:</strong> {iss.recommendation}
              </div>
              <div className="lint-issue-actions">
                {iss.nodeIds?.[0] ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onFocusNode(iss.nodeIds![0])}
                  >
                    Focus
                  </button>
                ) : iss.frameId ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onFocusFrame(iss.frameId!)}
                  >
                    Jump to Frame
                  </button>
                ) : null}
                {iss.quickFix && !readOnly && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ gap: 4 }}
                    onClick={() => onQuickFix(iss.quickFix!)}
                    data-testid={`lint-fix-${iss.id}`}
                  >
                    <Wand2 size={11} />
                    <span>{iss.quickFix.label}</span>
                  </button>
                )}
              </div>
            </div>
          ))
        )}
        {filtered.length > 60 && (
          <div className="drawer-hint" style={{ textAlign: "center", padding: 6 }}>
            Showing first 60 of {filtered.length} findings.
          </div>
        )}
      </div>
    </aside>
  );
}
