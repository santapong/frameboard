import { NodeResizer, type NodeProps } from "@xyflow/react";
import { Layers } from "lucide-react";
import { CLOUD_PROVIDER_BY_ID } from "../../../shared/cloudCatalog.js";
import type { SectionNode as SectionNodeModel } from "../../../shared/schema.js";
import { EditableText } from "../../ime/EditableText.js";
import { renderSymbolGlyph } from "./infraIcons.js";

export interface SectionNodeRFData extends Record<string, unknown> {
  model: SectionNodeModel;
  effectiveLocked: boolean;
  onUpdateNode: (id: string, patch: Partial<SectionNodeModel["data"]>) => void;
  onCompositionChange: (composing: boolean) => void;
}

/**
 * Service / Cluster Group / Visual Zone sitting below sibling nodes (`zIndex: 2`)
 * without violating locked Q4 1-level Frame containment. Supports a cloud provider
 * or symbol header badge, optional subtitle/CIDR, and compact internal member chips
 * ("what we have inside") while still letting real nodes sit inside the zone.
 */
export function SectionNodeComponent({ data, selected }: NodeProps) {
  const { model, effectiveLocked, onUpdateNode, onCompositionChange } =
    data as unknown as SectionNodeRFData;
  const provMeta = model.data.provider ? CLOUD_PROVIDER_BY_ID[model.data.provider] : undefined;
  const iconKey = model.data.icon ?? provMeta?.logoKey;
  const items = model.data.items ?? [];

  return (
    <div
      className={`fb-section-zone ${selected ? "selected" : ""}`}
      style={{
        background: `${model.data.tint}88`,
        borderColor: selected ? "#2563EB" : model.data.borderColor,
        borderStyle: model.data.dashed ? "dashed" : "solid",
      }}
      data-testid={`section-node-${model.id}`}
    >
      <NodeResizer
        isVisible={Boolean(selected && !effectiveLocked)}
        minWidth={180}
        minHeight={120}
        lineStyle={{ borderColor: model.data.borderColor }}
      />
      <div
        className="fb-section-pill"
        style={{ borderColor: model.data.borderColor }}
      >
        <span className="fb-section-icon">
          {renderSymbolGlyph(iconKey, Layers, iconKey?.startsWith("logo-") ? 16 : 12)}
        </span>
        <div className="fb-section-pill-text">
          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
            {provMeta && (
              <span
                className="fb-section-prov"
                style={{ color: provMeta.color }}
              >
                {provMeta.shortName}
              </span>
            )}
            <EditableText
              value={model.data.label}
              locked={effectiveLocked}
              placeholder="Service Group / Zone"
              style={{ fontSize: 11.5, fontWeight: 700, padding: 0, color: "#0F172A" }}
              onCommit={(label) =>
                onUpdateNode(model.id, { label: label.trim() || model.data.label })
              }
              onCompositionChange={onCompositionChange}
            />
          </div>
          {(model.data.subtitle || selected) && (
            <EditableText
              value={model.data.subtitle ?? ""}
              locked={effectiveLocked}
              placeholder="Region / CIDR / role"
              style={{ fontSize: 9.5, fontWeight: 500, padding: 0, color: "#64748B" }}
              onCommit={(subtitle) =>
                onUpdateNode(model.id, { subtitle: subtitle || undefined })
              }
              onCompositionChange={onCompositionChange}
            />
          )}
        </div>
      </div>

      {items.length > 0 && (
        <div className="fb-section-members" data-testid={`section-members-${model.id}`}>
          <span className="fb-section-members-label">Inside:</span>
          {items.map((item, idx) => (
            <span
              key={`${item}-${idx}`}
              className="fb-section-member-chip"
              style={{ borderColor: model.data.borderColor }}
            >
              {item}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
