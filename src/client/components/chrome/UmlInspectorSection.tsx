import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Cloud, FileText, Layers, Plus, Shapes, X } from "lucide-react";
import {
  getRoleLensMeta,
  getSpecTemplatesForLens,
} from "../../../shared/boardLint.js";
import {
  CLOUD_PROVIDER_BY_ID,
  type CloudProviderId,
  type CloudServiceEntry,
} from "../../../shared/cloudCatalog.js";
import type { BoardLens, FrameNode, InfraIcon, UmlNode } from "../../../shared/schema.js";
import { INFRA_ICON_OPTIONS } from "../nodes/infraIcons.js";
import { BrandLogoBadge } from "../nodes/infraLogos.js";
import { FORMAL_ACCENTS } from "../nodes/registry.js";
import { CloudServicePicker } from "./CloudServicePicker.js";
import { SymbolPicker } from "../nodes/SymbolPicker.js";

interface InsideItemsInputProps {
  nodeId: string;
  items?: string[];
  disabled?: boolean;
  testId?: string;
  placeholder?: string;
  onCommit: (items: string[] | undefined) => void;
}

/**
 * Local-draft comma-separated chip input so typing trailing commas/spaces never
 * swallows keystrokes. Commits parsed items on blur or Enter.
 */
export function InsideItemsInput({
  nodeId,
  items,
  disabled = false,
  testId,
  placeholder = "JWT Verify, Rate Limit, CORS",
  onCommit,
}: InsideItemsInputProps) {
  const canonical = (items ?? []).join(", ");
  const [draft, setDraft] = useState(canonical);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setDraft(canonical);
  }, [nodeId, canonical]);

  const commitDraft = (raw: string) => {
    const parsed = raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 60)
      .slice(0, 20);
    const next = parsed.length > 0 ? parsed : undefined;
    if ((parsed.join(", ")) !== canonical) onCommit(next);
    setDraft(parsed.join(", "));
  };

  return (
    <>
      <input
        className="text-input nodrag nopan"
        type="text"
        disabled={disabled}
        value={draft}
        placeholder={placeholder}
        onFocus={() => {
          focusedRef.current = true;
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          focusedRef.current = false;
          commitDraft(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        data-testid={testId}
      />
      {items && items.length > 0 && (
        <div className="node-peek-chips" style={{ marginTop: 2 }}>
          {items.map((item) => (
            <span key={item} className="node-peek-chip">
              {item}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

type FlyoutTab = "cloud" | "symbols" | null;

interface UmlInspectorSectionProps {
  node: UmlNode;
  lens?: BoardLens;
  frames?: FrameNode[];
  disabled?: boolean;
  onUpdateData: (patch: Record<string, unknown>) => void;
  onApplyCloudService: (svc: CloudServiceEntry) => void;
  onDrillDown?: (nodeId: string, targetFrameId: string) => void;
  onCreateDetailFrame?: (nodeId: string) => void;
  onCompositionChange?: (composing: boolean) => void;
}

/**
 * Calm, zero-nested-scroll Inspector section for UML / Cloud / Actor blocks.
 * Shows the current accent + identity badge at a glance and opens Cloud (106)
 * or Symbols (106) inside a spacious side flyout portaled to document.body
 * (avoids backdrop-filter containing-block clipping and stacked scrollbars).
 */
export function UmlInspectorSection({
  node,
  lens = "engineering",
  frames = [],
  disabled = false,
  onUpdateData,
  onApplyCloudService,
  onDrillDown,
  onCreateDetailFrame,
  onCompositionChange,
}: UmlInspectorSectionProps) {
  const [flyout, setFlyout] = useState<FlyoutTab>(null);
  const [anchorRect, setAnchorRect] = useState<{ right: number; top: number }>({
    right: 270,
    top: 80,
  });
  const cardRef = useRef<HTMLDivElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);

  const data = node.data as {
    accentColor: string;
    body?: string;
    icon?: InfraIcon;
    provider?: CloudProviderId;
    serviceKey?: string;
    serviceLabel?: string;
    serviceCategory?: string;
    targetFrameId?: string;
    insideItems?: string[];
  };
  const linkableFrames = frames.filter((f) => f.id !== node.parentId);
  const linkedFrame = data.targetFrameId
    ? frames.find((f) => f.id === data.targetFrameId)
    : undefined;

  // Close flyout when switching to a different node.
  useEffect(() => {
    setFlyout(null);
  }, [node.id]);

  useLayoutEffect(() => {
    if (!flyout) return;
    const inspectorEl = cardRef.current?.closest(".sidebar-right") as HTMLElement | null;
    const rect = inspectorEl?.getBoundingClientRect() ?? cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const top = Math.min(Math.max(60, rect.top), Math.max(60, window.innerHeight - 440));
    const right = Math.max(16, window.innerWidth - rect.left + 10);
    setAnchorRect({ right, top });
  }, [flyout]);

  useEffect(() => {
    if (!flyout) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (flyoutRef.current?.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      setFlyout(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setFlyout(null);
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [flyout]);

  const providerMeta = data.provider ? CLOUD_PROVIDER_BY_ID[data.provider] : undefined;
  const iconMeta = data.icon ? INFRA_ICON_OPTIONS.find((o) => o.key === data.icon) : undefined;
  const hasBadge = Boolean(data.serviceLabel || (data.icon && data.icon !== "none"));
  const IconComp = iconMeta?.Icon;

  const handleClear = () => {
    onUpdateData({
      icon: "none",
      provider: undefined,
      serviceKey: undefined,
      serviceLabel: undefined,
      serviceCategory: undefined,
    });
  };

  return (
    <div ref={cardRef} className="uml-inspector-wrap">
      <div className="prop-group">
        <span className="prop-label">Accent</span>
        <div className="swatch-row">
          {FORMAL_ACCENTS.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`swatch ${data.accentColor === hex ? "active" : ""}`}
              style={{ background: hex }}
              onClick={() => onUpdateData({ accentColor: hex })}
              title={`Set accent ${hex}`}
            />
          ))}
        </div>
      </div>

      <div className="prop-group">
        <span className="prop-label">Icon &amp; Cloud Service</span>
        <div className="inspector-badge-card" data-testid="inspector-badge-card">
          {data.serviceLabel && providerMeta ? (
            <div className="inspector-badge-main">
              <BrandLogoBadge logoKey={providerMeta.logoKey} size={20} />
              <div className="inspector-badge-text">
                <span className="inspector-badge-title">
                  {providerMeta.shortName} · {data.serviceLabel}
                </span>
                <span className="inspector-badge-sub">{data.serviceCategory || "Cloud Service"}</span>
              </div>
            </div>
          ) : iconMeta && data.icon && data.icon !== "none" ? (
            <div className="inspector-badge-main">
              {iconMeta.isLogo ? (
                <BrandLogoBadge logoKey={iconMeta.key} size={20} />
              ) : (
                IconComp && <IconComp size={18} />
              )}
              <div className="inspector-badge-text">
                <span className="inspector-badge-title">{iconMeta.label}</span>
                <span className="inspector-badge-sub" style={{ textTransform: "capitalize" }}>
                  {iconMeta.category} symbol
                </span>
              </div>
            </div>
          ) : (
            <span className="inspector-badge-empty">None assigned</span>
          )}
          {hasBadge && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={handleClear}
              title="Clear icon / cloud service"
              data-testid="inspector-clear-badge-btn"
              style={{ width: 22, height: 22, flexShrink: 0 }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="inspector-picker-triggers">
          <button
            type="button"
            className={`btn btn-sm ${flyout === "cloud" ? "btn-primary" : ""}`}
            style={{ flex: 1, justifyContent: "center", gap: 5 }}
            onClick={() => setFlyout((prev) => (prev === "cloud" ? null : "cloud"))}
            data-testid="inspector-open-cloud-btn"
          >
            <Cloud size={13} />
            <span>Cloud</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${flyout === "symbols" ? "btn-primary" : ""}`}
            style={{ flex: 1, justifyContent: "center", gap: 5 }}
            onClick={() => setFlyout((prev) => (prev === "symbols" ? null : "symbols"))}
            data-testid="inspector-open-symbols-btn"
          >
            <Shapes size={13} />
            <span>Symbols</span>
          </button>
        </div>
      </div>

      {(() => {
        const lensMeta = getRoleLensMeta(lens);
        const lensTemplates = getSpecTemplatesForLens(lens);
        const hintText =
          node.kind === "uml.database"
            ? lensMeta.hints.bodyDatabaseRec
            : node.kind === "uml.decision"
              ? lensMeta.hints.bodyDecisionRec
              : node.kind === "uml.actor"
                ? lensMeta.hints.bodyActorRec
                : lensMeta.hints.bodyServiceRec;
        return (
          <div className="prop-group" style={{ marginTop: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <span className="prop-label" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <FileText size={11} /> {lensMeta.hints.umlInspectorLabel}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 10.5, padding: "1px 6px", height: 22 }}
                disabled={disabled}
                onClick={() => {
                  const tpl = lensTemplates[node.kind];
                  const cur = data.body?.trim() ?? "";
                  onUpdateData({ body: cur ? `${cur}\n\n${tpl}` : tpl });
                }}
                data-testid="uml-insert-spec-template-btn"
              >
                Insert Template
              </button>
            </div>
            <div className="uml-spec-hint">{hintText}</div>
            <textarea
              className="text-input uml-spec-textarea nodrag nopan nowheel"
              rows={6}
              maxLength={4000}
              disabled={disabled}
              value={data.body ?? ""}
              placeholder={lensTemplates[node.kind]}
              onChange={(e) => onUpdateData({ body: e.target.value })}
              onCompositionStart={() => onCompositionChange?.(true)}
              onCompositionEnd={() => onCompositionChange?.(false)}
              data-testid="uml-tech-spec-input"
            />
            <div style={{ fontSize: 10.5, color: "var(--ink-muted)", textAlign: "right" }}>
              {(data.body ?? "").length} / 4000
            </div>
          </div>
        );
      })()}

      <div className="prop-group" style={{ marginTop: 4 }} data-testid="inspector-drilldown-section">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
          <span className="prop-label" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <Layers size={11} /> C4 Drill-Down
          </span>
          {linkedFrame && onDrillDown && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ fontSize: 10.5, padding: "1px 6px", height: 22 }}
              onClick={() => onDrillDown(node.id, linkedFrame.id)}
              data-testid="inspector-drill-jump-btn"
            >
              <ArrowUpRight size={11} /> Zoom
            </button>
          )}
        </div>
        <select
          className="text-input"
          disabled={disabled}
          value={data.targetFrameId ?? ""}
          onChange={(e) => {
            const val = e.target.value;
            onUpdateData({ targetFrameId: val || undefined });
          }}
          data-testid="inspector-target-frame-select"
          aria-label="Detail frame link"
        >
          <option value="">None (no detail frame)</option>
          {linkableFrames.map((f) => (
            <option key={f.id} value={f.id}>
              {String(f.data.order + 1).padStart(2, "0")} · {f.data.title}
            </option>
          ))}
        </select>
        {!linkedFrame && !disabled && onCreateDetailFrame && (
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", justifyContent: "center", marginTop: 2 }}
            onClick={() => onCreateDetailFrame(node.id)}
            data-testid="inspector-create-detail-btn"
          >
            <Plus size={12} /> Create &amp; Link Detail Frame
          </button>
        )}
        <span className="prop-label" style={{ marginTop: 6 }}>Inside Items (comma-separated)</span>
        <InsideItemsInput
          nodeId={node.id}
          items={data.insideItems}
          disabled={disabled}
          testId="inspector-inside-items-input"
          onCommit={(items) => onUpdateData({ insideItems: items })}
        />
      </div>

      {flyout &&
        createPortal(
          <div
            ref={flyoutRef}
            className="inspector-flyout"
            style={{ top: anchorRect.top, right: anchorRect.right }}
            data-testid="inspector-flyout"
          >
            <div className="inspector-flyout-header">
              <div className="inspector-flyout-tabs">
                <button
                  type="button"
                  className={`inspector-flyout-tab ${flyout === "cloud" ? "active" : ""}`}
                  onClick={() => setFlyout("cloud")}
                >
                  <Cloud size={13} /> Cloud (106)
                </button>
                <button
                  type="button"
                  className={`inspector-flyout-tab ${flyout === "symbols" ? "active" : ""}`}
                  onClick={() => setFlyout("symbols")}
                >
                  <Shapes size={13} /> Symbols (106)
                </button>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setFlyout(null)}
                title="Close picker (Esc)"
                style={{ width: 24, height: 24 }}
              >
                <X size={13} />
              </button>
            </div>
            <div className="inspector-flyout-body">
              {flyout === "cloud" ? (
                <CloudServicePicker
                  selectedProvider={data.provider}
                  selectedServiceKey={data.serviceKey}
                  onSelectService={(svc) => {
                    onApplyCloudService(svc);
                    setFlyout(null);
                  }}
                />
              ) : (
                <SymbolPicker
                  value={data.icon}
                  onSelect={(icon) => {
                    onUpdateData({ icon });
                    setFlyout(null);
                  }}
                />
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
