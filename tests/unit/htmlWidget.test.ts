import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSandboxedSrcDoc,
  HTML_WIDGET_PRESETS,
} from "../../src/shared/htmlWidgetPresets.js";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import { applyPatchOperations } from "../../src/shared/patches.js";
import { computeProposalVisualDiff } from "../../src/shared/proposalDiff.js";
import {
  HtmlWidgetNodeSchema,
  SCHEMA_VERSION,
  validateBoardDocument,
  type BoardDocument,
} from "../../src/shared/schema.js";

describe("v0.7 Interactive Playable HTML Box (html.widget)", () => {
  it("validates HtmlWidgetNodeSchema and enforces 60k html limit", () => {
    const valid = HtmlWidgetNodeSchema.safeParse({
      id: "hw_1",
      kind: "html.widget",
      position: { x: 20, y: 20 },
      size: { width: 420, height: 320 },
      data: {
        title: "Flow Player",
        description: "Step walkthrough",
        preset: "flow-player",
        accentColor: "#2563EB",
        html: "<button>Play</button>",
      },
    });
    assert.equal(valid.success, true);

    const tooBig = HtmlWidgetNodeSchema.safeParse({
      id: "hw_big",
      kind: "html.widget",
      position: { x: 0, y: 0 },
      size: { width: 420, height: 320 },
      data: {
        title: "Too Big",
        html: "a".repeat(60_001),
      },
    });
    assert.equal(tooBig.success, false);
  });

  it("always injects strict CSP meta tag into sandboxed srcDoc for fragments and full docs", () => {
    const frag = buildSandboxedSrcDoc("<button>Hi</button>");
    assert.match(frag, /http-equiv="Content-Security-Policy"/i);
    assert.match(frag, /default-src 'none'/i);
    assert.match(frag, /<button>Hi<\/button>/);

    const full = buildSandboxedSrcDoc("<!doctype html><html><head><title>Demo</title></head><body>OK</body></html>");
    assert.match(full, /http-equiv="Content-Security-Policy"/i);
    assert.match(full, /default-src 'none'/i);
    assert.match(full, /<title>Demo<\/title>/);

    const htmlNoHead = buildSandboxedSrcDoc("<html><body>No head</body></html>");
    assert.match(htmlNoHead, /http-equiv="Content-Security-Policy"/i);
    assert.match(htmlNoHead, /default-src 'none'/i);
  });

  it("all 5 built-in Astrolab interactive presets work via patches, validation, Markdown export, and PR diff", () => {
    assert.equal(HTML_WIDGET_PRESETS.length, 5);
    const base: BoardDocument = {
      schemaVersion: SCHEMA_VERSION,
      id: "b_html_test",
      title: "HTML Widgets",
      viewport: { x: 0, y: 0, zoom: 1 },
      nodes: [],
      edges: [],
    };
    const ops = [
      { op: "addFrame", ref: "f1", title: "Interactive Stage" },
      ...HTML_WIDGET_PRESETS.map((p, i) => ({
        op: "addNode",
        ref: `hw_${p.id}`,
        parentRefOrId: "f1",
        kind: "html.widget",
        position: { x: 30 + (i % 2) * 460, y: 60 + Math.floor(i / 2) * 350 },
        data: {
          title: p.label,
          description: p.description,
          preset: p.id,
          accentColor: "#2563EB",
          html: p.html,
        },
      })),
    ];

    const applied = applyPatchOperations(base, ops);
    assert.equal(applied.ok, true);
    if (!applied.ok) return;
    const check = validateBoardDocument(applied.doc);
    assert.equal(check.ok, true);

    const md = exportBoardToMarkdown(applied.doc, { version: 2 });
    assert.match(md, /\*\*\[Interactive HTML\]\*\*/);
    assert.match(md, /```html/);

    const firstId = applied.doc.nodes.find((n) => n.kind === "html.widget")!.id;
    const diff = computeProposalVisualDiff(applied.doc, [
      { op: "updateNode", nodeId: firstId, dataPatch: { html: "<div>Updated</div>" } },
    ]);
    assert.equal(diff.ok, true);
    if (!diff.ok) return;
    const entry = diff.nodeDiffsById.get(firstId);
    assert.ok(entry?.fieldChanges.some((c) => c.field === "html" && c.label === "HTML Widget"));
  });
});
