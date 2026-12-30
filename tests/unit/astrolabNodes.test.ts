import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatAdrMarkdown,
  formatErSqlDdl,
  formatSequenceMermaid,
  formatStateMermaid,
} from "../../src/shared/astrolabFormatters.js";
import { lintBoard } from "../../src/shared/boardLint.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import { computeProposalVisualDiff } from "../../src/shared/proposalDiff.js";
import {
  createBlankBoard,
  isSafeVideoSrc,
  validateBoardDocument,
  type AdrCardNode,
  type ErEntityNode,
  type SequenceDiagramNode,
  type StateDiagramNode,
} from "../../src/shared/schema.js";
import { buildFrameSvg } from "../../src/client/export/frameExporter.js";

function buildShowcaseBoard() {
  const base = createBlankBoard("b_astro_test", "Astrolab Suite Test");
  const patched = applyPatchOperations(base, [
    {
      op: "addFrame",
      ref: "f_main",
      title: "Astrolab Formal Showcase",
      description:
        "Scope: test all 6 v0.8 box styles.\nInvariants: schemaVersion 2.\nFailure: non-blocking lint.\nSource: tests/unit/astrolabNodes.test.ts",
      position: { x: 0, y: 0 },
      size: { width: 1500, height: 900 },
    },
    {
      op: "addFrame",
      ref: "f_detail",
      title: "ADR Detail View",
      description: "Scope: detail frame linked from ADR-001.",
      position: { x: 1600, y: 0 },
      size: { width: 640, height: 420 },
    },
    {
      op: "addNode",
      ref: "n_adr",
      parentRefOrId: "f_main",
      targetFrameRefOrId: "f_detail",
      kind: "adr.card",
      position: { x: 24, y: 60 },
      data: {
        adrNumber: "ADR-001",
        title: "Use PostgreSQL",
        status: "accepted",
        context: "ACID required.",
        decision: "Adopt Postgres 16.",
        consequences: [
          { id: "c1", polarity: "positive", text: "Strong transactions" },
          { id: "c2", polarity: "negative", text: "Migration overhead" },
        ],
        alternatives: [{ id: "a1", option: "MongoDB", reasonRejected: "Need SQL joins" }],
        references: ["https://www.postgresql.org/docs/current/"],
      },
    },
    {
      op: "addNode",
      ref: "n_ev",
      parentRefOrId: "f_main",
      kind: "evidence.card",
      position: { x: 430, y: 60 },
      data: {
        title: "Loan Return Check",
        claimKind: "observed_fact",
        panelRole: "evidence",
        metricLabel: "Ready",
        numerator: "7",
        denominator: "10 items",
        source: "inventory-log-2026-12",
        observedAt: "2026-12-30",
        gate: "continue",
        reversingAssumption: "Spare shelf matches depot label",
      },
    },
    {
      op: "addNode",
      ref: "n_users",
      parentRefOrId: "f_main",
      kind: "er.entity",
      position: { x: 820, y: 60 },
      data: {
        title: "users",
        schemaName: "public",
        columns: [
          { id: "u1", name: "id", dataType: "uuid", pk: true },
          { id: "u2", name: "email", dataType: "text", unique: true, indexed: true },
        ],
      },
    },
    {
      op: "addNode",
      ref: "n_orders",
      parentRefOrId: "f_main",
      kind: "er.entity",
      position: { x: 1160, y: 60 },
      data: {
        title: "orders",
        schemaName: "public",
        columns: [
          { id: "o1", name: "id", dataType: "uuid", pk: true },
          { id: "o2", name: "user_id", dataType: "uuid", fk: true, ref: "users.id", indexed: true },
        ],
      },
    },
    {
      op: "connect",
      ref: "e_er",
      sourceRefOrId: "n_users",
      sourcePort: "right",
      targetRefOrId: "n_orders",
      targetPort: "left",
      preset: "er-1-to-n",
      label: "places",
    },
    {
      op: "addNode",
      ref: "n_seq",
      parentRefOrId: "f_main",
      kind: "diagram.sequence",
      position: { x: 24, y: 420 },
      data: {
        title: "Order Retry Flow",
        correlationId: "req_123",
        participants: [
          { id: "client", name: "Client" },
          { id: "api", name: "API" },
          { id: "db", name: "DB" },
        ],
        messages: [
          { id: "m1", from: "client", to: "api", label: "POST /orders", kind: "sync" },
          { id: "m2", from: "api", to: "db", label: "INSERT", kind: "sync", latency: "9ms" },
          { id: "m3", from: "api", to: "client", label: "timeout 2s", kind: "timeout" },
        ],
      },
    },
    {
      op: "addNode",
      ref: "n_state",
      parentRefOrId: "f_main",
      kind: "diagram.state",
      position: { x: 520, y: 420 },
      data: {
        title: "Order State",
        entityName: "Order",
        states: [
          { id: "s1", label: "Created", kind: "initial" },
          { id: "s2", label: "Pending", kind: "normal" },
          { id: "s3", label: "Settled", kind: "terminal" },
          { id: "s4", label: "Failed", kind: "error" },
        ],
        transitions: [
          { id: "t1", from: "s1", to: "s2", event: "submit" },
          { id: "t2", from: "s2", to: "s3", event: "ack", guard: "hmac ok" },
          { id: "t3", from: "s2", to: "s4", event: "timeout" },
        ],
      },
    },
    {
      op: "addNode",
      ref: "n_shot",
      parentRefOrId: "f_main",
      kind: "animation.shot",
      position: { x: 1000, y: 420 },
      data: {
        shotCode: "SH-01",
        title: "Title Reveal",
        durationSec: 3.5,
        fps: 24,
        aspectRatio: "16:9",
        lookStyle: "Paper Cut",
        videoSrc: "https://example.com/preview.mp4",
        cameraCue: "Medium wide",
        actionCue: "Book opens",
        audioCue: "Page flip SFX",
        carryOverState: "Book flat open",
        status: "animatic",
      },
    },
  ]);

  if (!patched.ok) throw new Error(`${patched.error}: ${patched.details}`);
  return patched;
}

describe("Astrolab Formal & Interactive Box Suite (v0.8)", () => {
  it("validates video URLs strictly via isSafeVideoSrc", () => {
    assert.equal(isSafeVideoSrc("https://cdn.example.com/shot.mp4"), true);
    assert.equal(isSafeVideoSrc("http://127.0.0.1:8000/shot.mp4"), true);
    assert.equal(isSafeVideoSrc("http://localhost:3000/clip.webm"), true);
    assert.equal(isSafeVideoSrc("javascript:alert(1)"), false);
    assert.equal(isSafeVideoSrc("data:text/html,<script>alert(1)</script>"), false);
    assert.equal(isSafeVideoSrc("file:///etc/passwd"), false);
    assert.equal(isSafeVideoSrc("http://example.com/insecure.mp4"), false);
    assert.equal(isSafeVideoSrc(""), false);
  });

  it("applies patches for all 6 new kinds, targetFrameRefOrId on adr.card, and er-1-to-n preset", () => {
    const res = buildShowcaseBoard();
    const check = validateBoardDocument(res.doc);
    assert.equal(check.ok, true);
    assert.equal(res.impact.addedNodes, 7);
    assert.equal(res.impact.addedEdges, 1);

    const adr = res.doc.nodes.find((n) => n.id === res.refMap.n_adr) as AdrCardNode;
    assert.equal(adr.data.targetFrameId, res.refMap.f_detail);

    const edge = res.doc.edges[0];
    assert.equal(edge.arrowStart, "er-one-only");
    assert.equal(edge.arrowEnd, "er-zero-many");
  });

  it("rejects unsafe videoSrc and applies er-m-to-n preset", () => {
    const base = createBlankBoard("b_bad", "Bad");
    const bad = applyPatchOperations(base, [
      {
        op: "addNode",
        ref: "bad_shot",
        kind: "animation.shot",
        data: { title: "Bad", videoSrc: "javascript:alert(1)" },
      },
    ]);
    assert.equal(bad.ok, false);

    const two = applyPatchOperations(base, [
      { op: "addNode", ref: "a", kind: "er.entity", data: { title: "a", columns: [{ id: "1", name: "id", dataType: "int", pk: true }] } },
      { op: "addNode", ref: "b", kind: "er.entity", data: { title: "b", columns: [{ id: "1", name: "id", dataType: "int", pk: true }] } },
      { op: "connect", sourceRefOrId: "a", sourcePort: "right", targetRefOrId: "b", targetPort: "left", preset: "er-m-to-n" },
    ]);
    assert.equal(two.ok, true);
    if (two.ok) {
      assert.equal(two.doc.edges[0].arrowStart, "er-many");
      assert.equal(two.doc.edges[0].arrowEnd, "er-many");
    }
  });

  it("formats ADR Markdown, ER SQL DDL, Mermaid diagrams, and full board Markdown", () => {
    const { doc, refMap } = buildShowcaseBoard();
    const adr = doc.nodes.find((n) => n.id === refMap.n_adr) as AdrCardNode;
    const er = doc.nodes.find((n) => n.id === refMap.n_orders) as ErEntityNode;
    const seq = doc.nodes.find((n) => n.id === refMap.n_seq) as SequenceDiagramNode;
    const st = doc.nodes.find((n) => n.id === refMap.n_state) as StateDiagramNode;

    const adrMd = formatAdrMarkdown(adr.data);
    assert.match(adrMd, /# ADR-001: Use PostgreSQL/);
    assert.match(adrMd, /## Status\nAccepted/);
    assert.match(adrMd, /### Positive/);
    assert.match(adrMd, /\*\*MongoDB\*\*/);

    const ddl = formatErSqlDdl(er.data);
    assert.match(ddl, /CREATE TABLE public\.orders/);
    assert.match(ddl, /PRIMARY KEY/);
    assert.match(ddl, /REFERENCES users\(id\)/);
    assert.match(ddl, /CREATE INDEX idx_orders_user_id/);

    const seqMmd = formatSequenceMermaid(seq.data);
    assert.match(seqMmd, /sequenceDiagram/);
    assert.match(seqMmd, /client->>api: POST \/orders/);
    assert.match(seqMmd, /api--xclient: timeout 2s/);

    const stMmd = formatStateMermaid(st.data);
    assert.match(stMmd, /stateDiagram-v2/);
    assert.match(stMmd, /\[\*\] --> s1/);
    assert.match(stMmd, /s2 --> s3 : ack \[hmac ok\]/);
    assert.match(stMmd, /s3 --> \[\*\]/);

    const boardMd = exportBoardToMarkdown(doc);
    assert.match(boardMd, /ADR-001: Use PostgreSQL/);
    assert.match(boardMd, /Loan Return Check/);
    assert.match(boardMd, /public\.orders/);
    assert.match(boardMd, /SH-01/);
  });

  it("applies Astrolab lint rules cleanly with zero warnings on valid nodes", () => {
    const clean = buildShowcaseBoard();
    const reportClean = lintBoard(clean.doc);
    assert.equal(reportClean.summary.warnings, 0);
    assert.equal(reportClean.issues.some((i) => i.code === "ADR_ACCEPTED_WITHOUT_ALTERNATIVES"), false);
    assert.equal(reportClean.issues.some((i) => i.code === "EVIDENCE_MISSING_DENOMINATOR"), false);
    assert.equal(reportClean.issues.some((i) => i.code === "EVIDENCE_MISSING_PROVENANCE"), false);
    assert.equal(reportClean.issues.some((i) => i.code === "ER_MISSING_PRIMARY_KEY"), false);

    const base = createBlankBoard("b_tips", "Tips");
    const noisy = applyPatchOperations(base, [
      { op: "addNode", ref: "a", kind: "adr.card", position: { x: 0, y: 0 }, data: { title: "No alts", status: "accepted" } },
      { op: "addNode", ref: "e", kind: "evidence.card", position: { x: 500, y: 0 }, data: { title: "No denom", claimKind: "observed_fact", numerator: "7" } },
      { op: "addNode", ref: "t", kind: "er.entity", position: { x: 1000, y: 0 }, data: { title: "logs", columns: [{ id: "1", name: "msg", dataType: "text" }] } },
    ]);
    assert.equal(noisy.ok, true);
    if (noisy.ok) {
      const r = lintBoard(noisy.doc);
      const codes = new Set(r.issues.map((i) => i.code));
      assert.equal(codes.has("ADR_ACCEPTED_WITHOUT_ALTERNATIVES"), true);
      assert.equal(codes.has("EVIDENCE_MISSING_DENOMINATOR"), true);
      assert.equal(codes.has("EVIDENCE_MISSING_PROVENANCE"), true);
      assert.equal(codes.has("ER_MISSING_PRIMARY_KEY"), true);
      assert.equal(r.summary.warnings, 0);
    }

    const base4 = createBlankBoard("b_narr", "Narrative");
    const withAdr = applyPatchOperations(base4, [
      { op: "addFrame", ref: "f1", title: "Core", description: "Valid scope description here." },
      { op: "addNode", ref: "s1", parentRefOrId: "f1", kind: "uml.service", data: { title: "S1", subtitle: "a", body: "Detailed engineering contract line 123456" } },
      { op: "addNode", ref: "s2", parentRefOrId: "f1", kind: "uml.service", data: { title: "S2", subtitle: "a", body: "Detailed engineering contract line 123456" } },
      { op: "addNode", ref: "s3", parentRefOrId: "f1", kind: "uml.service", data: { title: "S3", subtitle: "a", body: "Detailed engineering contract line 123456" } },
      { op: "addNode", ref: "s4", parentRefOrId: "f1", kind: "uml.service", data: { title: "S4", subtitle: "a", body: "Detailed engineering contract line 123456" } },
      { op: "addNode", ref: "adr", parentRefOrId: "f1", kind: "adr.card", data: { title: "Why 4", status: "proposed" } },
    ]);
    assert.equal(withAdr.ok, true);
    if (withAdr.ok) {
      const r = lintBoard(withAdr.doc);
      assert.equal(r.issues.some((i) => i.code === "MISSING_ADR_OR_FAILURE_NOTE"), false);
    }
  });

  it("diffs edits on new nodes and exports valid static SVG with Crow's Foot markers", () => {
    const { doc, refMap } = buildShowcaseBoard();
    const diff = computeProposalVisualDiff(doc, [
      { op: "updateNode", nodeId: refMap.n_ev, dataPatch: { gate: "stop", numerator: "5" } },
    ]);
    assert.equal(diff.ok, true);
    if (diff.ok) {
      const entry = diff.nodeDiffsById.get(refMap.n_ev);
      assert.equal(entry?.fieldChanges.some((c) => c.label === "Gate Decision"), true);
      assert.equal(entry?.fieldChanges.some((c) => c.label === "Numerator"), true);
    }

    const { svg } = buildFrameSvg(doc, refMap.f_main);
    assert.match(svg, /ADR-001/);
    assert.match(svg, /7 \/ 10 items/);
    assert.match(svg, /public\.orders/);
    assert.match(svg, /Order Retry Flow/);
    assert.match(svg, /Order State/);
    assert.match(svg, /SH-01/);
    assert.match(svg, /exp-er-one-only/);
    assert.match(svg, /exp-er-zero-many/);
  });
});
