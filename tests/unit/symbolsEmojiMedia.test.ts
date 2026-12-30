import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exportBoardToMarkdown } from "../../src/shared/markdownExport.js";
import {
  BoardDocumentSchema,
  createBlankBoard,
  isSafeMediaSrc,
} from "../../src/shared/schema.js";
import { SYMBOL_CATEGORIES, SYMBOL_LIST } from "../../src/shared/symbols.js";

describe("106 logos/symbols, Emoji stamps, GIF/Media, and extended formal widgets", () => {
  it("covers all 6 symbol categories including 38 infra/tech brand logos", () => {
    assert.equal(SYMBOL_CATEGORIES.length, 6);
    assert.equal(SYMBOL_LIST.length, 106);
    for (const cat of SYMBOL_CATEGORIES) {
      assert.ok(SYMBOL_LIST.some((s) => s.category === cat.key));
    }

    const doc = createBlankBoard("b_sym", "Symbols");
    doc.nodes.push({
      id: "u1",
      kind: "uml.service",
      position: { x: 0, y: 0 },
      size: { width: 180, height: 84 },
      data: { title: "Launch", accentColor: "#2563EB", icon: "logo-aws" },
    });
    assert.equal(BoardDocumentSchema.safeParse(doc).success, true);

    const k8s = structuredClone(doc);
    (k8s.nodes[0].data as Record<string, unknown>).icon = "logo-k8s";
    assert.equal(BoardDocumentSchema.safeParse(k8s).success, true);

    const fun = structuredClone(doc);
    (fun.nodes[0].data as Record<string, unknown>).icon = "party-popper";
    assert.equal(BoardDocumentSchema.safeParse(fun).success, true);

    const bad = structuredClone(doc);
    (bad.nodes[0].data as Record<string, unknown>).icon = "not-a-symbol";
    assert.equal(BoardDocumentSchema.safeParse(bad).success, false);
  });

  it("validates Code, Callout, Zone/Section, and Timeline nodes + Markdown export", () => {
    const doc = createBlankBoard("b_ext_widgets", "Extended");
    doc.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 800, height: 500 },
        data: { title: "Architecture", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
      },
      {
        id: "sec1",
        kind: "section",
        parentId: "f1",
        position: { x: 20, y: 60 },
        size: { width: 360, height: 220 },
        data: { label: "Private VPC", tint: "#EFF6FF", borderColor: "#93C5FD", dashed: true },
      },
      {
        id: "code1",
        kind: "code",
        parentId: "f1",
        position: { x: 400, y: 60 },
        size: { width: 320, height: 180 },
        data: { title: "Health Check", language: "json", code: '{"ok":true}' },
      },
      {
        id: "call1",
        kind: "callout",
        parentId: "f1",
        position: { x: 20, y: 300 },
        size: { width: 320, height: 100 },
        data: { title: "Security Rule", body: "Bind loopback by default.", tone: "warning" },
      },
      {
        id: "tl1",
        kind: "timeline",
        parentId: "f1",
        position: { x: 360, y: 300 },
        size: { width: 420, height: 150 },
        data: {
          title: "Launch Plan",
          milestones: [
            { id: "m1", title: "Alpha", date: "W1", status: "done" },
            { id: "m2", title: "Beta", date: "W2", status: "active" },
          ],
        },
      },
    );
    assert.equal(BoardDocumentSchema.safeParse(doc).success, true);
    const md = exportBoardToMarkdown(doc);
    assert.match(md, /\[Zone\].*Private VPC/);
    assert.match(md, /\[Code:json\].*Health Check/);
    assert.match(md, /\[Callout:WARNING\].*Security Rule/);
    assert.match(md, /\[Timeline\].*Launch Plan/);
  });

  it("enforces strict safe URL & data URI allowlist for GIF/media nodes", () => {
    assert.equal(isSafeMediaSrc("https://media.example.com/ship.gif"), true);
    assert.equal(isSafeMediaSrc("http://127.0.0.1:8787/test.png"), true);
    assert.equal(
      isSafeMediaSrc("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"),
      true,
    );
    assert.equal(isSafeMediaSrc("data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA="), true);

    // Block XSS & insecure external HTTP
    assert.equal(isSafeMediaSrc("javascript:alert(1)"), false);
    assert.equal(isSafeMediaSrc("data:image/svg+xml;base64,PHN2Zy8+"), false);
    assert.equal(isSafeMediaSrc("data:text/html;base64,PGh0bWw+"), false);
    assert.equal(isSafeMediaSrc("http://evil.example/cat.gif"), false);
  });

  it("validates emoji & media nodes and exports clean Markdown", () => {
    const doc = createBlankBoard("b_em", "Reactions");
    doc.nodes.push(
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 500, height: 340 },
        data: { title: "Launch Party", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 },
      },
      {
        id: "em1",
        kind: "emoji",
        parentId: "f1",
        position: { x: 40, y: 80 },
        size: { width: 96, height: 96 },
        data: { emoji: "🚀", label: "Shipped!" },
      },
      {
        id: "med1",
        kind: "media",
        parentId: "f1",
        position: { x: 180, y: 80 },
        size: { width: 240, height: 180 },
        data: {
          src: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
          alt: "Celebration",
          mimeType: "image/gif",
          fit: "contain",
          caption: "Go-live GIF",
        },
      },
    );
    assert.equal(BoardDocumentSchema.safeParse(doc).success, true);

    const md = exportBoardToMarkdown(doc);
    assert.match(md, /\[Emoji\].*🚀 — Shipped!/);
    assert.match(md, /\[GIF\].*Go-live GIF.*embedded/);
  });
});
