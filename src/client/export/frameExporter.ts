import { toPng } from "html-to-image";
import { CLOUD_PROVIDER_BY_ID } from "../../shared/cloudCatalog.js";
import { indexNodes } from "../../shared/coordinates.js";
import {
  portAnchor,
  routeObstacleAvoidingEdge,
  type LabelRect,
  type WorldRect,
} from "../../shared/edgeRouter.js";
import {
  FRAME_HEADER_HEIGHT,
  type ArrowHead,
  type BoardDocument,
  type BoardNode,
  type CardNode,
  type ConnectorEdge,
  type FrameNode,
  type StickyNode,
  type UmlNode,
} from "../../shared/schema.js";
import { STICKY_TONES } from "../components/nodes/registry.js";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sortExportChildren(children: BoardNode[]): BoardNode[] {
  return children
    .map((node, idx) => ({
      node,
      idx,
      z: node.zIndex ?? (node.kind === "section" ? 2 : 10),
    }))
    .sort((a, b) => a.z - b.z || a.idx - b.idx)
    .map((entry) => entry.node);
}

interface ExportMarkerRegistry {
  getMarkerUrl(head: ArrowHead | undefined, color: string): string | null;
  renderDefs(): string;
}

function createExportMarkerRegistry(prefix: string): ExportMarkerRegistry {
  const defs = new Map<string, string>();
  const sanitizeColor = (c: string) => c.replace(/[^a-zA-Z0-9]/g, "") || "475569";

  const getMarkerUrl = (head: ArrowHead | undefined, color: string): string | null => {
    if (!head || head === "none") return null;
    const id = `${prefix}-${head}-${sanitizeColor(color)}`;
    if (!defs.has(id)) {
      const esc = escapeXml(color);
      if (head === "open") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="${esc}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>`,
        );
      } else if (head === "diamond") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 6 L 6 1 L 12 6 L 6 11 z" fill="#FFFFFF" stroke="${esc}" stroke-width="1.5"/></marker>`,
        );
      } else if (head === "filled-diamond") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 6 L 6 1 L 12 6 L 6 11 z" fill="${esc}"/></marker>`,
        );
      } else if (head === "dot") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><circle cx="5" cy="5" r="3.5" fill="${esc}"/></marker>`,
        );
      } else if (head === "er-one") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 16 12" refX="15" refY="6" markerWidth="16" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 6 L 15 6 M 10 1 L 10 11" fill="none" stroke="${esc}" stroke-width="1.6" stroke-linecap="round"/></marker>`,
        );
      } else if (head === "er-one-only") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 16 12" refX="15" refY="6" markerWidth="16" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 6 L 15 6 M 8 1 L 8 11 M 12 1 L 12 11" fill="none" stroke="${esc}" stroke-width="1.6" stroke-linecap="round"/></marker>`,
        );
      } else if (head === "er-zero-one") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 16 12" refX="15" refY="6" markerWidth="16" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 6 L 15 6 M 11 1 L 11 11" fill="none" stroke="${esc}" stroke-width="1.6" stroke-linecap="round"/><circle cx="4.8" cy="6" r="2.7" fill="#FFFFFF" stroke="${esc}" stroke-width="1.5"/></marker>`,
        );
      } else if (head === "er-many") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 16 12" refX="15" refY="6" markerWidth="16" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 6 L 6 6 M 6 1 L 6 11 M 6 6 L 15 1 M 6 6 L 15 6 M 6 6 L 15 11" fill="none" stroke="${esc}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>`,
        );
      } else if (head === "er-zero-many") {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 16 12" refX="15" refY="6" markerWidth="16" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 6 L 1 6 M 7 6 L 15 1 M 7 6 L 15 6 M 7 6 L 15 11" fill="none" stroke="${esc}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="3.8" cy="6" r="2.6" fill="#FFFFFF" stroke="${esc}" stroke-width="1.5"/></marker>`,
        );
      } else {
        defs.set(
          id,
          `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${esc}"/></marker>`,
        );
      }
    }
    return `url(#${id})`;
  };

  return {
    getMarkerUrl,
    renderDefs: () => Array.from(defs.values()).join("\n    "),
  };
}

function wrapLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    if (!para) {
      out.push("");
      continue;
    }
    let current = "";
    for (const token of para.split(/(\s+)/)) {
      if ((current + token).length <= maxChars || !current) {
        current += token;
      } else {
        out.push(current.trimEnd());
        current = token.trimStart();
      }
    }
    if (current) out.push(current);
  }
  return out.length ? out : [""];
}

function renderSvgNode(
  node: BoardNode,
  mediaSrcOverrides?: ReadonlyMap<string, string>,
  frameOrderById?: ReadonlyMap<string, string>,
): string {
  const x = node.position.x;
  const y = node.position.y;
  const { width: w, height: h } = node.size;
  const targetFrameId =
    node.kind.startsWith("uml.") || node.kind === "card"
      ? (node.data as { targetFrameId?: string }).targetFrameId
      : undefined;
  const drillBadgeLabel =
    targetFrameId && frameOrderById?.has(targetFrameId)
      ? `↗ F${frameOrderById.get(targetFrameId)}`
      : undefined;

  if (node.kind === "uml.decision") {
    const uml = node as UmlNode;
    const stroke = uml.data.accentColor || "#B45309";
    return `
      <g transform="translate(${x}, ${y})">
        <polygon points="${w / 2},2 ${w - 2},${h / 2} ${w / 2},${h - 2} 2,${h / 2}"
          fill="#FFFFFF" stroke="${escapeXml(stroke)}" stroke-width="1.75"/>
        <text x="${w / 2}" y="${h / 2 - 4}" text-anchor="middle"
          font-size="12" font-weight="600" fill="#0F172A">${escapeXml(uml.data.title)}</text>
        ${
          uml.data.subtitle
            ? `<text x="${w / 2}" y="${h / 2 + 14}" text-anchor="middle"
                 font-size="10" fill="#64748B">${escapeXml(uml.data.subtitle)}</text>`
            : ""
        }
      </g>`;
  }

  if (node.kind.startsWith("uml.")) {
    const uml = node as UmlNode;
    const accent = uml.data.accentColor || "#2563EB";
    const baseKindLabel = node.kind.replace("uml.", "").toUpperCase();
    const kindLabel = uml.data.serviceLabel
      ? `${uml.data.provider ? `${uml.data.provider.toUpperCase()} · ` : ""}${uml.data.serviceLabel.toUpperCase()}`
      : uml.data.icon && uml.data.icon !== "none"
        ? `${baseKindLabel} · ${uml.data.icon.replace(/^logo-/, "").toUpperCase()}`
        : baseKindLabel;
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
        <path d="M 0 8 Q 0 0 8 0 L ${w - 8} 0 Q ${w} 0 ${w} 8 L ${w} 4 L 0 4 Z" fill="${escapeXml(accent)}"/>
        <text x="12" y="24" font-size="10" font-weight="700" fill="${escapeXml(accent)}" letter-spacing="0.5">${escapeXml(kindLabel)}</text>
        ${
          drillBadgeLabel
            ? `<rect x="${w - 46}" y="11" width="38" height="16" rx="4" fill="#EFF6FF" stroke="#BFDBFE" stroke-width="0.75"/>
        <text x="${w - 27}" y="22.5" text-anchor="middle" font-size="9" font-weight="700" fill="#1D4ED8">${escapeXml(drillBadgeLabel)}</text>`
            : ""
        }
        <text x="12" y="47" font-size="13" font-weight="600" fill="#0F172A">${escapeXml(uml.data.title)}</text>
        ${
          uml.data.subtitle
            ? `<text x="12" y="68" font-size="11" fill="#475569">${escapeXml(uml.data.subtitle)}</text>`
            : ""
        }
      </g>`;
  }

  if (node.kind === "card") {
    const card = node as CardNode;
    const lines = wrapLines(card.data.body || "", Math.max(18, Math.floor((w - 24) / 7))).slice(0, 6);
    const bodyTspans = lines
      .map(
        (line, i) =>
          `<tspan x="12" y="${78 + i * 18}">${escapeXml(line)}</tspan>`,
      )
      .join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
        <rect x="1" y="1" width="${w - 2}" height="30" rx="7" fill="#F8FAFC"/>
        <line x1="0" y1="31" x2="${w}" y2="31" stroke="#E2E8F0" stroke-width="1"/>
        <text x="12" y="20" font-size="11" font-weight="600" fill="#475569">${escapeXml(
          (card.data.status || "note").replace("_", " ").toUpperCase(),
        )}</text>
        ${
          drillBadgeLabel
            ? `<rect x="${w - 46}" y="7" width="38" height="16" rx="4" fill="#EFF6FF" stroke="#BFDBFE" stroke-width="0.75"/>
        <text x="${w - 27}" y="18.5" text-anchor="middle" font-size="9" font-weight="700" fill="#1D4ED8">${escapeXml(drillBadgeLabel)}</text>`
            : card.data.tag
              ? `<text x="${w - 12}" y="20" text-anchor="end" font-size="11" font-weight="600" fill="#64748B">#${escapeXml(card.data.tag)}</text>`
              : ""
        }
        <text x="12" y="54" font-size="13" font-weight="600" fill="#0F172A">${escapeXml(card.data.title)}</text>
        <text font-size="12" fill="#475569">${bodyTspans}</text>
      </g>`;
  }

  if (node.kind === "checklist" || node.kind === "kanban" || node.kind === "table" || node.kind === "doc.markdown") {
    const title = (node.data as { title: string }).title;
    const tag = node.kind.replace("doc.", "").toUpperCase();
    const summaryLines: string[] = [];
    if (node.kind === "checklist") {
      for (const item of node.data.items.slice(0, 8)) {
        summaryLines.push(`${item.done ? "☑" : "☐"} ${item.text}`);
      }
    } else if (node.kind === "kanban") {
      for (const col of node.data.columns.slice(0, 4)) {
        summaryLines.push(`${col.title} (${col.items.length}): ${col.items.map((i) => i.title).slice(0, 3).join(", ")}`);
      }
    } else if (node.kind === "table") {
      summaryLines.push(node.data.headers.join(" | "));
      for (const r of node.data.rows.slice(0, 6)) summaryLines.push(r.join(" | "));
    } else {
      summaryLines.push(...wrapLines(node.data.markdown, Math.max(22, Math.floor((w - 24) / 7))).slice(0, 8));
    }
    const tspans = summaryLines
      .map((line, i) => `<tspan x="12" y="${58 + i * 18}">${escapeXml(line.slice(0, 64))}</tspan>`)
      .join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
        <rect x="1" y="1" width="${w - 2}" height="32" rx="7" fill="#F8FAFC"/>
        <line x1="0" y1="33" x2="${w}" y2="33" stroke="#E2E8F0" stroke-width="1"/>
        <text x="12" y="21" font-size="12" font-weight="600" fill="#0F172A">${escapeXml(title)}</text>
        <text x="${w - 12}" y="21" text-anchor="end" font-size="10" font-weight="700" fill="#64748B">${escapeXml(tag)}</text>
        <text font-size="11.5" fill="#334155">${tspans}</text>
      </g>`;
  }

  if (node.kind === "emoji") {
    const size = Math.max(32, Math.round(Math.min(w, h) * 0.56));
    const bg = node.data.bgTint
      ? `<rect width="${w}" height="${h}" rx="12" fill="${escapeXml(node.data.bgTint)}"/>`
      : "";
    const labelSvg = node.data.label
      ? `<text x="${w / 2}" y="${h - 8}" text-anchor="middle" font-size="11" fill="#475569">${escapeXml(node.data.label)}</text>`
      : "";
    return `
      <g transform="translate(${x}, ${y})">
        ${bg}
        <text x="${w / 2}" y="${h / 2 + size * 0.34}" text-anchor="middle" font-size="${size}">${escapeXml(node.data.emoji)}</text>
        ${labelSvg}
      </g>`;
  }

  if (node.kind === "media") {
    const capH = node.data.caption ? 24 : 0;
    const imgH = Math.max(20, h - capH);
    const captionSvg = node.data.caption
      ? `<text x="10" y="${h - 8}" font-size="11" fill="#475569">${escapeXml(node.data.caption)}</text>`
      : "";
    const safePreserve = node.data.fit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
    const resolvedSrc = mediaSrcOverrides?.get(node.data.src) ?? node.data.src;
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
        <image href="${escapeXml(resolvedSrc)}" x="0" y="0" width="${w}" height="${imgH}" preserveAspectRatio="${safePreserve}"/>
        ${captionSvg}
      </g>`;
  }

  if (node.kind === "code") {
    const lines = node.data.code.split(/\r?\n/).slice(0, 10);
    const tspans = lines
      .map((l, i) => `<tspan x="12" y="${50 + i * 16}">${escapeXml(l.slice(0, 64))}</tspan>`)
      .join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#0F172A" stroke="#334155" stroke-width="1"/>
        <rect x="0" y="0" width="${w}" height="30" rx="8" fill="#1E293B"/>
        <text x="12" y="20" font-size="11.5" font-weight="600" fill="#E2E8F0">${escapeXml(node.data.title)}</text>
        <text x="${w - 12}" y="20" text-anchor="end" font-size="10" font-weight="700" fill="#38BDF8">${escapeXml(node.data.language.toUpperCase())}</text>
        <text font-size="11" font-family="ui-monospace, monospace" fill="#CBD5E1">${tspans}</text>
      </g>`;
  }

  if (node.kind === "callout") {
    const palette: Record<string, { bg: string; bar: string; ink: string }> = {
      info: { bg: "#EFF6FF", bar: "#2563EB", ink: "#1E3A8A" },
      tip: { bg: "#ECFDF5", bar: "#059669", ink: "#064E3B" },
      warning: { bg: "#FFFBEB", bar: "#D97706", ink: "#78350F" },
      danger: { bg: "#FEF2F2", bar: "#DC2626", ink: "#7F1D1D" },
      note: { bg: "#F8FAFC", bar: "#475569", ink: "#0F172A" },
    };
    const p = palette[node.data.tone] ?? palette.info;
    const lines = wrapLines(node.data.body || "", Math.max(20, Math.floor((w - 28) / 7))).slice(0, 5);
    const tspans = lines
      .map((l, i) => `<tspan x="16" y="${50 + i * 17}">${escapeXml(l)}</tspan>`)
      .join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="${p.bg}" stroke="${p.bar}" stroke-width="1"/>
        <rect width="5" height="${h}" rx="2" fill="${p.bar}"/>
        <text x="16" y="26" font-size="12.5" font-weight="700" fill="${p.ink}">${escapeXml(node.data.title)}</text>
        <text font-size="11.5" fill="${p.ink}">${tspans}</text>
      </g>`;
  }

  if (node.kind === "section") {
    const dash = node.data.dashed ? ` stroke-dasharray="6 4"` : "";
    const provMeta = node.data.provider ? CLOUD_PROVIDER_BY_ID[node.data.provider] : undefined;
    const prefix = provMeta ? `${provMeta.shortName} · ` : "";
    const subtitle = node.data.subtitle?.trim() || "";
    const pillH = subtitle ? 36 : 22;
    const estTopW = (prefix.length + node.data.label.length) * 6.8 + 22;
    const estSubW = subtitle ? subtitle.length * 5.8 + 22 : 0;
    const pillW = Math.min(Math.max(40, w - 20), Math.max(84, estTopW, estSubW));
    const items = node.data.items ?? [];
    let chipsSvg = "";
    if (items.length > 0 && h >= pillH + 38) {
      const chipY = h - 28;
      let cx = 10;
      const chipEls: string[] = [
        `<text x="${cx}" y="${chipY + 13}" font-size="9.5" font-weight="700" fill="#475569">Inside:</text>`,
      ];
      cx += 40;
      for (const item of items) {
        const cw = Math.max(28, Math.round(item.length * 6.1 + 14));
        if (cx + cw > w - 12) break;
        chipEls.push(
          `<rect x="${cx}" y="${chipY}" width="${cw}" height="18" rx="9" fill="#FFFFFF" fill-opacity="0.92" stroke="${escapeXml(node.data.borderColor)}" stroke-width="0.9"/>`,
          `<text x="${cx + cw / 2}" y="${chipY + 12.5}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1E293B">${escapeXml(item)}</text>`,
        );
        cx += cw + 5;
      }
      chipsSvg = chipEls.join("");
    }
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="10" fill="${escapeXml(node.data.tint)}" fill-opacity="0.55" stroke="${escapeXml(node.data.borderColor)}" stroke-width="1.5"${dash}/>
        <rect x="10" y="8" width="${pillW}" height="${pillH}" rx="6" fill="#FFFFFF" stroke="${escapeXml(node.data.borderColor)}" stroke-width="1"/>
        <text x="19" y="23" font-size="11" font-weight="700" fill="#1E293B">${
          provMeta
            ? `<tspan fill="${escapeXml(provMeta.color)}">${escapeXml(provMeta.shortName)}</tspan> · `
            : ""
        }${escapeXml(node.data.label)}</text>
        ${
          subtitle
            ? `<text x="19" y="37" font-size="9.5" font-weight="500" fill="#64748B">${escapeXml(subtitle)}</text>`
            : ""
        }
        ${chipsSvg}
      </g>`;
  }

  if (node.kind === "timeline") {
    const count = Math.max(1, node.data.milestones.length);
    const stepW = (w - 32) / count;
    const msSvg = node.data.milestones
      .map((m, i) => {
        const cx = 16 + i * stepW + stepW / 2;
        const dot = m.status === "done" ? "#059669" : m.status === "active" ? "#2563EB" : m.status === "blocked" ? "#DC2626" : "#94A3B8";
        return `<circle cx="${cx}" cy="64" r="6" fill="${dot}"/>
          <text x="${cx}" y="90" text-anchor="middle" font-size="11" font-weight="600" fill="#0F172A">${escapeXml(m.title.slice(0, 18))}</text>
          <text x="${cx}" y="108" text-anchor="middle" font-size="10" fill="#64748B">${escapeXml(m.date)}</text>`;
      })
      .join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1"/>
        <text x="14" y="24" font-size="12.5" font-weight="600" fill="#0F172A">${escapeXml(node.data.title)}</text>
        <line x1="24" y1="64" x2="${w - 24}" y2="64" stroke="#CBD5E1" stroke-width="2"/>
        ${msSvg}
      </g>`;
  }

  if (node.kind === "html.widget") {
    const accent = node.data.accentColor || "#2563EB";
    const desc = node.data.description || "Interactive HTML widget (sandboxed on live canvas)";
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <rect x="14" y="16" width="118" height="18" rx="9" fill="#EFF6FF" stroke="#BFDBFE" stroke-width="1"/>
        <text x="24" y="29" font-size="9.5" font-weight="700" fill="#1D4ED8">▶ INTERACTIVE HTML</text>
        <text x="14" y="54" font-size="13.5" font-weight="700" fill="#0F172A">${escapeXml(node.data.title)}</text>
        <text x="14" y="74" font-size="11" fill="#475569">${escapeXml(desc.slice(0, 72))}</text>
        <rect x="14" y="92" width="${Math.max(40, w - 28)}" height="${Math.max(30, h - 108)}" rx="6" fill="#F8FAFC" stroke="#CBD5E1" stroke-dasharray="4 3"/>
        <text x="${w / 2}" y="${92 + Math.max(30, h - 108) / 2 + 4}" text-anchor="middle" font-size="11" fill="#64748B">Open live board to play / interact</text>
      </g>`;
  }

  if (node.kind === "adr.card") {
    const d = node.data;
    const accent = d.status === "accepted" ? "#059669" : d.status === "proposed" ? "#D97706" : d.status === "superseded" ? "#E11D48" : "#475569";
    const decLines = wrapLines(d.decision || d.context || "", Math.max(24, Math.floor((w - 28) / 6.5))).slice(0, 6);
    const tspans = decLines.map((ln, i) => `<tspan x="14" y="${84 + i * 16}">${escapeXml(ln)}</tspan>`).join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <text x="14" y="24" font-size="10" font-weight="700" fill="${accent}">${escapeXml(d.adrNumber)} · ${escapeXml(d.status.toUpperCase())}</text>
        <text x="14" y="44" font-size="13" font-weight="700" fill="#0F172A">${escapeXml(d.title.slice(0, 48))}</text>
        <text x="14" y="64" font-size="9.5" font-weight="700" fill="#64748B">DECISION</text>
        <text font-size="11" fill="#334155">${tspans}</text>
        <text x="14" y="${h - 14}" font-size="10" fill="#64748B">${d.consequences.length} consequence(s) · ${d.alternatives.length} alternative(s)</text>
      </g>`;
  }

  if (node.kind === "evidence.card") {
    const d = node.data;
    const accent = d.claimKind === "observed_fact" ? "#059669" : d.claimKind === "synthetic_example" ? "#7C3AED" : d.claimKind === "hypothesis" ? "#D97706" : "#475569";
    const ratio = d.numerator || d.denominator ? `${d.numerator || "—"} / ${d.denominator || "missing denominator"}` : "";
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <text x="14" y="24" font-size="10" font-weight="700" fill="${accent}">${escapeXml(d.panelRole.toUpperCase())} · ${escapeXml(d.claimKind.replace(/_/g, " ").toUpperCase())}</text>
        <text x="14" y="44" font-size="13" font-weight="700" fill="#0F172A">${escapeXml(d.title.slice(0, 46))}</text>
        ${ratio ? `<text x="14" y="72" font-size="15" font-weight="700" fill="#0F172A">${escapeXml(ratio)}</text>` : ""}
        <text x="14" y="96" font-size="10.5" font-weight="700" fill="#334155">GATE: ${escapeXml(d.gate.toUpperCase())}</text>
        ${d.reversingAssumption ? `<text x="14" y="118" font-size="10.5" fill="#78350F">Flip if: ${escapeXml(d.reversingAssumption.slice(0, 56))}</text>` : ""}
        <text x="14" y="${h - 14}" font-size="10" fill="#64748B">Source: ${escapeXml((d.source || "unset").slice(0, 42))}</text>
      </g>`;
  }

  if (node.kind === "er.entity") {
    const d = node.data;
    const accent = d.accentColor || "#0F766E";
    const header = d.schemaName ? `${d.schemaName}.${d.title}` : d.title;
    const rows = d.columns.slice(0, 10).map((col, i) => {
      const tag = col.pk ? "PK" : col.fk ? "FK" : col.unique ? "UQ" : "";
      const yRow = 56 + i * 22;
      return `<text x="12" y="${yRow}" font-size="9.5" font-weight="700" fill="${col.pk ? "#B45309" : "#1D4ED8"}">${tag}</text>
        <text x="36" y="${yRow}" font-size="11" font-weight="600" fill="#0F172A" font-family="ui-monospace,monospace">${escapeXml(col.name.slice(0, 22))}</text>
        <text x="${w - 12}" y="${yRow}" text-anchor="end" font-size="10" fill="#475569" font-family="ui-monospace,monospace">${escapeXml(col.dataType.slice(0, 14))}</text>`;
    }).join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="32" rx="8" fill="${accent}18"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <text x="12" y="21" font-size="12" font-weight="700" fill="#0F172A" font-family="ui-monospace,monospace">${escapeXml(header.slice(0, 32))}</text>
        ${rows}
      </g>`;
  }

  if (node.kind === "diagram.sequence") {
    const d = node.data;
    const accent = d.accentColor || "#2563EB";
    const pCount = Math.max(2, d.participants.length);
    const colW = (w - 28) / pCount;
    const lifelines = d.participants.map((p, i) => {
      const cx = 14 + i * colW + colW / 2;
      return `<rect x="${cx - 38}" y="42" width="76" height="20" rx="4" fill="#F8FAFC" stroke="${accent}" stroke-width="1"/>
        <text x="${cx}" y="55" text-anchor="middle" font-size="9" font-weight="700" fill="#0F172A">${escapeXml(p.name.slice(0, 12))}</text>
        <line x1="${cx}" y1="62" x2="${cx}" y2="${h - 14}" stroke="#CBD5E1" stroke-dasharray="3 3"/>`;
    }).join("");
    const xById = new Map(d.participants.map((p, i) => [p.id, 14 + i * colW + colW / 2]));
    const msgs = d.messages.slice(0, 7).map((m, i) => {
      const x1 = xById.get(m.from) ?? 40;
      const x2 = xById.get(m.to) ?? w - 40;
      const my = 86 + i * 28;
      const col = m.kind === "error" ? "#DC2626" : m.kind === "timeout" ? "#D97706" : m.kind === "async" ? "#7C3AED" : "#2563EB";
      return `<line x1="${x1}" y1="${my}" x2="${x2}" y2="${my}" stroke="${col}" stroke-width="1.4"/>
        <text x="${(x1 + x2) / 2}" y="${my - 4}" text-anchor="middle" font-size="8.5" fill="#334155">${i + 1}. ${escapeXml(m.label.slice(0, 24))}</text>`;
    }).join("");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <text x="14" y="24" font-size="12" font-weight="700" fill="#0F172A">${escapeXml(d.title.slice(0, 48))}</text>
        ${lifelines}
        ${msgs}
      </g>`;
  }

  if (node.kind === "diagram.state") {
    const d = node.data;
    const accent = d.accentColor || "#7C3AED";
    const summary = d.states.map((s) => s.label).join(" → ");
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <text x="14" y="22" font-size="9.5" font-weight="700" fill="${accent}">STATE MACHINE · ${d.states.length} STATES</text>
        <text x="14" y="42" font-size="13" font-weight="700" fill="#0F172A">${escapeXml(d.title.slice(0, 46))}</text>
        <text x="14" y="68" font-size="10.5" fill="#334155">${escapeXml(summary.slice(0, 68))}</text>
        <text x="14" y="${h - 14}" font-size="10" fill="#64748B">${d.transitions.length} transition(s) · Open live board to walk states</text>
      </g>`;
  }

  if (node.kind === "animation.shot") {
    const d = node.data;
    const accent = d.status === "approved" ? "#059669" : "#2563EB";
    return `
      <g transform="translate(${x}, ${y})">
        <rect width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.2"/>
        <rect width="${w}" height="4" rx="2" fill="${accent}"/>
        <text x="14" y="22" font-size="9.5" font-weight="700" fill="${accent}">${escapeXml(d.shotCode)} · ${d.durationSec.toFixed(1)}s · ${d.fps}fps · ${escapeXml(d.aspectRatio)} · ${escapeXml(d.status.toUpperCase())}</text>
        <text x="14" y="42" font-size="13" font-weight="700" fill="#0F172A">${escapeXml(d.title.slice(0, 44))}</text>
        <rect x="14" y="54" width="${Math.max(40, w - 28)}" height="${Math.max(40, Math.round(h * 0.44))}" rx="6" fill="#F1F5F9" stroke="#CBD5E1"/>
        <text x="${w / 2}" y="${54 + Math.round(h * 0.22) + 4}" text-anchor="middle" font-size="11" fill="#64748B">${escapeXml(d.lookStyle || "Storyboard frame")}</text>
        <text x="14" y="${h - 46}" font-size="10" fill="#334155">CAM: ${escapeXml(d.cameraCue.slice(0, 48))}</text>
        <text x="14" y="${h - 30}" font-size="10" fill="#0F172A">ACT: ${escapeXml(d.actionCue.slice(0, 48))}</text>
        <text x="14" y="${h - 14}" font-size="10" fill="#1E3A8A">NEXT: ${escapeXml(d.carryOverState.slice(0, 48))}</text>
      </g>`;
  }

  const sticky = node as StickyNode;
  const tone = STICKY_TONES[sticky.data.tone || "amber"];
  const lines = wrapLines(sticky.data.text || "", Math.max(14, Math.floor((w - 24) / 7.5))).slice(0, 8);
  const tspans = lines
    .map(
      (line, i) =>
        `<tspan x="12" y="${30 + i * 20}">${escapeXml(line)}</tspan>`,
    )
    .join("");
  return `
    <g transform="translate(${x}, ${y})">
      <rect width="${w}" height="${h}" rx="6" fill="${tone.bg}" stroke="${tone.border}" stroke-width="1"/>
      <rect width="${w}" height="6" rx="3" fill="${tone.bar}"/>
      <text font-size="13" font-weight="500" fill="${tone.ink}">${tspans}</text>
    </g>`;
}

function renderSvgEdge(params: {
  edge: ConnectorEdge;
  sourceRect: WorldRect;
  targetRect: WorldRect;
  obstacles: WorldRect[];
  claimedLabels: LabelRect[];
  markers: ExportMarkerRegistry;
}): string {
  const { edge, sourceRect, targetRect, obstacles, claimedLabels, markers } = params;
  const a = portAnchor(sourceRect, edge.sourcePort);
  const b = portAnchor(targetRect, edge.targetPort);
  const routed = routeObstacleAvoidingEdge({
    sourceId: edge.source,
    targetId: edge.target,
    sourceX: a.x,
    sourceY: a.y,
    sourcePort: edge.sourcePort,
    targetX: b.x,
    targetY: b.y,
    targetPort: edge.targetPort,
    style: edge.style,
    obstacles,
    label: edge.label,
    claimedLabels,
  });
  const strokeColor = edge.color || "#475569";
  const strokeW = edge.strokeWidth ?? 1.6;
  const startUrl = markers.getMarkerUrl(edge.arrowStart, strokeColor);
  const endUrl = markers.getMarkerUrl(edge.arrowEnd, strokeColor);
  const markerStart = startUrl ? ` marker-start="${startUrl}"` : "";
  const marker = endUrl ? ` marker-end="${endUrl}"` : "";
  const dash =
    edge.strokeStyle === "dotted"
      ? ` stroke-dasharray="2 4"`
      : edge.strokeStyle === "dashed" || edge.dashed
        ? ` stroke-dasharray="6 4"`
        : "";
  const lx = routed.labelX;
  const ly = routed.labelY;
  const labelWidth = edge.label ? Math.max(44, Math.round(edge.label.length * 6.8 + 16)) : 0;
  const labelSvg = edge.label
    ? `<g>
         <rect x="${lx - labelWidth / 2}" y="${ly - 10}"
           width="${labelWidth}" height="20" rx="5"
           fill="#FFFFFF" stroke="${escapeXml(strokeColor)}" stroke-width="1"/>
         <text x="${lx}" y="${ly + 4}" text-anchor="middle" font-size="11" font-weight="500" fill="#334155">${escapeXml(edge.label)}</text>
       </g>`
    : "";

  return `<path d="${routed.path}" fill="none" stroke="${escapeXml(strokeColor)}" stroke-width="${strokeW}"${dash}${markerStart}${marker}/>${labelSvg}`;
}

function buildLocalNodeRects(children: BoardNode[]): {
  rectById: Map<string, WorldRect>;
  obstacles: WorldRect[];
} {
  const rectById = new Map<string, WorldRect>();
  const obstacles: WorldRect[] = [];
  for (const n of children) {
    const rect: WorldRect = {
      id: n.id,
      x: n.position.x,
      y: n.position.y,
      w: n.size.width,
      h: n.size.height,
    };
    rectById.set(n.id, rect);
    if (n.kind !== "section") {
      obstacles.push(rect);
    }
  }
  return { rectById, obstacles };
}

export function buildFrameSvg(
  doc: BoardDocument,
  frameId: string,
  embeddedFontCss = "",
  mediaSrcOverrides?: ReadonlyMap<string, string>,
): {
  svg: string;
  frame: FrameNode;
  filenameBase: string;
} {
  const map = indexNodes(doc.nodes);
  const target = map.get(frameId);
  if (!target || target.kind !== "frame") {
    throw new Error(`Frame "${frameId}" not found.`);
  }

  const w = target.size.width;
  const h = target.size.height;
  const children = sortExportChildren(doc.nodes.filter((n) => n.parentId === frameId));
  const childIds = new Set(children.map((c) => c.id));
  const internalEdges = doc.edges.filter(
    (e) => childIds.has(e.source) && childIds.has(e.target),
  );
  const orderLabel = String(target.data.order + 1).padStart(2, "0");

  const { rectById, obstacles } = buildLocalNodeRects(children);
  const claimedLabels: LabelRect[] = [];
  const markers = createExportMarkerRegistry("exp");
  const frameOrderById = new Map(
    doc.nodes
      .filter((n): n is FrameNode => n.kind === "frame")
      .map((f) => [f.id, String(f.data.order + 1).padStart(2, "0")]),
  );

  const nodesSvg = children
    .map((c) => renderSvgNode(c, mediaSrcOverrides, frameOrderById))
    .join("\n");
  const edgesSvg = internalEdges
    .map((e) => {
      const s = rectById.get(e.source);
      const t = rectById.get(e.target);
      if (!s || !t) return "";
      return renderSvgEdge({
        edge: e,
        sourceRect: s,
        targetRect: t,
        obstacles,
        claimedLabels,
        markers,
      });
    })
    .join("\n");

  const bodyClip = target.data.clipContent
    ? ` clip-path="url(#frame-body-clip)"`
    : "";

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <clipPath id="frame-body-clip">
      <rect x="0" y="${FRAME_HEADER_HEIGHT}" width="${w}" height="${Math.max(0, h - FRAME_HEADER_HEIGHT)}"/>
    </clipPath>
    ${markers.renderDefs()}
  </defs>
  <style>
    ${embeddedFontCss}
    text { font-family: "Inter", "Noto Sans Thai", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  </style>
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="8"
    fill="${escapeXml(target.data.fill)}" stroke="${escapeXml(target.data.borderColor)}" stroke-width="1"/>
  <rect x="1" y="1" width="${w - 2}" height="${FRAME_HEADER_HEIGHT - 1}" rx="7" fill="#F8FAFC"/>
  <line x1="0" y1="${FRAME_HEADER_HEIGHT}" x2="${w}" y2="${FRAME_HEADER_HEIGHT}" stroke="#E2E8F0" stroke-width="1"/>
  <rect x="12" y="10" width="28" height="20" rx="4" fill="#EFF6FF"/>
  <text x="26" y="24" text-anchor="middle" font-size="11" font-weight="700" fill="#2563EB">${orderLabel}</text>
  <text x="48" y="25" font-size="13" font-weight="600" fill="#0F172A">${escapeXml(target.data.title)}</text>
  <g${bodyClip}>
    ${nodesSvg}
    ${edgesSvg}
  </g>
</svg>`;

  const slug =
    target.data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || `frame-${orderLabel}`;
  return { svg, frame: target, filenameBase: `frameboard-${slug}` };
}

function triggerDownload(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Feature #5: Collects same-origin @fontsource Inter + Noto Sans Thai .woff2
 * rules and embeds them as base64 data URIs inside exported standalone SVGs
 * so Thai diacritics render identically even on machines without local fonts.
 */
let cachedFontCssPromise: Promise<string> | null = null;

async function collectEmbeddedFontCss(): Promise<string> {
  if (cachedFontCssPromise) return cachedFontCssPromise;
  cachedFontCssPromise = (async () => {
    const snippets: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const family = rule.style.getPropertyValue("font-family").replace(/['"]/g, "");
        if (!/^(Inter|Noto Sans Thai)$/i.test(family)) continue;
        const srcText = rule.style.getPropertyValue("src");
        // Prefer compact woff2 for Thai + Latin subsets only.
        const urlMatch = srcText.match(/url\(["']?([^"')]+(?:thai|latin)-[^"')]*\.woff2)["']?\)/i);
        if (!urlMatch) continue;
        try {
          const resolvedUrl = new URL(urlMatch[1], sheet.href || document.baseURI).href;
          const resp = await fetch(resolvedUrl);
          if (!resp.ok) continue;
          const buf = await resp.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let bin = "";
          for (let i = 0; i < bytes.length; i += 1) {
            bin += String.fromCharCode(bytes[i]);
          }
          const b64 = btoa(bin);
          const weight = rule.style.getPropertyValue("font-weight") || "400";
          const unicodeRange = rule.style.getPropertyValue("unicode-range");
          snippets.push(
            `@font-face { font-family: "${family}"; font-weight: ${weight}; font-style: normal; ${
              unicodeRange ? `unicode-range: ${unicodeRange};` : ""
            } src: url("data:font/woff2;base64,${b64}") format("woff2"); }`,
          );
        } catch {
          // Skip unreadable font entry cleanly.
        }
      }
    }
    const result = snippets.join("\n");
    if (!result) {
      cachedFontCssPromise = null;
    }
    return result;
  })();
  return cachedFontCssPromise;
}

async function inlineSameOriginMedia(
  doc: BoardDocument,
  frameId: string,
): Promise<Map<string, string>> {
  const overrides = new Map<string, string>();
  const srcs = new Set<string>();
  for (const n of doc.nodes) {
    if (n.parentId === frameId && n.kind === "media" && n.data.src.startsWith("/api/media/")) {
      srcs.add(n.data.src);
    }
  }
  await Promise.all(
    Array.from(srcs).map(async (src) => {
      try {
        const resp = await fetch(src);
        if (!resp.ok) return;
        const mime = resp.headers.get("content-type")?.split(";")[0].trim() || "application/octet-stream";
        if (!/^image\/(gif|png|jpeg|webp)$/i.test(mime)) return;
        const bytes = new Uint8Array(await resp.arrayBuffer());
        let bin = "";
        for (let i = 0; i < bytes.length; i += 1) {
          bin += String.fromCharCode(bytes[i]);
        }
        overrides.set(src, `data:${mime};base64,${btoa(bin)}`);
      } catch {
        // Leave original src untouched if blob cannot be fetched.
      }
    }),
  );
  return overrides;
}

export async function exportFrameAsSvg(doc: BoardDocument, frameId: string): Promise<void> {
  const [fontCss, mediaOverrides] = await Promise.all([
    collectEmbeddedFontCss(),
    inlineSameOriginMedia(doc, frameId),
  ]);
  const { svg, filenameBase } = buildFrameSvg(doc, frameId, fontCss, mediaOverrides);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const slug = filenameBase.replace(/^frameboard-/, "");
  triggerDownload(url, `${slug}.frameboard.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Renders an unzoomed offscreen HTML frame mirror so browser-loaded @fontsource
 * Thai/Latin fonts inline reliably at >= 2x resolution via html-to-image.
 */
function buildOffscreenFrameDom(doc: BoardDocument, frame: FrameNode): HTMLDivElement {
  const w = frame.size.width;
  const h = frame.size.height;
  const orderLabel = String(frame.data.order + 1).padStart(2, "0");

  const root = document.createElement("div");
  root.style.position = "relative";
  root.style.width = `${w}px`;
  root.style.height = `${h}px`;
  root.style.background = frame.data.fill;
  root.style.border = `1px solid ${frame.data.borderColor}`;
  root.style.borderRadius = "8px";
  root.style.fontFamily = '"Inter", "Noto Sans Thai", sans-serif';
  root.style.overflow = "hidden";
  root.style.boxSizing = "border-box";

  const header = document.createElement("div");
  header.style.height = `${FRAME_HEADER_HEIGHT}px`;
  header.style.background = "#F8FAFC";
  header.style.borderBottom = "1px solid #E2E8F0";
  header.style.display = "flex";
  header.style.alignItems = "center";
  header.style.gap = "8px";
  header.style.padding = "0 12px";

  const badge = document.createElement("span");
  badge.textContent = orderLabel;
  badge.style.fontSize = "11px";
  badge.style.fontWeight = "700";
  badge.style.color = "#2563EB";
  badge.style.background = "#EFF6FF";
  badge.style.padding = "2px 6px";
  badge.style.borderRadius = "4px";
  header.appendChild(badge);

  const title = document.createElement("span");
  title.textContent = frame.data.title;
  title.style.fontSize = "13px";
  title.style.fontWeight = "600";
  title.style.color = "#0F172A";
  title.style.lineHeight = "1.5";
  header.appendChild(title);
  root.appendChild(header);

  const body = document.createElement("div");
  body.style.position = "absolute";
  body.style.inset = `${FRAME_HEADER_HEIGHT}px 0 0 0`;
  body.style.overflow = frame.data.clipContent ? "hidden" : "visible";
  root.appendChild(body);

  const children = sortExportChildren(doc.nodes.filter((n) => n.parentId === frame.id));
  const childIds = new Set(children.map((c) => c.id));
  const domFrameOrderById = new Map(
    doc.nodes
      .filter((n): n is FrameNode => n.kind === "frame")
      .map((f) => [f.id, String(f.data.order + 1).padStart(2, "0")]),
  );

  for (const child of children) {
    const el = document.createElement("div");
    el.style.position = "absolute";
    el.style.left = `${child.position.x}px`;
    el.style.top = `${child.position.y - FRAME_HEADER_HEIGHT}px`;
    el.style.width = `${child.size.width}px`;
    el.style.height = `${child.size.height}px`;
    el.style.boxSizing = "border-box";
    el.style.lineHeight = "1.5";

    if (child.kind === "uml.decision") {
      const uml = child as UmlNode;
      const svgNs = "http://www.w3.org/2000/svg";
      const polySvg = document.createElementNS(svgNs, "svg");
      polySvg.setAttribute("viewBox", "0 0 100 100");
      polySvg.setAttribute("preserveAspectRatio", "none");
      polySvg.style.position = "absolute";
      polySvg.style.inset = "0";
      polySvg.style.width = "100%";
      polySvg.style.height = "100%";
      const poly = document.createElementNS(svgNs, "polygon");
      poly.setAttribute("points", "50,2 98,50 50,98 2,50");
      poly.setAttribute("fill", "#FFFFFF");
      poly.setAttribute("stroke", uml.data.accentColor || "#B45309");
      poly.setAttribute("stroke-width", "1.75");
      polySvg.appendChild(poly);
      el.appendChild(polySvg);

      const inner = document.createElement("div");
      inner.style.position = "absolute";
      inner.style.inset = "18% 14%";
      inner.style.display = "flex";
      inner.style.flexDirection = "column";
      inner.style.alignItems = "center";
      inner.style.justifyContent = "center";
      inner.style.textAlign = "center";
      const t = document.createElement("div");
      t.textContent = uml.data.title;
      t.style.fontSize = "12px";
      t.style.fontWeight = "600";
      t.style.color = "#0F172A";
      inner.appendChild(t);
      if (uml.data.subtitle) {
        const s = document.createElement("div");
        s.textContent = uml.data.subtitle;
        s.style.fontSize = "10px";
        s.style.color = "#64748B";
        inner.appendChild(s);
      }
      el.appendChild(inner);
    } else if (child.kind.startsWith("uml.")) {
      const uml = child as UmlNode;
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderRadius = "8px";
      el.style.overflow = "hidden";
      const bar = document.createElement("div");
      bar.style.height = "4px";
      bar.style.background = uml.data.accentColor || "#2563EB";
      el.appendChild(bar);
      const wrap = document.createElement("div");
      wrap.style.padding = "10px 12px";
      const k = document.createElement("div");
      k.style.display = "flex";
      k.style.alignItems = "center";
      k.style.justifyContent = "space-between";
      k.style.gap = "4px";
      const kText = document.createElement("span");
      kText.textContent = uml.data.serviceLabel
        ? `${uml.data.provider ? `${uml.data.provider.toUpperCase()} · ` : ""}${uml.data.serviceLabel.toUpperCase()}`
        : uml.data.icon && uml.data.icon !== "none"
          ? `${child.kind.replace("uml.", "").toUpperCase()} · ${uml.data.icon.replace(/^logo-/, "").toUpperCase()}`
          : child.kind.replace("uml.", "").toUpperCase();
      kText.style.fontSize = "10px";
      kText.style.fontWeight = "700";
      kText.style.color = uml.data.accentColor || "#2563EB";
      k.appendChild(kText);
      const umlTfOrder = uml.data.targetFrameId
        ? domFrameOrderById.get(uml.data.targetFrameId)
        : undefined;
      if (umlTfOrder) {
        const badge = document.createElement("span");
        badge.textContent = `↗ F${umlTfOrder}`;
        badge.style.fontSize = "9px";
        badge.style.fontWeight = "700";
        badge.style.color = "#1D4ED8";
        badge.style.background = "#EFF6FF";
        badge.style.border = "1px solid #BFDBFE";
        badge.style.borderRadius = "4px";
        badge.style.padding = "1px 4px";
        badge.style.flexShrink = "0";
        k.appendChild(badge);
      }
      wrap.appendChild(k);
      const t = document.createElement("div");
      t.textContent = uml.data.title;
      t.style.fontSize = "13px";
      t.style.fontWeight = "600";
      t.style.color = "#0F172A";
      wrap.appendChild(t);
      if (uml.data.subtitle) {
        const s = document.createElement("div");
        s.textContent = uml.data.subtitle;
        s.style.fontSize = "11px";
        s.style.color = "#475569";
        wrap.appendChild(s);
      }
      el.appendChild(wrap);
    } else if (child.kind === "card") {
      const card = child as CardNode;
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderRadius = "8px";
      el.style.overflow = "hidden";
      const ch = document.createElement("div");
      ch.style.padding = "7px 12px";
      ch.style.background = "#F8FAFC";
      ch.style.borderBottom = "1px solid #E2E8F0";
      ch.style.display = "flex";
      ch.style.justifyContent = "space-between";
      ch.style.fontSize = "11px";
      ch.style.fontWeight = "600";
      ch.style.color = "#475569";
      const st = document.createElement("span");
      st.textContent = (card.data.status || "note").replace("_", " ").toUpperCase();
      ch.appendChild(st);
      const cardTfOrder = card.data.targetFrameId
        ? domFrameOrderById.get(card.data.targetFrameId)
        : undefined;
      if (cardTfOrder) {
        const badge = document.createElement("span");
        badge.textContent = `↗ F${cardTfOrder}`;
        badge.style.fontSize = "9px";
        badge.style.fontWeight = "700";
        badge.style.color = "#1D4ED8";
        badge.style.background = "#EFF6FF";
        badge.style.border = "1px solid #BFDBFE";
        badge.style.borderRadius = "4px";
        badge.style.padding = "1px 4px";
        ch.appendChild(badge);
      } else if (card.data.tag) {
        const tg = document.createElement("span");
        tg.textContent = `#${card.data.tag}`;
        ch.appendChild(tg);
      }
      el.appendChild(ch);
      const cb = document.createElement("div");
      cb.style.padding = "10px 12px";
      const ct = document.createElement("div");
      ct.textContent = card.data.title;
      ct.style.fontSize = "13px";
      ct.style.fontWeight = "600";
      ct.style.color = "#0F172A";
      ct.style.marginBottom = "4px";
      cb.appendChild(ct);
      const cbody = document.createElement("div");
      cbody.textContent = card.data.body;
      cbody.style.fontSize = "12px";
      cbody.style.color = "#475569";
      cbody.style.whiteSpace = "pre-wrap";
      cb.appendChild(cbody);
      el.appendChild(cb);
    } else if (
      child.kind === "checklist" ||
      child.kind === "kanban" ||
      child.kind === "table" ||
      child.kind === "doc.markdown"
    ) {
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderRadius = "8px";
      el.style.overflow = "hidden";
      el.style.display = "flex";
      el.style.flexDirection = "column";
      const ch = document.createElement("div");
      ch.style.padding = "7px 12px";
      ch.style.background = "#F8FAFC";
      ch.style.borderBottom = "1px solid #E2E8F0";
      ch.style.fontSize = "12px";
      ch.style.fontWeight = "600";
      ch.style.color = "#0F172A";
      ch.style.display = "flex";
      ch.style.justifyContent = "space-between";
      const t = document.createElement("span");
      t.textContent = (child.data as { title: string }).title;
      const b = document.createElement("span");
      b.textContent = child.kind.replace("doc.", "").toUpperCase();
      b.style.fontSize = "10px";
      b.style.color = "#64748B";
      ch.append(t, b);
      el.appendChild(ch);

      const content = document.createElement("div");
      content.style.padding = "8px 12px";
      content.style.fontSize = "11.5px";
      content.style.color = "#334155";
      content.style.whiteSpace = "pre-wrap";
      if (child.kind === "checklist") {
        content.textContent = child.data.items.map((i) => `${i.done ? "☑" : "☐"} ${i.text}`).join("\n");
      } else if (child.kind === "kanban") {
        content.textContent = child.data.columns
          .map((c) => `${c.title}: ${c.items.map((i) => i.title).join(", ") || "—"}`)
          .join("\n");
      } else if (child.kind === "table") {
        content.textContent = [
          child.data.headers.join(" | "),
          ...child.data.rows.map((r) => r.join(" | ")),
        ].join("\n");
      } else {
        content.textContent = child.data.markdown;
      }
      el.appendChild(content);
    } else if (child.kind === "emoji") {
      el.style.display = "flex";
      el.style.flexDirection = "column";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      if (child.data.bgTint) {
        el.style.background = child.data.bgTint;
        el.style.borderRadius = "12px";
      }
      const g = document.createElement("div");
      g.textContent = child.data.emoji;
      g.style.fontSize = `${Math.max(32, Math.round(Math.min(child.size.width, child.size.height) * 0.56))}px`;
      g.style.lineHeight = "1.05";
      el.appendChild(g);
      if (child.data.label) {
        const lbl = document.createElement("div");
        lbl.textContent = child.data.label;
        lbl.style.fontSize = "11px";
        lbl.style.color = "#475569";
        el.appendChild(lbl);
      }
    } else if (child.kind === "media") {
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderRadius = "8px";
      el.style.overflow = "hidden";
      el.style.display = "flex";
      el.style.flexDirection = "column";
      const img = document.createElement("img");
      img.src = child.data.src;
      img.alt = child.data.alt;
      img.style.width = "100%";
      img.style.flex = "1";
      img.style.minHeight = "0";
      img.style.objectFit = child.data.fit || "contain";
      el.appendChild(img);
      if (child.data.caption) {
        const cap = document.createElement("div");
        cap.textContent = child.data.caption;
        cap.style.fontSize = "11px";
        cap.style.padding = "4px 8px";
        cap.style.color = "#475569";
        cap.style.background = "#F8FAFC";
        cap.style.borderTop = "1px solid #E2E8F0";
        el.appendChild(cap);
      }
    } else if (child.kind === "code") {
      el.style.background = "#0F172A";
      el.style.border = "1px solid #334155";
      el.style.borderRadius = "8px";
      el.style.overflow = "hidden";
      const hd = document.createElement("div");
      hd.textContent = `${child.data.title} · ${child.data.language.toUpperCase()}`;
      hd.style.fontSize = "11px";
      hd.style.fontWeight = "600";
      hd.style.color = "#E2E8F0";
      hd.style.background = "#1E293B";
      hd.style.padding = "6px 10px";
      el.appendChild(hd);
      const pre = document.createElement("pre");
      pre.textContent = child.data.code;
      pre.style.margin = "0";
      pre.style.padding = "8px 10px";
      pre.style.fontSize = "11px";
      pre.style.color = "#CBD5E1";
      pre.style.fontFamily = "ui-monospace, monospace";
      pre.style.whiteSpace = "pre-wrap";
      el.appendChild(pre);
    } else if (child.kind === "callout") {
      const palette: Record<string, { bg: string; bar: string; ink: string }> = {
        info: { bg: "#EFF6FF", bar: "#2563EB", ink: "#1E3A8A" },
        tip: { bg: "#ECFDF5", bar: "#059669", ink: "#064E3B" },
        warning: { bg: "#FFFBEB", bar: "#D97706", ink: "#78350F" },
        danger: { bg: "#FEF2F2", bar: "#DC2626", ink: "#7F1D1D" },
        note: { bg: "#F8FAFC", bar: "#475569", ink: "#0F172A" },
      };
      const p = palette[child.data.tone] ?? palette.info;
      el.style.background = p.bg;
      el.style.border = `1px solid ${p.bar}`;
      el.style.borderLeft = `5px solid ${p.bar}`;
      el.style.borderRadius = "8px";
      el.style.padding = "10px 12px";
      const t = document.createElement("div");
      t.textContent = child.data.title;
      t.style.fontSize = "12.5px";
      t.style.fontWeight = "700";
      t.style.color = p.ink;
      el.appendChild(t);
      const b = document.createElement("div");
      b.textContent = child.data.body;
      b.style.fontSize = "11.5px";
      b.style.color = p.ink;
      b.style.whiteSpace = "pre-wrap";
      el.appendChild(b);
    } else if (child.kind === "section") {
      const provMeta = child.data.provider ? CLOUD_PROVIDER_BY_ID[child.data.provider] : undefined;
      el.style.background = `${child.data.tint}88`;
      el.style.border = `1.5px ${child.data.dashed ? "dashed" : "solid"} ${child.data.borderColor}`;
      el.style.borderRadius = "10px";
      el.style.padding = "8px 10px";
      el.style.display = "flex";
      el.style.flexDirection = "column";
      el.style.justifyContent = "space-between";

      const pill = document.createElement("div");
      pill.style.alignSelf = "flex-start";
      pill.style.background = "#FFFFFF";
      pill.style.border = `1px solid ${child.data.borderColor}`;
      pill.style.borderRadius = "6px";
      pill.style.padding = "2px 8px";
      pill.style.maxWidth = "100%";

      const topLine = document.createElement("div");
      topLine.style.display = "flex";
      topLine.style.alignItems = "center";
      topLine.style.gap = "5px";
      topLine.style.fontSize = "11px";
      topLine.style.fontWeight = "700";
      topLine.style.color = "#1E293B";
      if (provMeta) {
        const provSpan = document.createElement("span");
        provSpan.textContent = provMeta.shortName;
        provSpan.style.color = provMeta.color;
        topLine.appendChild(provSpan);
      }
      const lblSpan = document.createElement("span");
      lblSpan.textContent = child.data.label;
      topLine.appendChild(lblSpan);
      pill.appendChild(topLine);
      if (child.data.subtitle?.trim()) {
        const sub = document.createElement("div");
        sub.textContent = child.data.subtitle.trim();
        sub.style.fontSize = "9.5px";
        sub.style.fontWeight = "500";
        sub.style.color = "#64748B";
        pill.appendChild(sub);
      }
      el.appendChild(pill);

      const items = child.data.items ?? [];
      if (items.length > 0) {
        const strip = document.createElement("div");
        strip.style.display = "flex";
        strip.style.flexWrap = "wrap";
        strip.style.alignItems = "center";
        strip.style.gap = "4px";
        const insideLbl = document.createElement("span");
        insideLbl.textContent = "Inside:";
        insideLbl.style.fontSize = "9.5px";
        insideLbl.style.fontWeight = "700";
        insideLbl.style.color = "#475569";
        strip.appendChild(insideLbl);
        for (const item of items) {
          const chip = document.createElement("span");
          chip.textContent = item;
          chip.style.fontSize = "9.5px";
          chip.style.fontWeight = "600";
          chip.style.color = "#1E293B";
          chip.style.background = "rgba(255,255,255,0.92)";
          chip.style.border = `1px solid ${child.data.borderColor}`;
          chip.style.borderRadius = "999px";
          chip.style.padding = "1px 7px";
          strip.appendChild(chip);
        }
        el.appendChild(strip);
      }
    } else if (child.kind === "timeline") {
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderRadius = "8px";
      el.style.padding = "10px 12px";
      const t = document.createElement("div");
      t.textContent = `${child.data.title}: ${child.data.milestones.map((m) => `${m.title} (${m.status})`).join(" → ")}`;
      t.style.fontSize = "12px";
      t.style.fontWeight = "600";
      t.style.color = "#0F172A";
      el.appendChild(t);
    } else if (child.kind === "html.widget") {
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderTop = `4px solid ${child.data.accentColor || "#2563EB"}`;
      el.style.borderRadius = "8px";
      el.style.padding = "12px";
      const badge = document.createElement("div");
      badge.textContent = "▶ INTERACTIVE HTML · PLAY";
      badge.style.fontSize = "10px";
      badge.style.fontWeight = "700";
      badge.style.color = "#1D4ED8";
      badge.style.marginBottom = "6px";
      el.appendChild(badge);
      const t = document.createElement("div");
      t.textContent = child.data.title;
      t.style.fontSize = "13px";
      t.style.fontWeight = "700";
      t.style.color = "#0F172A";
      el.appendChild(t);
      if (child.data.description) {
        const d = document.createElement("div");
        d.textContent = child.data.description;
        d.style.fontSize = "11px";
        d.style.color = "#475569";
        d.style.marginTop = "4px";
        el.appendChild(d);
      }
    } else if (
      child.kind === "adr.card" ||
      child.kind === "evidence.card" ||
      child.kind === "er.entity" ||
      child.kind === "diagram.sequence" ||
      child.kind === "diagram.state" ||
      child.kind === "animation.shot"
    ) {
      el.style.background = "#FFFFFF";
      el.style.border = "1px solid #CBD5E1";
      el.style.borderTop = "4px solid #2563EB";
      el.style.borderRadius = "8px";
      el.style.padding = "12px";
      el.style.overflow = "hidden";
      const badge = document.createElement("div");
      badge.style.fontSize = "10px";
      badge.style.fontWeight = "700";
      badge.style.color = "#1D4ED8";
      badge.style.marginBottom = "4px";
      const title = document.createElement("div");
      title.style.fontSize = "13px";
      title.style.fontWeight = "700";
      title.style.color = "#0F172A";
      const body = document.createElement("div");
      body.style.fontSize = "11px";
      body.style.color = "#475569";
      body.style.marginTop = "6px";
      body.style.whiteSpace = "pre-wrap";
      if (child.kind === "adr.card") {
        el.style.borderTopColor = child.data.status === "accepted" ? "#059669" : "#D97706";
        badge.textContent = `${child.data.adrNumber} · ${child.data.status.toUpperCase()}`;
        title.textContent = child.data.title;
        body.textContent = child.data.decision || child.data.context;
      } else if (child.kind === "evidence.card") {
        el.style.borderTopColor = child.data.claimKind === "observed_fact" ? "#059669" : "#7C3AED";
        badge.textContent = `${child.data.panelRole.toUpperCase()} · ${child.data.claimKind.replace(/_/g, " ").toUpperCase()} · GATE: ${child.data.gate.toUpperCase()}`;
        title.textContent = child.data.title;
        body.textContent = `${child.data.numerator ?? "—"} / ${child.data.denominator ?? "missing denominator"}\n${child.data.source ? `Source: ${child.data.source}` : ""}`;
      } else if (child.kind === "er.entity") {
        el.style.borderTopColor = child.data.accentColor || "#0F766E";
        badge.textContent = "ER ENTITY";
        title.textContent = child.data.schemaName ? `${child.data.schemaName}.${child.data.title}` : child.data.title;
        body.textContent = child.data.columns.map((c) => `${c.pk ? "[PK] " : c.fk ? "[FK] " : ""}${c.name}: ${c.dataType}`).join("\n");
      } else if (child.kind === "diagram.sequence") {
        el.style.borderTopColor = child.data.accentColor || "#2563EB";
        badge.textContent = `SEQUENCE · ${child.data.participants.length} ACTORS`;
        title.textContent = child.data.title;
        body.textContent = child.data.messages.map((m, i) => `${i + 1}. ${m.from} → ${m.to}: ${m.label}`).join("\n");
      } else if (child.kind === "diagram.state") {
        el.style.borderTopColor = child.data.accentColor || "#7C3AED";
        badge.textContent = `STATE MACHINE · ${child.data.states.length} STATES`;
        title.textContent = child.data.title;
        body.textContent = child.data.states.map((s) => s.label).join(" → ");
      } else {
        el.style.borderTopColor = child.data.status === "approved" ? "#059669" : "#2563EB";
        badge.textContent = `${child.data.shotCode} · ${child.data.durationSec.toFixed(1)}s · ${child.data.aspectRatio} · ${child.data.status.toUpperCase()}`;
        title.textContent = child.data.title;
        body.textContent = `CAM: ${child.data.cameraCue}\nACT: ${child.data.actionCue}\nNEXT: ${child.data.carryOverState}`;
      }
      el.appendChild(badge);
      el.appendChild(title);
      el.appendChild(body);
    } else {
      const sticky = child as StickyNode;
      const tone = STICKY_TONES[sticky.data.tone || "amber"];
      el.style.background = tone.bg;
      el.style.border = `1px solid ${tone.border}`;
      el.style.borderRadius = "6px";
      el.style.overflow = "hidden";
      const bar = document.createElement("div");
      bar.style.height = "6px";
      bar.style.background = tone.bar;
      el.appendChild(bar);
      const tb = document.createElement("div");
      tb.textContent = sticky.data.text;
      tb.style.padding = "10px 12px";
      tb.style.fontSize = "13px";
      tb.style.fontWeight = "500";
      tb.style.color = tone.ink;
      tb.style.whiteSpace = "pre-wrap";
      el.appendChild(tb);
    }

    body.appendChild(el);
  }

  // Render internal connectors as an overlaid SVG layer inside the frame body.
  const internalEdges = doc.edges.filter(
    (e) => childIds.has(e.source) && childIds.has(e.target),
  );
  if (internalEdges.length > 0) {
    const svgNs = "http://www.w3.org/2000/svg";
    const edgeSvg = document.createElementNS(svgNs, "svg");
    edgeSvg.setAttribute("width", String(w));
    edgeSvg.setAttribute("height", String(h - FRAME_HEADER_HEIGHT));
    edgeSvg.setAttribute(
      "viewBox",
      `0 ${FRAME_HEADER_HEIGHT} ${w} ${h - FRAME_HEADER_HEIGHT}`,
    );
    edgeSvg.style.position = "absolute";
    edgeSvg.style.inset = "0";
    edgeSvg.style.pointerEvents = "none";

    const { rectById, obstacles } = buildLocalNodeRects(children);
    const claimedLabels: LabelRect[] = [];
    const markers = createExportMarkerRegistry("png");

    const g = document.createElementNS(svgNs, "g");
    g.innerHTML = internalEdges
      .map((e) => {
        const s = rectById.get(e.source);
        const t = rectById.get(e.target);
        if (!s || !t) return "";
        return renderSvgEdge({
          edge: e,
          sourceRect: s,
          targetRect: t,
          obstacles,
          claimedLabels,
          markers,
        });
      })
      .join("\n");

    const defs = document.createElementNS(svgNs, "defs");
    defs.innerHTML = markers.renderDefs();
    edgeSvg.appendChild(defs);
    edgeSvg.appendChild(g);
    body.appendChild(edgeSvg);
  }

  return root;
}

async function waitForImages(root: HTMLElement, timeoutMs = 3000): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  if (imgs.length === 0) return;
  const allLoaded = Promise.all(
    imgs.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          img.addEventListener("load", () => resolve(), { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        });
      }
      if (typeof img.decode === "function") {
        await img.decode().catch(() => {});
      }
    }),
  );
  await Promise.race([
    allLoaded,
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}

export async function exportFrameAsPng(
  doc: BoardDocument,
  frameId: string,
): Promise<void> {
  const { frame, filenameBase } = buildFrameSvg(doc, frameId);
  if (document.fonts) {
    await document.fonts.ready;
  }

  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-10000px";
  host.style.top = "0";
  host.style.zIndex = "-1";
  const mirror = buildOffscreenFrameDom(doc, frame);
  host.appendChild(mirror);
  document.body.appendChild(host);

  try {
    await waitForImages(mirror, 3000);
    const dataUrl = await toPng(mirror, {
      pixelRatio: 2,
      cacheBust: false,
      backgroundColor: frame.data.fill,
    });
    triggerDownload(dataUrl, `${filenameBase}.png`);
  } finally {
    host.remove();
  }
}

export async function exportFrameAsPdf(
  doc: BoardDocument,
  frameId: string,
): Promise<void> {
  const [fontCss, mediaOverrides] = await Promise.all([
    collectEmbeddedFontCss(),
    inlineSameOriginMedia(doc, frameId),
  ]);
  const { svg, frame, filenameBase } = buildFrameSvg(doc, frameId, fontCss, mediaOverrides);
  if (document.fonts) {
    await document.fonts.ready;
  }

  const w = frame.size.width;
  const h = frame.size.height;
  const popup = window.open("", "_blank", `width=${w + 60},height=${h + 80}`);
  if (!popup) {
    throw new Error("Popup blocked while preparing PDF print view.");
  }

  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((el) => el.outerHTML)
    .join("\n");

  popup.document.open();
  popup.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <base href="${escapeXml(window.location.origin)}/" />
    <title>${escapeXml(filenameBase)}</title>
    ${styles}
    <style>
      @page { size: ${w}px ${h}px; margin: 0; }
      html, body { margin: 0; padding: 0; background: #FFFFFF; width: ${w}px; height: ${h}px; overflow: hidden; }
      svg { display: block; width: ${w}px; height: ${h}px; }
    </style>
  </head>
  <body>${svg}</body>
</html>`);
  popup.document.close();
  popup.focus();

  const waitAndPrint = async () => {
    try {
      if (popup.document.fonts) {
        await popup.document.fonts.ready;
      }
    } finally {
      setTimeout(() => popup.print(), 120);
    }
  };
  void waitAndPrint();
}
