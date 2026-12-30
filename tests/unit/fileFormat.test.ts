import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  isAcceptedBoardFilename,
  serializeCanonicalBoard,
  toBoardSlug,
  toFrameboardFilename,
} from "../../src/shared/fileFormat.js";
import { createBlankBoard, validateBoardDocument } from "../../src/shared/schema.js";

describe("Canonical *.frameboard.json file format", () => {
  it("generates safe filenames and accepts .frameboard.json, .fboard, .json", () => {
    assert.equal(toBoardSlug("Auth Service v2!"), "auth-service-v2");
    assert.equal(toBoardSlug("ออกแบบระบบ", "b_th01"), "b_th01");
    assert.equal(toFrameboardFilename("Auth Service", "json", "b1"), "auth-service.frameboard.json");
    assert.equal(toFrameboardFilename("Auth Service", "md", "b1"), "auth-service.frameboard.md");
    assert.equal(toFrameboardFilename("Auth Service", "svg", "b1"), "auth-service.frameboard.svg");

    assert.equal(isAcceptedBoardFilename("arch.frameboard.json"), true);
    assert.equal(isAcceptedBoardFilename("legacy.fboard"), true);
    assert.equal(isAcceptedBoardFilename("backup.json"), true);
    assert.equal(isAcceptedBoardFilename("diagram.drawio"), false);
  });

  it("serializes deterministically (sorted keys/nodes/edges), includes $schema, and strips runtime timer", () => {
    const a = createBlankBoard("b_canon", "Canonical");
    a.timer = { running: true, durationMs: 300000, remainingMs: 12345, endsAt: "2026-12-24T00:00:00Z" };
    a.nodes.push(
      { id: "n_b", kind: "sticky", position: { x: 10.129, y: 20.441 }, size: { width: 150, height: 100 }, data: { text: "B", tone: "sky" } },
      { id: "f_1", kind: "frame", position: { x: 0, y: 0 }, size: { width: 400, height: 300 }, data: { title: "F", fill: "#FFFFFF", borderColor: "#CBD5E1", clipContent: true, order: 0 } },
    );
    a.edges.push(
      { id: "e_2", source: "n_b", sourcePort: "right", target: "f_1", targetPort: "left", style: "orthogonal", arrowEnd: "arrow" },
      { id: "e_1", source: "f_1", sourcePort: "right", target: "n_b", targetPort: "left", style: "orthogonal", arrowEnd: "arrow" },
    );

    const b = structuredClone(a);
    b.nodes.reverse();
    b.edges.reverse();
    b.timer = { running: true, durationMs: 300000, remainingMs: 999, endsAt: "2026-12-24T01:00:00Z" };

    const outA = serializeCanonicalBoard(a);
    const outB = serializeCanonicalBoard(b);
    assert.equal(outA, outB);
    assert.ok(outA.endsWith("\n"));
    const parsed = JSON.parse(outA) as Record<string, unknown>;
    assert.equal(parsed.$schema, "./schema/frameboard.v2.schema.json");
    assert.equal("timer" in parsed, false);

    // Confirm validator accepts $schema cleanly
    const v = validateBoardDocument(parsed);
    assert.equal(v.ok, true);
    if (v.ok) {
      assert.equal(v.value.nodes[0].id, "f_1");
      assert.equal(v.value.nodes[1].position.x, 10.13);
      assert.equal(v.value.edges[0].id, "e_1");
    }
  });

  it("validates shipped examples/auth-service.frameboard.json", () => {
    const file = path.resolve(process.cwd(), "examples/auth-service.frameboard.json");
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    const v = validateBoardDocument(raw);
    assert.equal(v.ok, true);
  });
});
