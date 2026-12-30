import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildFrameSvg } from "../../src/client/export/frameExporter.js";
import { mergeBoardBranches } from "../../src/shared/branchMerge.js";
import {
  addEdge,
  clusterStickiesByColor,
  deleteEdge,
  insertNodeOnEdge,
  reverseEdge,
  updateEdge,
} from "../../src/shared/commands.js";
import { tidyFrame } from "../../src/shared/layout.js";
import { createBlankBoard, type BoardDocument, type BoardNode } from "../../src/shared/schema.js";

function makeFixture(): BoardDocument {
  const doc = createBlankBoard("td_board", "TD Sprint Fixture");
  doc.nodes = [
    {
      id: "f1",
      kind: "frame",
      position: { x: 0, y: 0 },
      size: { width: 920, height: 420 },
      data: {
        title: "Core Flow",
        order: 0,
        fill: "#FFFFFF",
        borderColor: "#CBD5E1",
        clipContent: true,
      },
    },
    {
      id: "n_a",
      kind: "uml.service",
      parentId: "f1",
      position: { x: 40, y: 120 },
      size: { width: 180, height: 80 },
      data: { title: "Service A", subtitle: "HTTP" },
    },
    {
      id: "n_mid",
      kind: "uml.service",
      parentId: "f1",
      position: { x: 340, y: 120 },
      size: { width: 180, height: 80 },
      data: { title: "Blocker Mid", subtitle: "Wall" },
    },
    {
      id: "n_b",
      kind: "uml.database",
      parentId: "f1",
      position: { x: 640, y: 120 },
      size: { width: 180, height: 80 },
      data: { title: "DB B", subtitle: "SQLite" },
    },
    {
      id: "sec1",
      kind: "section",
      parentId: "f1",
      position: { x: 24, y: 72 },
      size: { width: 840, height: 280 },
      data: {
        label: "Compute Zone",
        subtitle: "asia-southeast1",
        provider: "gcp",
        items: ["Cloud Run", "SQLite"],
        tint: "#EFF6FF",
        borderColor: "#60A5FA",
        dashed: true,
      },
    },
  ];
  doc.edges = [
    {
      id: "e1",
      source: "n_a",
      sourcePort: "right",
      target: "n_b",
      targetPort: "left",
      style: "orthogonal",
      arrowStart: "diamond",
      arrowEnd: "arrow",
      color: "#2563EB",
      label: "sync",
    },
  ];
  return doc;
}

describe("TD-1: frameExporter SVG parity", () => {
  it("sorts section behind solid nodes, renders provider/subtitle/Inside chips, routes around obstacles, and preserves bidirectional markers", () => {
    const doc = makeFixture();
    const { svg } = buildFrameSvg(doc, "f1");

    // Z-order: section backdrop must appear before UML cards in SVG paint order.
    const sectionIdx = svg.indexOf("Compute Zone");
    const serviceIdx = svg.indexOf("Service A");
    assert.ok(sectionIdx > -1 && serviceIdx > -1 && sectionIdx < serviceIdx);

    // Section provider, subtitle, and Inside chips are exported.
    assert.match(svg, />GCP<\/tspan>/);
    assert.match(svg, /asia-southeast1/);
    assert.match(svg, /Inside:/);
    assert.match(svg, /Cloud Run/);

    // Routed edge path avoids straight horizontal line through n_mid (y = 160).
    const pathMatch = svg.match(/<path d="([^"]+)" fill="none" stroke="#2563EB"/);
    assert.ok(pathMatch, "expected routed edge path");
    assert.ok(
      pathMatch[1].includes(" Q ") || pathMatch[1].split(" L ").length > 2,
      `expected obstacle-avoiding detour path, got: ${pathMatch[1]}`,
    );

    // Distinct per-head/color markers for arrowStart=diamond and arrowEnd=arrow.
    assert.match(svg, /marker-start="url\(#exp-diamond-2563EB\)"/);
    assert.match(svg, /marker-end="url\(#exp-arrow-2563EB\)"/);
    assert.match(svg, /id="exp-diamond-2563EB"/);
    assert.match(svg, /id="exp-arrow-2563EB"/);
  });
});

describe("TD-2: branchMerge lock guard & 3-way metadata/comments/voting", () => {
  it("flags conflicts when theirs edits a node or adds into a frame locked in ours", () => {
    const base = makeFixture();
    const ours = structuredClone(base);
    ours.nodes[0].locked = true; // Lock f1 in ours.
    const theirs = structuredClone(base);
    (theirs.nodes[1].data as { title: string }).title = "Service A Renamed";
    theirs.nodes.push({
      id: "n_new",
      kind: "sticky",
      parentId: "f1",
      position: { x: 80, y: 260 },
      size: { width: 160, height: 100 },
      data: { text: "Sneaky note", tone: "amber" },
    } as BoardNode);

    const preview = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "feat/agent",
    });
    assert.equal(preview.clean, false);
    assert.deepEqual(
      preview.conflicts.map((c) => c.id).sort(),
      ["node:n_a", "node:n_new"],
    );
    assert.ok(preview.conflicts.every((c) => c.fields.includes("locked")));

    // Explicit resolution overrides lock guard when human confirms.
    const resolved = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "feat/agent",
      resolutions: { "node:n_a": "ours", "node:n_new": "theirs" },
    });
    assert.equal(resolved.clean, true);
    assert.ok(resolved.mergedDoc?.nodes.some((n) => n.id === "n_new"));
    assert.equal(
      (resolved.mergedDoc?.nodes.find((n) => n.id === "n_a")?.data as { title: string }).title,
      "Service A",
    );
  });

  it("3-way merges comments, voting.votesByVoter, and metadata tags/group", () => {
    const base = makeFixture();
    base.metadata = { group: "Core", tags: ["v1", "drop-me"] };
    base.comments = [
      {
        id: "c_shared",
        targetId: "n_a",
        author: "Alice",
        text: "Check timeout",
        resolved: false,
        createdAt: "2026-12-28T00:00:00.000Z",
      },
    ];
    base.voting = {
      active: false,
      maxVotesPerPerson: 3,
      votesByVoter: { Alice: ["n_a"] },
    };

    const ours = structuredClone(base);
    ours.metadata = { group: "Core", tags: ["v1", "drop-me", "ours-tag"] };
    ours.comments!.push({
      id: "c_ours",
      author: "Bob",
      text: "Ours comment",
      resolved: false,
      createdAt: "2026-12-28T01:00:00.000Z",
    });

    const theirs = structuredClone(base);
    theirs.metadata = { group: "Platform", tags: ["v1", "theirs-tag"] };
    theirs.comments![0].resolved = true;
    theirs.comments!.push({
      id: "c_theirs",
      author: "Codex",
      text: "Theirs comment",
      resolved: false,
      createdAt: "2026-12-28T02:00:00.000Z",
    });
    theirs.voting = {
      active: true,
      maxVotesPerPerson: 5,
      votesByVoter: { Alice: ["n_a"], Carol: ["n_b"] },
    };

    const out = mergeBoardBranches(base, ours, theirs, {
      targetBranch: "main",
      sourceBranch: "feat/meta",
    });
    assert.equal(out.clean, true);
    assert.ok(out.mergedDoc);
    assert.equal(out.mergedDoc.metadata?.group, "Platform");
    assert.deepEqual(out.mergedDoc.metadata?.tags, ["v1", "ours-tag", "theirs-tag"]);
    assert.equal(out.mergedDoc.comments?.length, 3);
    assert.equal(out.mergedDoc.comments?.find((c) => c.id === "c_shared")?.resolved, true);
    assert.equal(out.mergedDoc.voting?.active, true);
    assert.equal(out.mergedDoc.voting?.maxVotesPerPerson, 5);
    assert.deepEqual(out.mergedDoc.voting?.votesByVoter, { Alice: ["n_a"], Carol: ["n_b"] });
  });
});

describe("TD-4: Lock enforcement on edges, tidyFrame & clusterStickiesByColor", () => {
  it("blocks edge mutations touching locked nodes or locked frames", () => {
    const doc = makeFixture();
    doc.nodes[1].locked = true; // Lock n_a.

    let seq = 0;
    const makeId = (p: string) => `${p}_${++seq}`;

    assert.equal(
      addEdge(doc, {
        id: "e_new",
        source: "n_a",
        sourcePort: "bottom",
        target: "n_mid",
        targetPort: "bottom",
        style: "orthogonal",
        arrowEnd: "arrow",
      }).ok,
      false,
    );
    assert.equal(updateEdge(doc, "e1", { label: "hacked" }).ok, false);
    assert.equal(reverseEdge(doc, "e1").ok, false);
    assert.equal(deleteEdge(doc, "e1").ok, false);
    assert.equal(
      insertNodeOnEdge(
        doc,
        "e1",
        (id, pos, parentId) => ({
          id,
          kind: "uml.service",
          parentId,
          position: pos,
          size: { width: 160, height: 70 },
          data: { title: "Mid", subtitle: "" },
        }),
        makeId,
      ).ok,
      false,
    );
  });

  it("keeps individually locked children pinned during tidyFrame and clusterStickiesByColor", () => {
    const doc = createBlankBoard("lock_layout", "Lock Layout");
    doc.nodes = [
      {
        id: "f1",
        kind: "frame",
        position: { x: 0, y: 0 },
        size: { width: 600, height: 360 },
        data: { title: "Mix", order: 0, fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true },
      },
      {
        id: "s_locked",
        kind: "sticky",
        parentId: "f1",
        locked: true,
        position: { x: 420, y: 210 },
        size: { width: 140, height: 100 },
        data: { text: "Pinned", tone: "amber" },
      },
      {
        id: "s_free1",
        kind: "sticky",
        parentId: "f1",
        position: { x: 300, y: 200 },
        size: { width: 140, height: 100 },
        data: { text: "Free 1", tone: "amber" },
      },
      {
        id: "s_free2",
        kind: "sticky",
        parentId: "f1",
        position: { x: 50, y: 200 },
        size: { width: 140, height: 100 },
        data: { text: "Free 2", tone: "sky" },
      },
    ];

    const tidied = tidyFrame(doc, "f1", "grid");
    assert.equal(tidied.ok, true);
    if (tidied.ok) {
      assert.deepEqual(
        tidied.doc.nodes.find((n) => n.id === "s_locked")?.position,
        { x: 420, y: 210 },
      );
      assert.notDeepEqual(
        tidied.doc.nodes.find((n) => n.id === "s_free1")?.position,
        { x: 300, y: 200 },
      );
    }

    const clustered = clusterStickiesByColor(doc, "f1");
    assert.equal(clustered.ok, true);
    if (clustered.ok) {
      assert.deepEqual(
        clustered.doc.nodes.find((n) => n.id === "s_locked")?.position,
        { x: 420, y: 210 },
      );
    }
  });
});
