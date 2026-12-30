import type {
  AdrCardNode,
  ErEntityNode,
  SequenceDiagramNode,
  StateDiagramNode,
} from "./schema.js";

/**
 * Formats an `adr.card` node into Markdown matching Astrolab's `adr-template.md`.
 */
export function formatAdrMarkdown(data: AdrCardNode["data"]): string {
  const statusTitle = data.status.charAt(0).toUpperCase() + data.status.slice(1);
  const statusLine =
    data.status === "superseded" && data.supersededBy?.trim()
      ? `Superseded by ${data.supersededBy.trim()}`
      : statusTitle;

  const metaParts: string[] = [];
  if (data.date?.trim()) metaParts.push(`Date: ${data.date.trim()}`);
  if (data.owner?.trim()) metaParts.push(`Owner: ${data.owner.trim()}`);

  const positive = data.consequences.filter((c) => c.polarity === "positive");
  const negative = data.consequences.filter((c) => c.polarity === "negative");
  const neutral = data.consequences.filter((c) => c.polarity === "neutral");

  const listOrDash = (items: string[]) =>
    items.length > 0 ? items.map((t) => `- ${t}`).join("\n") : "- _(none recorded)_";

  const alternativesBlock =
    data.alternatives.length > 0
      ? data.alternatives
          .map(
            (a) =>
              `**${a.option}**\n- Rejected: ${a.reasonRejected.trim() || "_(not documented)_"}`,
          )
          .join("\n\n")
      : "_(none recorded)_";

  const refsBlock =
    data.references.length > 0
      ? data.references.map((r) => `- ${r}`).join("\n")
      : "- _(none)_";

  const sections = [
    `# ${data.adrNumber}: ${data.title}`,
    ...(metaParts.length > 0 ? [metaParts.join(" · ")] : []),
    `## Status\n${statusLine}`,
    `## Context\n${data.context.trim() || "_(none)_"}`,
    `## Decision\n${data.decision.trim() || "_(none)_"}`,
    [
      "## Consequences",
      "",
      "### Positive",
      listOrDash(positive.map((c) => c.text)),
      "",
      "### Negative",
      listOrDash(negative.map((c) => c.text)),
      "",
      "### Neutral",
      listOrDash(neutral.map((c) => c.text)),
    ].join("\n"),
    `## Alternatives Considered\n${alternativesBlock}`,
    `## References\n${refsBlock}`,
  ];

  return sections.join("\n\n");
}

function safeSqlIdent(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_]/g, "_");
  return cleaned || "item";
}

/**
 * Generates readable PostgreSQL-style DDL (`CREATE TABLE` + `CREATE INDEX`)
 * from an `er.entity` node.
 */
export function formatErSqlDdl(data: ErEntityNode["data"]): string {
  const tableName = data.schemaName?.trim()
    ? `${safeSqlIdent(data.schemaName)}.${safeSqlIdent(data.title)}`
    : safeSqlIdent(data.title);

  const colLines = data.columns.map((col) => {
    const parts = [`  ${safeSqlIdent(col.name)} ${col.dataType.trim() || "text"}`];
    if (col.pk) parts.push("PRIMARY KEY");
    if (!col.nullable && !col.pk) parts.push("NOT NULL");
    if (col.unique && !col.pk) parts.push("UNIQUE");
    if (col.fk && col.ref?.trim()) {
      const refParts = col.ref.trim().split(".");
      if (refParts.length === 2 && refParts[0] && refParts[1]) {
        parts.push(`REFERENCES ${safeSqlIdent(refParts[0])}(${safeSqlIdent(refParts[1])})`);
      }
    }
    return parts.join(" ");
  });

  const idxLines = data.columns
    .filter((col) => col.indexed && !col.pk)
    .map(
      (col) =>
        `CREATE INDEX idx_${safeSqlIdent(data.title)}_${safeSqlIdent(col.name)} ON ${tableName}(${safeSqlIdent(col.name)});`,
    );

  const header = data.notes?.trim()
    ? `-- ${data.notes.trim().replace(/\r?\n/g, "\n-- ")}\n`
    : "";

  const ddl = `${header}CREATE TABLE ${tableName} (\n${colLines.join(",\n")}\n);`;
  return idxLines.length > 0 ? `${ddl}\n\n${idxLines.join("\n")}` : ddl;
}

function safeMermaidId(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_]/g, "_");
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `s_${cleaned}` : cleaned;
}

function cleanMermaidLabel(raw: string): string {
  return raw.replace(/\r?\n/g, " ").replace(/:/g, " -").trim();
}

/**
 * Generates a valid Mermaid `sequenceDiagram` block from a `diagram.sequence` node.
 */
export function formatSequenceMermaid(data: SequenceDiagramNode["data"]): string {
  const lines: string[] = ["sequenceDiagram"];
  const idMap = new Map<string, string>();
  const usedIds = new Set<string>();

  data.participants.forEach((p, i) => {
    let mId = safeMermaidId(p.id, `P${i + 1}`);
    while (usedIds.has(mId)) mId = `${mId}_${i}`;
    usedIds.add(mId);
    idMap.set(p.id, mId);
    const label = p.role?.trim() ? `${p.name} (${p.role.trim()})` : p.name;
    lines.push(`  participant ${mId} as ${cleanMermaidLabel(label)}`);
  });

  if (data.correlationId?.trim() && data.participants.length >= 2) {
    const first = idMap.get(data.participants[0].id)!;
    const last = idMap.get(data.participants[data.participants.length - 1].id)!;
    lines.push(`  Note over ${first},${last}: correlation_id=${cleanMermaidLabel(data.correlationId)}`);
  }

  for (const m of data.messages) {
    const from = idMap.get(m.from) ?? safeMermaidId(m.from, "A");
    const to = idMap.get(m.to) ?? safeMermaidId(m.to, "B");
    const arrow =
      m.kind === "reply"
        ? "-->>"
        : m.kind === "async"
          ? "-)"
          : m.kind === "timeout" || m.kind === "error"
            ? "--x"
            : "->>";
    const latency = m.latency?.trim() ? ` (${m.latency.trim()})` : "";
    lines.push(`  ${from}${arrow}${to}: ${cleanMermaidLabel(m.label + latency)}`);
    if (m.note?.trim()) {
      lines.push(`  Note over ${from},${to}: ${cleanMermaidLabel(m.note)}`);
    }
  }

  return lines.join("\n");
}

/**
 * Generates a valid Mermaid `stateDiagram-v2` block from a `diagram.state` node.
 */
export function formatStateMermaid(data: StateDiagramNode["data"]): string {
  const lines: string[] = ["stateDiagram-v2"];
  const idMap = new Map<string, string>();
  const usedIds = new Set<string>();

  data.states.forEach((st, i) => {
    let mId = safeMermaidId(st.id, `S${i + 1}`);
    while (usedIds.has(mId)) mId = `${mId}_${i}`;
    usedIds.add(mId);
    idMap.set(st.id, mId);
    lines.push(`  state "${cleanMermaidLabel(st.label)}" as ${mId}`);
  });

  const initials = data.states.filter((s) => s.kind === "initial");
  if (initials.length > 0) {
    for (const s of initials) {
      lines.push(`  [*] --> ${idMap.get(s.id)}`);
    }
  } else if (data.states[0]) {
    lines.push(`  [*] --> ${idMap.get(data.states[0].id)}`);
  }

  for (const tr of data.transitions) {
    const from = idMap.get(tr.from) ?? safeMermaidId(tr.from, "S0");
    const to = idMap.get(tr.to) ?? safeMermaidId(tr.to, "S1");
    const guard = tr.guard?.trim() ? ` [${cleanMermaidLabel(tr.guard)}]` : "";
    lines.push(`  ${from} --> ${to} : ${cleanMermaidLabel(tr.event)}${guard}`);
  }

  for (const s of data.states.filter((st) => st.kind === "terminal")) {
    lines.push(`  ${idMap.get(s.id)} --> [*]`);
  }

  return lines.join("\n");
}
