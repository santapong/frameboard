import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  pickBestPorts,
  routeObstacleAvoidingEdge,
  segmentHitsRect,
  type LabelRect,
  type WorldRect,
} from "../../src/shared/edgeRouter.js";

describe("Obstacle-avoiding edge router & smart label placement", () => {
  it("detours an orthogonal arrow around a blocking middle card", () => {
    const obstacles: WorldRect[] = [
      { id: "a", x: 0, y: 0, w: 180, h: 80 },
      { id: "blocker", x: 240, y: -10, w: 180, h: 100 },
      { id: "b", x: 480, y: 0, w: 180, h: 80 },
    ];
    const res = routeObstacleAvoidingEdge({
      sourceId: "a",
      targetId: "b",
      sourceX: 180,
      sourceY: 40,
      sourcePort: "right",
      targetX: 480,
      targetY: 40,
      targetPort: "left",
      style: "orthogonal",
      obstacles,
      label: "RPC",
    });

    assert.equal(res.detoured, true);
    const blockerInner: LabelRect = { x: 242, y: -8, w: 176, h: 96 };
    for (let i = 0; i < res.points.length - 1; i++) {
      assert.equal(
        segmentHitsRect(res.points[i], res.points[i + 1], blockerInner),
        false,
        `Segment ${i} should not cut through blocker`,
      );
    }
    // Label pill center must also stay outside the blocker
    assert.ok(
      res.labelX < 240 || res.labelX > 420 || res.labelY < -10 || res.labelY > 90,
      `Label (${res.labelX}, ${res.labelY}) should sit clear of blocker`,
    );
  });

  it("detours a straight diagonal arrow when another node blocks the chord", () => {
    const obstacles: WorldRect[] = [
      { id: "auth", x: 0, y: 200, w: 200, h: 80 },
      { id: "mcp", x: 300, y: 210, w: 180, h: 80 },
      { id: "gis", x: 640, y: 200, w: 200, h: 80 },
    ];
    const res = routeObstacleAvoidingEdge({
      sourceId: "auth",
      targetId: "gis",
      sourceX: 200,
      sourceY: 240,
      sourcePort: "right",
      targetX: 640,
      targetY: 240,
      targetPort: "left",
      style: "straight",
      obstacles,
      label: "GIS token",
    });
    assert.equal(res.detoured, true);
    const mcpInner: LabelRect = { x: 302, y: 212, w: 176, h: 76 };
    for (let i = 0; i < res.points.length - 1; i++) {
      assert.equal(segmentHitsRect(res.points[i], res.points[i + 1], mcpInner), false);
    }
  });

  it("prevents overlapping label pills across parallel edges", () => {
    const obstacles: WorldRect[] = [
      { id: "a", x: 0, y: 0, w: 180, h: 80 },
      { id: "b", x: 360, y: 0, w: 180, h: 80 },
    ];
    const claimed: LabelRect[] = [];
    const e1 = routeObstacleAvoidingEdge({
      sourceId: "a",
      targetId: "b",
      sourceX: 180,
      sourceY: 40,
      sourcePort: "right",
      targetX: 360,
      targetY: 40,
      targetPort: "left",
      style: "orthogonal",
      obstacles,
      label: "SQLAlchemy",
      claimedLabels: claimed,
    });
    const e2 = routeObstacleAvoidingEdge({
      sourceId: "a",
      targetId: "b",
      sourceX: 180,
      sourceY: 40,
      sourcePort: "right",
      targetX: 360,
      targetY: 40,
      targetPort: "left",
      style: "orthogonal",
      obstacles,
      label: "ARQ jobs",
      claimedLabels: claimed,
    });
    const dist = Math.hypot(e1.labelX - e2.labelX, e1.labelY - e2.labelY);
    assert.ok(dist >= 18, `Expected separated labels, got dist=${dist.toFixed(1)}`);
  });

  it("auto-picks clean unobstructed facing ports", () => {
    const a: WorldRect = { id: "a", x: 0, y: 0, w: 180, h: 80 };
    const b: WorldRect = { id: "b", x: 0, y: 200, w: 180, h: 80 };
    const best = pickBestPorts(a, b, [a, b]);
    assert.equal(best.sourcePort, "bottom");
    assert.equal(best.targetPort, "top");
  });

  it("escapes a tight 24px vertical gap between stacked cards without crossing diagonally", () => {
    // Reproduces Frame 01: Auth -> GIS with GET /api/health sitting only 24px below Auth
    const obstacles: WorldRect[] = [
      { id: "auth", x: 354, y: 360, w: 230, h: 78 },
      { id: "health", x: 354, y: 462, w: 230, h: 78 },
      { id: "mcp", x: 664, y: 458, w: 178, h: 82 },
      { id: "workers", x: 922, y: 458, w: 184, h: 82 },
      { id: "gis", x: 1182, y: 462, w: 236, h: 78 },
    ];
    const res = routeObstacleAvoidingEdge({
      sourceId: "auth",
      targetId: "gis",
      sourceX: 469,
      sourceY: 438,
      sourcePort: "bottom",
      targetX: 1300,
      targetY: 540,
      targetPort: "bottom",
      style: "orthogonal",
      obstacles,
      label: "GIS token",
    });

    assert.equal(res.detoured, true);
    for (const o of [obstacles[1], obstacles[2], obstacles[3]]) {
      const inner: LabelRect = { x: o.x + 2, y: o.y + 2, w: o.w - 4, h: o.h - 4 };
      for (let i = 0; i < res.points.length - 1; i++) {
        assert.equal(
          segmentHitsRect(res.points[i], res.points[i + 1], inner),
          false,
          `Segment ${i} crossed obstacle "${o.id}"`,
        );
      }
    }
  });

  it("keeps 'proxy' in a 24px vertical gap and 'tool calls' across a 2px jog completely clear of obstacles", () => {
    const gapObs: WorldRect[] = [
      { id: "n_edge", x: 354, y: 196, w: 230, h: 78 },
      { id: "n_auth", x: 354, y: 298, w: 230, h: 78 },
    ];
    const proxyRes = routeObstacleAvoidingEdge({
      sourceId: "n_edge",
      targetId: "n_auth",
      sourceX: 469,
      sourceY: 274,
      sourcePort: "bottom",
      targetX: 469,
      targetY: 298,
      targetPort: "top",
      style: "orthogonal",
      obstacles: gapObs,
      label: "proxy",
    });
    const proxyW = Math.max(4, "proxy".length) * 6.5 + 16;
    const proxyBox = { x: proxyRes.labelX - proxyW / 2, y: proxyRes.labelY - 11, w: proxyW, h: 22 };
    for (const o of gapObs) {
      const ox = Math.min(proxyBox.x + proxyBox.w, o.x + o.w) - Math.max(proxyBox.x, o.x);
      const oy = Math.min(proxyBox.y + proxyBox.h, o.y + o.h) - Math.max(proxyBox.y, o.y);
      assert.ok(ox <= 0 || oy <= 0, `"proxy" overlapped "${o.id}" by ${ox.toFixed(1)}x${oy.toFixed(1)}px`);
    }

    const jogObs: WorldRect[] = [
      { id: "n_fastapi", x: 962, y: 196, w: 184, h: 84 },
      { id: "n_llm", x: 1222, y: 194, w: 196, h: 84 },
    ];
    const tcRes = routeObstacleAvoidingEdge({
      sourceId: "n_fastapi",
      targetId: "n_llm",
      sourceX: 1146,
      sourceY: 238,
      sourcePort: "right",
      targetX: 1222,
      targetY: 236,
      targetPort: "left",
      style: "orthogonal",
      obstacles: jogObs,
      label: "tool calls",
    });
    const tcW = Math.max(4, "tool calls".length) * 6.5 + 16;
    const tcBox = { x: tcRes.labelX - tcW / 2, y: tcRes.labelY - 11, w: tcW, h: 22 };
    for (const o of jogObs) {
      const ox = Math.min(tcBox.x + tcBox.w, o.x + o.w) - Math.max(tcBox.x, o.x);
      const oy = Math.min(tcBox.y + tcBox.h, o.y + o.h) - Math.max(tcBox.y, o.y);
      assert.ok(ox <= 0 || oy <= 0, `"tool calls" overlapped "${o.id}" by ${ox.toFixed(1)}x${oy.toFixed(1)}px`);
    }
  });
});
