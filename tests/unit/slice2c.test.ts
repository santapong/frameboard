import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeHref } from "../../src/client/components/nodes/SafeMarkdown.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import {
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  SCHEMA_VERSION,
  createBlankBoard,
  validateBoardDocument,
} from "../../src/shared/schema.js";

describe("Slice 2C schemaVersion 1 -> 2 migration & structured components", () => {
  it("migrates golden Slice 1 (schemaVersion: 1) document losslessly to schemaVersion: 2", () => {
    const v1Fixture = {
      schemaVersion: 1,
      id: "b_legacy_v1",
      title: "บอร์ดเดิม v1",
      viewport: { x: 12, y: 24, zoom: 1.1 },
      nodes: [
        {
          id: "f1",
          kind: "frame",
          position: { x: 40, y: 40 },
          size: { width: 600, height: 400 },
          data: {
            title: "เฟรมระบบเก่า",
            fill: "#FFFFFF",
            borderColor: "#CBD5E1",
            clipContent: true,
            order: 0,
          },
        },
        {
          id: "n1",
          kind: "sticky",
          parentId: "f1",
          position: { x: 48, y: 80 },
          size: { width: 184, height: 132 },
          data: { text: "ข้อมูลต้องไม่หาย", tone: "amber" },
        },
      ],
      edges: [],
    };

    const res = validateBoardDocument(v1Fixture);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.value.schemaVersion, SCHEMA_VERSION);
    assert.equal(res.value.metadata?.migratedFromVersion, 1);
    assert.equal(res.value.title, "บอร์ดเดิม v1");
    assert.equal(res.value.nodes.length, 2);
    assert.equal(res.value.nodes[1].parentId, "f1");
    assert.deepEqual(res.value.nodes[1].position, { x: 48, y: 80 });
    assert.equal((res.value.nodes[1].data as { text: string }).text, "ข้อมูลต้องไม่หาย");
  });

  it("enforces table bounds (<= 20 cols x 50 rows) and matching row lengths", () => {
    const base = createBlankBoard("b_tbl", "Table bounds");
    base.nodes.push({
      id: "t_wide",
      kind: "table",
      position: { x: 0, y: 0 },
      size: { width: 400, height: 200 },
      data: {
        title: "Too wide",
        headers: Array.from({ length: MAX_TABLE_COLS + 1 }, (_, i) => `C${i}`),
        rows: [Array.from({ length: MAX_TABLE_COLS + 1 }, () => "x")],
      },
    });
    assert.equal(validateBoardDocument(base).ok, false);

    const tooTall = createBlankBoard("b_tall", "Too tall");
    tooTall.nodes.push({
      id: "t_tall",
      kind: "table",
      position: { x: 0, y: 0 },
      size: { width: 400, height: 200 },
      data: {
        title: "Too tall",
        headers: ["A"],
        rows: Array.from({ length: MAX_TABLE_ROWS + 1 }, () => ["x"]),
      },
    });
    assert.equal(validateBoardDocument(tooTall).ok, false);

    const mismatched = createBlankBoard("b_mis", "Mismatched");
    mismatched.nodes.push({
      id: "t_mis",
      kind: "table",
      position: { x: 0, y: 0 },
      size: { width: 400, height: 200 },
      data: {
        title: "Mismatch",
        headers: ["A", "B"],
        rows: [["only-one"]],
      },
    });
    assert.equal(validateBoardDocument(mismatched).ok, false);
  });

  it("supports AI patches & Markdown export for checklist, kanban, table, and doc.markdown", () => {
    const base = createBlankBoard("b_s2c", "Slice 2C");
    const res = applyPatchOperations(base, [
      { op: "addFrame", ref: "f1", title: "Spec Components" },
      {
        op: "addNode",
        ref: "chk",
        parentRefOrId: "f1",
        kind: "checklist",
        data: {
          title: "Launch Gates",
          items: [
            { id: "i1", text: "Unit tests", done: true },
            { id: "i2", text: "Thai IME check", done: false },
          ],
        },
      },
      {
        op: "addNode",
        ref: "kb",
        parentRefOrId: "f1",
        kind: "kanban",
        data: {
          title: "Sprint Board",
          columns: [
            { id: "c1", title: "To Do", items: [{ id: "k1", title: "Write docs" }] },
            { id: "c2", title: "Done", items: [] },
          ],
        },
      },
      {
        op: "addNode",
        ref: "tbl",
        parentRefOrId: "f1",
        kind: "table",
        data: {
          title: "Engines",
          headers: ["Engine", "License"],
          rows: [["@xyflow/react", "MIT"]],
        },
      },
      {
        op: "addNode",
        ref: "doc",
        parentRefOrId: "f1",
        kind: "doc.markdown",
        data: {
          title: "Decision Memo",
          markdown: "## Why MIT\n- Zero watermark",
        },
      },
      { op: "tidyFrame", frameRefOrId: "f1", mode: "grid" },
    ]);

    assert.equal(res.ok, true);
    if (!res.ok) return;
    const md = exportBoardToMarkdown(res.doc, { version: 2 });
    assert.match(md, /\[x\] Unit tests/);
    assert.match(md, /\[ \] Thai IME check/);
    assert.match(md, /\*\*To Do\*\*: Write docs/);
    assert.match(md, /\| Engine \| License \|/);
    assert.match(md, /## Why MIT/);
  });

  it("blocks dangerous URL schemes in SafeMarkdown sanitizeHref", () => {
    assert.equal(sanitizeHref("https://example.com/spec"), "https://example.com/spec");
    assert.equal(sanitizeHref("http://127.0.0.1:8787"), "http://127.0.0.1:8787/");
    assert.equal(sanitizeHref("mailto:team@example.com"), "mailto:team@example.com");
    assert.equal(sanitizeHref("javascript:alert(1)"), null);
    assert.equal(sanitizeHref("JAVASCRIPT:alert(1)"), null);
    assert.equal(sanitizeHref("data:text/html,<script>alert(1)</script>"), null);
    assert.equal(sanitizeHref("vbscript:msgbox(1)"), null);
  });
});
