import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  changeNodeZOrder,
  convertCardToSticky,
  convertStickyToCard,
  convertUmlKind,
  extractKanbanCardToSticky,
  reverseEdge,
  serializeChecklistMarkdown,
  serializeKanbanMarkdown,
  serializeTableCsv,
  serializeTableMarkdown,
  tableMutate,
  wrapSelectionInFrame,
} from "../../src/shared/commands.js";
import {
  createBlankBoard,
  MAX_TABLE_COLS,
  MAX_TABLE_ROWS,
  type ChecklistNode,
  type KanbanNode,
  type TableNode,
} from "../../src/shared/schema.js";

describe("Right-click context menu pure commands", () => {
  it("reverses connector direction and swaps ports cleanly", () => {
    const doc = createBlankBoard("b_rev", "Rev");
    doc.nodes.push(
      { id: "a", kind: "uml.actor", position: { x: 0, y: 0 }, size: { width: 120, height: 80 }, data: { title: "A", accentColor: "#475569" } },
      { id: "b", kind: "uml.service", position: { x: 240, y: 0 }, size: { width: 160, height: 80 }, data: { title: "B", accentColor: "#2563EB" } },
    );
    doc.edges.push({
      id: "e1",
      source: "a",
      sourcePort: "right",
      target: "b",
      targetPort: "left",
      style: "orthogonal",
      arrowEnd: "arrow",
      label: "HTTP",
    });

    const res = reverseEdge(doc, "e1");
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.doc.edges[0].source, "b");
    assert.equal(res.doc.edges[0].sourcePort, "left");
    assert.equal(res.doc.edges[0].target, "a");
    assert.equal(res.doc.edges[0].targetPort, "right");
    assert.equal(res.doc.edges[0].label, "HTTP");
  });

  it("reorders non-frame zIndex staying >= 1 and blocks locked nodes", () => {
    const doc = createBlankBoard("b_z", "Z");
    doc.nodes.push(
      { id: "n1", kind: "sticky", position: { x: 0, y: 0 }, size: { width: 120, height: 100 }, zIndex: 10, data: { text: "1", tone: "amber" } },
      { id: "n2", kind: "sticky", position: { x: 20, y: 20 }, size: { width: 120, height: 100 }, zIndex: 15, data: { text: "2", tone: "sky" } },
    );

    const front = changeNodeZOrder(doc, "n1", "front");
    assert.equal(front.ok, true);
    if (!front.ok) return;
    assert.equal(front.doc.nodes[0].zIndex, 16);

    const back = changeNodeZOrder(front.doc, "n2", "back");
    assert.equal(back.ok, true);
    if (!back.ok) return;
    assert.equal(back.doc.nodes[1].zIndex, 9);

    const lockedDoc = structuredClone(doc);
    lockedDoc.nodes[0].locked = true;
    assert.equal(changeNodeZOrder(lockedDoc, "n1", "front").ok, false);
  });

  it("wraps selection in a new frame keeping world coords and Q4 rules", () => {
    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;
    const doc = createBlankBoard("b_wrap", "Wrap");
    doc.nodes.push(
      { id: "f1", kind: "frame", position: { x: 0, y: 0 }, size: { width: 500, height: 300 }, data: { title: "F1", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 } },
      { id: "n1", kind: "uml.service", parentId: "f1", position: { x: 40, y: 80 }, size: { width: 160, height: 80 }, data: { title: "S1", accentColor: "#2563EB" } },
      { id: "n2", kind: "uml.service", position: { x: 300, y: 120 }, size: { width: 160, height: 80 }, data: { title: "S2", accentColor: "#2563EB" } },
    );
    const res = wrapSelectionInFrame(doc, ["n1", "n2"], makeId, "Wrapped");
    assert.equal(res.ok, true);
    if (!res.ok) return;
    const newFrame = res.doc.nodes.find((n) => n.id === res.frameId)!;
    assert.equal(newFrame.kind, "frame");
    const n1 = res.doc.nodes.find((n) => n.id === "n1")!;
    const n2 = res.doc.nodes.find((n) => n.id === "n2")!;
    assert.equal(n1.parentId, res.frameId);
    assert.equal(n2.parentId, res.frameId);
    assert.equal(newFrame.position.x + n1.position.x, 40);
    assert.equal(newFrame.position.y + n1.position.y, 80);
    assert.equal(newFrame.position.x + n2.position.x, 300);
    assert.equal(newFrame.position.y + n2.position.y, 120);

    // Rejects wrapping a frame (Q4 1-level containment)
    assert.equal(wrapSelectionInFrame(doc, ["f1"], makeId).ok, false);
  });

  it("converts sticky <-> card and UML shape kind while preserving edges", () => {
    const doc = createBlankBoard("b_conv", "Conv");
    doc.nodes.push(
      { id: "s1", kind: "sticky", position: { x: 10, y: 20 }, size: { width: 160, height: 110 }, data: { text: "Auth spec\nCheck expiry", tone: "sky" } },
      { id: "u1", kind: "uml.service", position: { x: 260, y: 20 }, size: { width: 180, height: 88 }, data: { title: "Gateway", icon: "gateway", accentColor: "#2563EB" } },
    );
    doc.edges.push({ id: "e1", source: "s1", sourcePort: "right", target: "u1", targetPort: "left", style: "orthogonal", arrowEnd: "arrow" });

    const toCard = convertStickyToCard(doc, "s1");
    assert.equal(toCard.ok, true);
    if (!toCard.ok) return;
    const card = toCard.doc.nodes.find((n) => n.id === "s1")!;
    assert.equal(card.kind, "card");
    if (card.kind === "card") {
      assert.equal(card.data.title, "Auth spec");
      assert.equal(card.data.body, "Check expiry");
    }

    const backSticky = convertCardToSticky(toCard.doc, "s1", "emerald");
    assert.equal(backSticky.ok, true);
    if (!backSticky.ok) return;
    const sticky = backSticky.doc.nodes.find((n) => n.id === "s1")!;
    assert.equal(sticky.kind, "sticky");
    if (sticky.kind === "sticky") {
      assert.equal(sticky.data.text, "Auth spec\nCheck expiry");
      assert.equal(sticky.data.tone, "emerald");
    }

    const umlSwap = convertUmlKind(backSticky.doc, "u1", "uml.decision");
    assert.equal(umlSwap.ok, true);
    if (!umlSwap.ok) return;
    const decision = umlSwap.doc.nodes.find((n) => n.id === "u1")!;
    assert.equal(decision.kind, "uml.decision");
    if (decision.kind === "uml.decision") {
      assert.equal(decision.data.icon, "gateway");
      assert.equal(decision.size.height, 112);
    }
    assert.equal(umlSwap.doc.edges.length, 1);
  });

  it("extracts Kanban card to sticky note atomically", () => {
    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;
    const doc = createBlankBoard("b_ext", "Ext");
    doc.nodes.push({
      id: "k1",
      kind: "kanban",
      position: { x: 20, y: 40 },
      size: { width: 420, height: 240 },
      data: {
        title: "Board",
        columns: [
          { id: "c1", title: "Todo", items: [{ id: "i1", title: "Verify TLS", tag: "rose" }] },
        ],
      },
    });
    const res = extractKanbanCardToSticky(doc, "k1", "c1", "i1", makeId);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    const kb = res.doc.nodes.find((n) => n.id === "k1") as KanbanNode;
    assert.equal(kb.data.columns[0].items.length, 0);
    const st = res.doc.nodes.find((n) => n.id === res.createdStickyId)!;
    assert.equal(st.kind, "sticky");
    if (st.kind === "sticky") {
      assert.equal(st.data.text, "Verify TLS");
      assert.equal(st.data.tone, "rose");
    }
  });

  it("handles table insert/dup/delete/bounds & CSV/Markdown serializers", () => {
    const doc = createBlankBoard("b_tbl", "Tbl");
    const table: TableNode = {
      id: "t1",
      kind: "table",
      position: { x: 0, y: 0 },
      size: { width: 320, height: 180 },
      data: {
        title: "API \"Spec\"",
        headers: ["Name", "Note"],
        rows: [["Auth", "JWT, cookie"]],
      },
    };
    doc.nodes.push(table);

    // Min 1 row / 1 col guard
    assert.equal(tableMutate(doc, "t1", { type: "deleteRow", rowIdx: 0 }).ok, false);
    const r1 = tableMutate(doc, "t1", { type: "duplicateRow", rowIdx: 0 });
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    const r2 = tableMutate(r1.doc, "t1", { type: "insertColRight", colIdx: 0 });
    assert.equal(r2.ok, true);
    if (!r2.ok) return;
    const mutated = r2.doc.nodes[0] as TableNode;
    assert.equal(mutated.data.headers.length, 3);
    assert.equal(mutated.data.rows.length, 2);
    assert.ok(mutated.data.rows.every((row) => row.length === 3));

    const maxColsDoc = structuredClone(doc);
    (maxColsDoc.nodes[0] as TableNode).data.headers = Array.from({ length: MAX_TABLE_COLS }, (_, i) => `C${i}`);
    (maxColsDoc.nodes[0] as TableNode).data.rows = [Array.from({ length: MAX_TABLE_COLS }, () => "")];
    assert.equal(tableMutate(maxColsDoc, "t1", { type: "insertColRight", colIdx: 0 }).ok, false);

    const maxRowsDoc = structuredClone(doc);
    (maxRowsDoc.nodes[0] as TableNode).data.rows = Array.from({ length: MAX_TABLE_ROWS }, () => ["a", "b"]);
    assert.equal(tableMutate(maxRowsDoc, "t1", { type: "insertRowBelow", rowIdx: 0 }).ok, false);

    // Serializers
    assert.equal(serializeTableCsv(table), 'Name,Note\nAuth,"JWT, cookie"');
    assert.match(serializeTableMarkdown(table), /\| Auth \| JWT, cookie \|/);

    const chk: ChecklistNode = {
      id: "c1",
      kind: "checklist",
      position: { x: 0, y: 0 },
      size: { width: 220, height: 160 },
      data: { title: "QA", items: [{ id: "1", text: "IME", done: true }, { id: "2", text: "Docker", done: false }] },
    };
    assert.match(serializeChecklistMarkdown(chk), /- \[x\] IME\n- \[ \] Docker/);

    const kb: KanbanNode = {
      id: "k1",
      kind: "kanban",
      position: { x: 0, y: 0 },
      size: { width: 400, height: 200 },
      data: { title: "Sprint", columns: [{ id: "c1", title: "Todo", items: [{ id: "i", title: "Ship", tag: "sky" }] }] },
    };
    assert.match(serializeKanbanMarkdown(kb), /#### Todo \(1\)\n- Ship `#sky`/);
  });
});
