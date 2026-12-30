import { formatMarkdownArrow } from "./arrowStyles.js";
import {
  formatAdrMarkdown,
  formatErSqlDdl,
  formatSequenceMermaid,
  formatStateMermaid,
} from "./astrolabFormatters.js";
import { indexNodes } from "./coordinates.js";
import type { BoardDocument, BoardNode, FrameNode } from "./schema.js";

function nodeLabel(node: BoardNode): string {
  switch (node.kind) {
    case "frame":
      return `Frame: ${node.data.title}`;
    case "uml.service":
      return `Service: ${node.data.title}`;
    case "uml.decision":
      return `Decision: ${node.data.title}`;
    case "uml.database":
      return `Database: ${node.data.title}`;
    case "uml.actor":
      return `Actor: ${node.data.title}`;
    case "card":
      return `Card: ${node.data.title}`;
    case "sticky":
      return `Sticky: ${node.data.text.slice(0, 48).replace(/\s+/g, " ")}`;
    case "checklist":
      return `Checklist: ${node.data.title}`;
    case "kanban":
      return `Kanban: ${node.data.title}`;
    case "table":
      return `Table: ${node.data.title}`;
    case "doc.markdown":
      return `Doc: ${node.data.title}`;
    case "emoji":
      return `Emoji: ${node.data.emoji}${node.data.label ? ` ${node.data.label}` : ""}`;
    case "media":
      return `Media: ${node.data.caption || node.data.alt}`;
    case "code":
      return `Code: ${node.data.title} (${node.data.language})`;
    case "callout":
      return `Callout (${node.data.tone}): ${node.data.title}`;
    case "section":
      return `Zone: ${node.data.label}`;
    case "timeline":
      return `Timeline: ${node.data.title}`;
    case "html.widget":
      return `Interactive HTML: ${node.data.title}`;
    case "adr.card":
      return `${node.data.adrNumber}: ${node.data.title}`;
    case "evidence.card":
      return `Evidence: ${node.data.title}`;
    case "er.entity":
      return `ER Table: ${node.data.schemaName ? `${node.data.schemaName}.` : ""}${node.data.title}`;
    case "diagram.sequence":
      return `Sequence: ${node.data.title}`;
    case "diagram.state":
      return `State: ${node.data.title}`;
    case "animation.shot":
      return `Shot ${node.data.shotCode}: ${node.data.title}`;
  }
}

function formatDrilldownLines(
  data: { targetFrameId?: string; insideItems?: string[] },
  framesById: ReadonlyMap<string, FrameNode>,
): string {
  const lines: string[] = [];
  if (data.targetFrameId) {
    const tf = framesById.get(data.targetFrameId);
    if (tf) {
      const num = String(tf.data.order + 1).padStart(2, "0");
      lines.push(`  - Drill-Down: **${num} · ${tf.data.title}** (\`${tf.id}\`)`);
    } else {
      lines.push(`  - Drill-Down: \`${data.targetFrameId}\` _(missing frame)_`);
    }
  }
  if (data.insideItems && data.insideItems.length > 0) {
    lines.push(`  - Inside: ${data.insideItems.join(", ")}`);
  }
  return lines.length > 0 ? `\n${lines.join("\n")}` : "";
}

function renderNodeBullet(
  node: BoardNode,
  framesById: ReadonlyMap<string, FrameNode>,
): string {
  if (node.kind === "card") {
    const meta = [
      node.data.status ? `status: \`${node.data.status}\`` : null,
      node.data.tag ? `tag: \`#${node.data.tag}\`` : null,
    ]
      .filter(Boolean)
      .join(", ");
    const body = node.data.body.trim().replace(/\n/g, "\n  ");
    const drill = formatDrilldownLines(node.data, framesById);
    return `- **[Card]** \`${node.id}\` **${node.data.title}**${meta ? ` (${meta})` : ""}${body ? `\n  ${body}` : ""}${drill}`;
  }
  if (node.kind === "sticky") {
    const txt = node.data.text.trim().replace(/\n/g, " / ");
    return `- **[Sticky:${node.data.tone}]** \`${node.id}\` ${txt || "(empty)"}`;
  }
  if (node.kind === "checklist") {
    const done = node.data.items.filter((i) => i.done).length;
    const lines = [
      `- **[Checklist]** \`${node.id}\` **${node.data.title}** (${done}/${node.data.items.length} done)`,
      ...node.data.items.map((i) => `  - [${i.done ? "x" : " "}] ${i.text}`),
    ];
    return lines.join("\n");
  }
  if (node.kind === "kanban") {
    const lines = [
      `- **[Kanban]** \`${node.id}\` **${node.data.title}**`,
      ...node.data.columns.map(
        (col) =>
          `  - **${col.title}**: ${
            col.items.length
              ? col.items.map((c) => `${c.title}${c.tag ? ` (#${c.tag})` : ""}`).join(" · ")
              : "_(empty)_"
          }`,
      ),
    ];
    return lines.join("\n");
  }
  if (node.kind === "table") {
    const cleanCell = (s: string) => s.replace(/\r?\n/g, " ").replace(/\|/g, "\\|");
    const headerRow = `  | ${node.data.headers.map(cleanCell).join(" | ")} |`;
    const sepRow = `  | ${node.data.headers.map(() => "---").join(" | ")} |`;
    const bodyRows = node.data.rows.map(
      (r) => `  | ${r.map(cleanCell).join(" | ")} |`,
    );
    return [
      `- **[Table]** \`${node.id}\` **${node.data.title}**`,
      headerRow,
      sepRow,
      ...bodyRows,
    ].join("\n");
  }
  if (node.kind === "doc.markdown") {
    const body = node.data.markdown
      .trim()
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    return `- **[Doc]** \`${node.id}\` **${node.data.title}**${body ? `\n${body}` : ""}`;
  }
  if (node.kind === "emoji") {
    return `- **[Emoji]** \`${node.id}\` ${node.data.emoji}${node.data.label ? ` — ${node.data.label}` : ""}`;
  }
  if (node.kind === "media") {
    const kind = node.data.mimeType === "image/gif" ? "GIF" : "Image";
    const isData = node.data.src.startsWith("data:");
    return `- **[${kind}]** \`${node.id}\` **${node.data.caption || node.data.alt}** (${isData ? "embedded" : node.data.src})`;
  }
  if (node.kind === "code") {
    const fenced = node.data.code
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    return `- **[Code:${node.data.language}]** \`${node.id}\` **${node.data.title}**\n  \`\`\`${node.data.language}\n${fenced}\n  \`\`\``;
  }
  if (node.kind === "callout") {
    return `- **[Callout:${node.data.tone.toUpperCase()}]** \`${node.id}\` **${node.data.title}**${node.data.body ? ` — ${node.data.body.replace(/\n/g, " ")}` : ""}`;
  }
  if (node.kind === "section") {
    const prov = node.data.provider ? `${node.data.provider.toUpperCase()} · ` : "";
    const sub = node.data.subtitle ? ` (${node.data.subtitle})` : "";
    const inner =
      node.data.items && node.data.items.length > 0
        ? `\n  - Inside: ${node.data.items.join(", ")}`
        : "";
    return `- **[Zone]** \`${node.id}\` **${prov}${node.data.label}**${sub}${inner}`;
  }
  if (node.kind === "timeline") {
    const items = node.data.milestones.map(
      (m) => `  - \`[${m.status}]\` **${m.title}**${m.date ? ` (${m.date})` : ""}`,
    );
    return [`- **[Timeline]** \`${node.id}\` **${node.data.title}**`, ...items].join("\n");
  }
  if (node.kind === "html.widget") {
    const raw = node.data.html.trim();
    const snippet = raw.length > 400 ? `${raw.slice(0, 400)}\n<!-- …truncated… -->` : raw;
    const desc = node.data.description ? ` — ${node.data.description}` : "";
    const fenced = snippet
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    return `- **[Interactive HTML]** \`${node.id}\` **${node.data.title}**${desc}\n  \`\`\`html\n${fenced}\n  \`\`\``;
  }
  if (node.kind === "adr.card") {
    const md = formatAdrMarkdown(node.data)
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    const drill = formatDrilldownLines(node.data, framesById);
    return `- **[ADR:${node.data.status.toUpperCase()}]** \`${node.id}\` **${node.data.adrNumber}: ${node.data.title}**\n${md}${drill}`;
  }
  if (node.kind === "evidence.card") {
    const d = node.data;
    const metric =
      d.numerator || d.denominator
        ? `  - Metric: ${d.metricLabel ? `**${d.metricLabel}** — ` : ""}${d.numerator ?? "?"} / ${d.denominator ?? "MISSING DENOMINATOR"}${d.period ? ` (${d.period})` : ""}`
        : null;
    const meta = [
      d.source ? `Source: ${d.source}` : null,
      d.observedAt ? `Observed: ${d.observedAt}` : null,
      d.owner ? `Owner: ${d.owner}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const lines = [
      `- **[Evidence:${d.claimKind} · ${d.panelRole} · gate=${d.gate}]** \`${node.id}\` **${d.title}**`,
      metric,
      d.reversingAssumption ? `  - Reversing Assumption: ${d.reversingAssumption}` : null,
      d.gateRule ? `  - Gate Rule: ${d.gateRule}` : null,
      meta ? `  - Provenance: ${meta}` : null,
      d.notes.trim() ? `  - Notes: ${d.notes.trim().replace(/\n/g, " ")}` : null,
    ].filter(Boolean);
    return lines.join("\n");
  }
  if (node.kind === "er.entity") {
    const ddl = formatErSqlDdl(node.data)
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    return `- **[ER Entity]** \`${node.id}\` **${node.data.schemaName ? `${node.data.schemaName}.` : ""}${node.data.title}**\n  \`\`\`sql\n${ddl}\n  \`\`\``;
  }
  if (node.kind === "diagram.sequence") {
    const mmd = formatSequenceMermaid(node.data)
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    return `- **[Sequence]** \`${node.id}\` **${node.data.title}**${node.data.correlationId ? ` (\`${node.data.correlationId}\`)` : ""}\n  \`\`\`mermaid\n${mmd}\n  \`\`\``;
  }
  if (node.kind === "diagram.state") {
    const mmd = formatStateMermaid(node.data)
      .split("\n")
      .map((l) => `  ${l}`)
      .join("\n");
    return `- **[State]** \`${node.id}\` **${node.data.title}**${node.data.entityName ? ` (\`${node.data.entityName}\`)` : ""}\n  \`\`\`mermaid\n${mmd}\n  \`\`\``;
  }
  if (node.kind === "animation.shot") {
    const d = node.data;
    const lines = [
      `- **[Shot ${d.shotCode}:${d.status}]** \`${node.id}\` **${d.title}** (${d.durationSec}s · ${d.fps}fps · ${d.aspectRatio}${d.lookStyle ? ` · ${d.lookStyle}` : ""})`,
      d.cameraCue ? `  - Camera: ${d.cameraCue}` : null,
      d.actionCue ? `  - Action: ${d.actionCue}` : null,
      d.audioCue ? `  - Audio: ${d.audioCue}` : null,
      d.carryOverState ? `  - Carry-Over: ${d.carryOverState}` : null,
      d.videoSrc ? `  - Video: ${d.videoSrc}` : null,
    ].filter(Boolean);
    return lines.join("\n");
  }
  if (node.kind.startsWith("uml.")) {
    const data = node.data as {
      title: string;
      subtitle?: string;
      body?: string;
      provider?: string;
      serviceLabel?: string;
      targetFrameId?: string;
      insideItems?: string[];
    };
    const svcBadge = data.serviceLabel
      ? ` \`[${data.provider ? `${data.provider.toUpperCase()} · ` : ""}${data.serviceLabel}]\``
      : "";
    const sub = data.subtitle ? ` — ${data.subtitle}` : "";
    const spec = data.body?.trim()
      ? `\n${data.body
          .trim()
          .split("\n")
          .map((l) => `  ${l}`)
          .join("\n")}`
      : "";
    const drill = formatDrilldownLines(data, framesById);
    return `- **[${node.kind}]** \`${node.id}\` **${data.title}**${svcBadge}${sub}${spec}${drill}`;
  }
  return `- **${nodeLabel(node)}** (\`${node.id}\`)`;
}

export interface MarkdownExportOptions {
  frameId?: string;
  version?: number;
  updatedAt?: string;
}

/**
 * Produces token-efficient Markdown representing a Frameboard document
 * (or a single Frame) for humans and AI agents.
 */
export function exportBoardToMarkdown(
  doc: BoardDocument,
  opts: MarkdownExportOptions = {},
): string {
  const nodesById = indexNodes(doc.nodes);
  const allFrames = (doc.nodes.filter((n) => n.kind === "frame") as FrameNode[]).sort(
    (a, b) => a.data.order - b.data.order,
  );
  const framesById = new Map(allFrames.map((f) => [f.id, f]));
  const targetFrames = opts.frameId
    ? allFrames.filter((f) => f.id === opts.frameId)
    : allFrames;

  const lines: string[] = [
    `# ${doc.title}`,
    "",
    `- **Board ID:** \`${doc.id}\``,
    `- **Schema Version:** \`${doc.schemaVersion}\``,
  ];
  if (opts.version !== undefined) lines.push(`- **Version:** \`v${opts.version}\``);
  if (opts.updatedAt) lines.push(`- **Updated At:** \`${opts.updatedAt}\``);
  lines.push("");

  if (opts.frameId && targetFrames.length === 0) {
    lines.push(`> Frame \`${opts.frameId}\` not found.`);
    return lines.join("\n");
  }

  for (const frame of targetFrames) {
    const num = String(frame.data.order + 1).padStart(2, "0");
    lines.push(
      `## ${num} · ${frame.data.title} (\`${frame.id}\`${frame.locked ? " · LOCKED" : ""})`,
    );
    if (frame.data.description?.trim()) {
      lines.push(`> ${frame.data.description.trim().replace(/\n/g, "\n> ")}`);
    }
    const children = doc.nodes.filter((n) => n.parentId === frame.id);
    if (children.length === 0) {
      lines.push("- _(empty frame)_");
    } else {
      for (const child of children) {
        lines.push(renderNodeBullet(child, framesById));
      }
    }
    lines.push("");
  }

  if (!opts.frameId) {
    const rootItems = doc.nodes.filter((n) => n.kind !== "frame" && !n.parentId);
    if (rootItems.length > 0) {
      lines.push("## Root Canvas");
      for (const item of rootItems) {
        lines.push(renderNodeBullet(item, framesById));
      }
      lines.push("");
    }
  }

  const scopedNodeIds = opts.frameId
    ? new Set(doc.nodes.filter((n) => n.parentId === opts.frameId || n.id === opts.frameId).map((n) => n.id))
    : null;
  const edges = scopedNodeIds
    ? doc.edges.filter((e) => scopedNodeIds.has(e.source) || scopedNodeIds.has(e.target))
    : doc.edges;

  if (edges.length > 0) {
    lines.push("## Connectors");
    for (const e of edges) {
      const src = nodesById.get(e.source);
      const tgt = nodesById.get(e.target);
      const srcLabel = src ? `[${nodeLabel(src)}]` : `[\`${e.source}\`]`;
      const tgtLabel = tgt ? `[${nodeLabel(tgt)}]` : `[\`${e.target}\`]`;
      const arrow = formatMarkdownArrow(e);
      const mid = e.label
        ? arrow === "-->"
          ? `--(${e.label})-->`
          : arrow === "<-->"
            ? `<--(${e.label})-->`
            : arrow === "-.->"
              ? `-.(${e.label}).->`
              : arrow === "<-.->"
                ? `<-.(${e.label}).->`
                : `-(${e.label})- ${arrow}`
        : arrow;
      lines.push(`- ${srcLabel} ${mid} ${tgtLabel} (\`${e.sourcePort}\` → \`${e.targetPort}\`)`);
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}
