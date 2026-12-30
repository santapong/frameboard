import { useMemo, useState } from "react";
import {
  CLOUD_PROVIDERS,
  CLOUD_SERVICES,
  type CloudProviderId,
  type CloudServiceEntry,
} from "../../../shared/cloudCatalog.js";
import { BrandLogoBadge } from "../nodes/infraLogos.js";

interface CloudServicePickerProps {
  selectedProvider?: CloudProviderId;
  selectedServiceKey?: string;
  onSelectService: (service: CloudServiceEntry) => void;
  onDragStartService?: (e: React.DragEvent, service: CloudServiceEntry) => void;
  compact?: boolean;
}

/**
 * 2-level Cloud & Platform Service Catalog:
 * Pick a provider (GCP, AWS, Azure, Cloudflare, K8s, AI/Data) -> browse
 * specific services grouped by category (Compute, Database, Storage, Messaging,
 * Network, Security, AI/ML, DevOps, Observability, Data) or search across all 106.
 */
export function CloudServicePicker({
  selectedProvider,
  selectedServiceKey,
  onSelectService,
  onDragStartService,
  compact = false,
}: CloudServicePickerProps) {
  const [provider, setProvider] = useState<CloudProviderId>(selectedProvider || "gcp");
  const [query, setQuery] = useState("");

  const activeProviderMeta = CLOUD_PROVIDERS.find((p) => p.id === provider) ?? CLOUD_PROVIDERS[0];

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? CLOUD_SERVICES.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q) ||
            s.role.toLowerCase().includes(q) ||
            s.provider.toLowerCase().includes(q),
        )
      : CLOUD_SERVICES.filter((s) => s.provider === provider);

    const byCat = new Map<string, CloudServiceEntry[]>();
    for (const s of list) {
      if (!byCat.has(s.category)) byCat.set(s.category, []);
      byCat.get(s.category)!.push(s);
    }
    return [...byCat.entries()];
  }, [provider, query]);

  return (
    <div className="cloud-picker" data-testid={compact ? "inspector-cloud-picker" : "cloud-catalog-popover"}>
      <input
        type="text"
        className="mini-input"
        placeholder={`Search ${CLOUD_SERVICES.length} cloud services...`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: "100%", marginBottom: 6 }}
        data-testid="cloud-search-input"
      />
      {!query.trim() && (
        <div className="cloud-provider-tabs">
          {CLOUD_PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`cloud-provider-btn ${provider === p.id ? "active" : ""}`}
              onClick={() => setProvider(p.id)}
              title={p.name}
              data-testid={`cloud-provider-${p.id}`}
            >
              <BrandLogoBadge logoKey={p.logoKey} size={14} />
              <span>{p.shortName}</span>
            </button>
          ))}
        </div>
      )}

      <div
        className="cloud-service-list"
        style={{ maxHeight: compact ? 186 : 310 }}
      >
        {grouped.length === 0 ? (
          <div style={{ fontSize: 11, color: "var(--ink-muted)", padding: "8px 4px", textAlign: "center" }}>
            No matching services
          </div>
        ) : (
          grouped.map(([category, services]) => (
            <div key={category} className="cloud-cat-group">
              <div className="cloud-cat-label">{category}</div>
              {services.map((svc) => {
                const pMeta =
                  CLOUD_PROVIDERS.find((p) => p.id === svc.provider) ?? activeProviderMeta;
                const active = selectedServiceKey === svc.key;
                return (
                  <button
                    key={svc.key}
                    type="button"
                    draggable={Boolean(onDragStartService)}
                    onDragStart={(e) => onDragStartService?.(e, svc)}
                    className={`cloud-svc-item ${active ? "active" : ""}`}
                    onClick={() => onSelectService(svc)}
                    title={svc.role}
                    data-testid={`cloud-svc-${svc.key}`}
                  >
                    <BrandLogoBadge logoKey={pMeta.logoKey} size={15} />
                    <span className="cloud-svc-text">
                      <span className="cloud-svc-name">{svc.name}</span>
                      <span className="cloud-svc-role">{svc.role}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
