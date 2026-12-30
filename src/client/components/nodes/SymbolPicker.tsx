import { useMemo, useState } from "react";
import type { InfraIcon } from "../../../shared/schema.js";
import { SYMBOL_CATEGORIES, type SymbolCategory } from "../../../shared/symbols.js";
import { INFRA_ICON_OPTIONS } from "./infraIcons.js";
import { BrandLogoBadge } from "./infraLogos.js";

interface SymbolPickerProps {
  value: InfraIcon | undefined;
  onSelect: (icon: InfraIcon) => void;
}

export function SymbolPicker({ value, onSelect }: SymbolPickerProps) {
  const activeKey = value || "none";
  const initialCat = useMemo<SymbolCategory>(() => {
    const found = INFRA_ICON_OPTIONS.find((o) => o.key === activeKey);
    return found?.category ?? "infra";
  }, [activeKey]);

  const [category, setCategory] = useState<SymbolCategory>(initialCat);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return INFRA_ICON_OPTIONS.filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          o.key.toLowerCase().includes(q) ||
          o.category.toLowerCase().includes(q),
      );
    }
    return INFRA_ICON_OPTIONS.filter((o) => o.category === category);
  }, [category, query]);

  return (
    <div className="symbol-picker" data-testid="infra-icon-picker">
      <input
        type="text"
        className="mini-input"
        placeholder={`Search ${INFRA_ICON_OPTIONS.length} logos & symbols...`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ width: "100%", marginBottom: 6 }}
      />
      {!query.trim() && (
        <div className="symbol-cat-tabs">
          {SYMBOL_CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`symbol-cat-btn ${category === c.key ? "active" : ""}`}
              onClick={() => setCategory(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="symbol-grid">
        {filtered.map(({ key, label, Icon, isLogo }) => {
          const active = activeKey === key;
          return (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${active ? "btn-primary" : ""}`}
              title={label}
              onClick={() => onSelect(key)}
              style={{ padding: "5px 4px", justifyContent: "center" }}
              data-testid={`infra-icon-${key}`}
            >
              {isLogo ? <BrandLogoBadge logoKey={key} size={18} /> : <Icon size={14} />}
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div style={{ gridColumn: "1 / -1", fontSize: 11, color: "var(--ink-muted)", padding: "8px 0", textAlign: "center" }}>
            No matching symbols
          </div>
        )}
      </div>
    </div>
  );
}
