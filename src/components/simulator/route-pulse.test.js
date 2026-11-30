import { describe, expect, it } from "vitest";
import {
  WeightedGraph,
  applyEdgeDamage,
  applyNodeDamage,
} from "@/simulation/graph.js";
import { buildRoutePulseSteps, routePulseFrameFromSteps } from "./route-pulse.js";

describe("route pulse frames", () => {
  it("alternates one node and one edge at a time", () => {
    const path = ["A", "B", "C", "E", "F"];
    const edgeIds = ["A-B", "B-C", "C-E", "E-F"];
    const graph = WeightedGraph.baseline();
    const steps = buildRoutePulseSteps(graph, path, edgeIds);
    expect(steps.map((s) => s.kind)).toEqual([
      "node",
      "edge",
      "node",
      "edge",
      "node",
      "edge",
      "node",
      "edge",
      "node",
    ]);
    expect(routePulseFrameFromSteps(steps, 0)).toEqual({ kind: "node", nodeId: "A" });
    expect(routePulseFrameFromSteps(steps, 1).kind).toBe("edge");
    expect(routePulseFrameFromSteps(steps, 2)).toEqual({ kind: "node", nodeId: "B" });
  });

  it("stops before a damaged node", () => {
    const graph = WeightedGraph.baseline();
    applyNodeDamage(graph, "C", 50);
    const path = ["A", "B", "C", "E", "F"];
    const edgeIds = ["A-B", "B-C", "C-E", "E-F"];
    const steps = buildRoutePulseSteps(graph, path, edgeIds);
    const nodeIds = steps.filter((s) => s.kind === "node").map((s) => s.nodeId);
    expect(nodeIds).toEqual(["A", "B"]);
    expect(steps.some((s) => s.nodeId === "C")).toBe(false);
  });

  it("stops before a damaged edge on the route", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 100);
    const path = ["A", "B", "C", "E", "F"];
    const edgeIds = ["A-B", "B-C", "C-E", "E-F"];
    const steps = buildRoutePulseSteps(graph, path, edgeIds);
    const nodeIds = steps.filter((s) => s.kind === "node").map((s) => s.nodeId);
    expect(nodeIds).toEqual(["A", "B"]);
    expect(steps.some((s) => s.edgeId === "B-C")).toBe(false);
  });

  it("walks the full safe prefix when the corridor is intact", () => {
    const graph = WeightedGraph.baseline();
    const path = ["A", "B", "C", "E", "F"];
    const edgeIds = ["A-B", "B-C", "C-E", "E-F"];
    const steps = buildRoutePulseSteps(graph, path, edgeIds);
    expect(steps.filter((s) => s.kind === "node").map((s) => s.nodeId)).toEqual(path);
  });
});