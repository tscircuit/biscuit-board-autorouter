import { expect, test } from "bun:test";
import type { SimpleRouteJson, SimplifiedPcbTrace } from "@tscircuit/core";
import { generateBiscuitBoardHypergraph } from "../lib";
import {
  assertExpandedTraceClearance,
  compactExpandedTraceRoute,
  fitExpandedTraceWidthsToClearance,
} from "../lib/expand-biscuit-board-traces-solver";

const makeTrace = (
  pcbTraceId: string,
  connectionName: string,
  route: SimplifiedPcbTrace["route"],
): SimplifiedPcbTrace => ({
  type: "pcb_trace",
  pcb_trace_id: pcbTraceId,
  connection_name: connectionName,
  connectsTo: [],
  route,
});

test("assertExpandedTraceClearance recognizes split sub-segments on long baseline wires", () => {
  const input: SimpleRouteJson = {
    bounds: { minX: 0, minY: 0, maxX: 60, maxY: 20 },
    layerCount: 1,
    minTraceWidth: 0.15,
    minTraceToPadEdgeClearance: 0.1,
    defaultObstacleMargin: 0.1,
    connections: [],
    obstacles: [
      {
        type: "rect",
        center: { x: 25, y: 10.2 },
        width: 2,
        height: 0.3,
        layers: ["top"],
        connectedTo: ["other_net"],
      },
    ],
  };
  const prepared = generateBiscuitBoardHypergraph(input, {
    gridClearance: 0.1,
  });

  const baseline = [
    makeTrace("trace_1", "net_a", [
      { route_type: "wire", x: 0, y: 10, layer: "top", width: 0.2 },
      { route_type: "wire", x: 50, y: 10, layer: "top", width: 0.2 },
    ]),
  ];
  // Same baseline wire split at midpoint with 5e-9 float drift (well inside 1e-7)
  const expanded = [
    makeTrace("trace_1", "net_a", [
      { route_type: "wire", x: 0, y: 10, layer: "top", width: 0.2 },
      { route_type: "wire", x: 25, y: 10 + 5e-9, layer: "top", width: 0.2 },
      { route_type: "wire", x: 50, y: 10, layer: "top", width: 0.2 },
    ]),
  ];

  expect(() =>
    assertExpandedTraceClearance(prepared, expanded, baseline),
  ).not.toThrow();
});

test("fitExpandedTraceWidthsToClearance respects circular obstacle radius instead of bounding square", () => {
  const input: SimpleRouteJson = {
    bounds: { minX: 0, minY: 0, maxX: 20, maxY: 20 },
    layerCount: 1,
    minTraceWidth: 0.15,
    minTraceToPadEdgeClearance: 0.1,
    defaultObstacleMargin: 0.1,
    connections: [],
    obstacles: [
      {
        type: "rect",
        shape: "circle",
        center: { x: 5, y: 5 },
        width: 2,
        height: 2,
        layers: ["top"],
        connectedTo: ["other_net"],
      },
    ],
  };
  const prepared = generateBiscuitBoardHypergraph(input, {
    gridClearance: 0.1,
  });

  // Diagonal line x + y = 12.50912 passes at Euclidean distance 1.774 from (5, 5)
  // (0.774mm outside the radius-1 circle, well clear for width 0.5mm),
  // while only 0.36mm from the circumscribed 2x2 square's corner at (6, 6)
  // (which clears pass-1 0.10mm margin but fails pass-2 0.125mm square check).
  const expanded = [
    makeTrace("trace_diag", "net_a", [
      { route_type: "wire", x: 5.5, y: 7.00912, layer: "top", width: 0.5 },
      { route_type: "wire", x: 7.00912, y: 5.5, layer: "top", width: 0.5 },
    ]),
  ];
  const baseline = [
    makeTrace("trace_diag", "net_a", [
      { route_type: "wire", x: 5.5, y: 7.00912, layer: "top", width: 0.15 },
      { route_type: "wire", x: 7.00912, y: 5.5, layer: "top", width: 0.15 },
    ]),
  ];

  const fitted = fitExpandedTraceWidthsToClearance(
    prepared,
    expanded,
    baseline,
  );
  const start = fitted[0]!.route[0]!;
  expect(start.route_type).toBe("wire");
  if (start.route_type === "wire") {
    expect(start.width).toBeCloseTo(0.5, 6);
  }
});

test("compactExpandedTraceRoute preserves short 90-degree corners", () => {
  const route: SimplifiedPcbTrace["route"] = [
    { route_type: "wire", x: 0, y: 0, layer: "top", width: 0.15 },
    { route_type: "wire", x: 0.0002, y: 0, layer: "top", width: 0.15 },
    { route_type: "wire", x: 0.0002, y: 0.0002, layer: "top", width: 0.15 },
  ];

  const compacted = compactExpandedTraceRoute(route);
  expect(compacted).toHaveLength(3);
  expect(compacted[1]).toMatchObject({ x: 0.0002, y: 0 });
});

test("fitExpandedTraceWidthsToClearance matches long baseline segments within Euclidean epsilon", () => {
  const input: SimpleRouteJson = {
    bounds: { minX: 0, minY: 0, maxX: 60, maxY: 20 },
    layerCount: 1,
    minTraceWidth: 0.15,
    minTraceToPadEdgeClearance: 0.1,
    defaultObstacleMargin: 0.1,
    connections: [],
    obstacles: [
      {
        type: "rect",
        center: { x: 25, y: 10.4 },
        width: 2,
        height: 0.4,
        layers: ["top"],
        connectedTo: ["other_net"],
      },
    ],
  };
  const prepared = generateBiscuitBoardHypergraph(input, {
    gridClearance: 0.1,
  });

  // Baseline has a 50mm horizontal segment at y = 10 with width 0.30.
  // Expanded route splits it at x = 25 with 5e-9 float drift (well within 1e-7).
  // Clamping against the obstacle should fall back to baselineWidth (0.30),
  // not minTraceWidth (0.15).
  const baseline = [
    makeTrace("trace_long", "net_a", [
      { route_type: "wire", x: 0, y: 10, layer: "top", width: 0.3 },
      { route_type: "wire", x: 50, y: 10, layer: "top", width: 0.3 },
    ]),
  ];
  const expanded = [
    makeTrace("trace_long", "net_a", [
      { route_type: "wire", x: 0, y: 10, layer: "top", width: 0.8 },
      { route_type: "wire", x: 25, y: 10 + 5e-9, layer: "top", width: 0.8 },
      { route_type: "wire", x: 50, y: 10, layer: "top", width: 0.8 },
    ]),
  ];

  const fitted = fitExpandedTraceWidthsToClearance(
    prepared,
    expanded,
    baseline,
  );
  const first = fitted[0]!.route[0]!;
  expect(first.route_type).toBe("wire");
  if (first.route_type === "wire") {
    expect(first.width).toBeCloseTo(0.3, 6);
  }
});
