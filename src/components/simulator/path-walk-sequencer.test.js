import { describe, expect, it } from "vitest";
import {
  WeightedGraph,
  applyEdgeDamage,
  applyNodeDamage,
} from "@/simulation/graph.js";
import { buildPathWalkSteps } from "./path-walk-sequencer.js";

describe("path walk sequencer", () => {
  it("emits A-B-C-E-F in strict node edge alternation", () => {
    const graph = WeightedGraph.baseline();
    const plan = buildPathWalkSteps(graph, "A", "F", {});
    expect(plan.events.map((e) => e.type)).toEqual([
      "node",
      "edge",
      "node",
      "edge",
      "node",
      "edge",
      "node",
      "edge",
      "node",
      "complete",
    ]);
    expect(plan.events.filter((e) => e.type === "node").map((e) => e.id)).toEqual([
      "A",
      "B",
      "C",
      "E",
      "F",
    ]);
    expect(plan.events.filter((e) => e.type === "edge").map((e) => e.id)).toEqual([
      "A-B",
      "B-C",
      "C-E",
      "E-F",
    ]);
  });

  it("uses alternate route A-D-E-F after B-C damage", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 100);
    const plan = buildPathWalkSteps(graph, "A", "F", {});
    const nodes = plan.events.filter((e) => e.type === "node").map((e) => e.id);
    expect(nodes).toEqual(["A", "D", "E", "F"]);
  });

  it("returns unreachable when a damaged node blocks the route", () => {
    const graph = WeightedGraph.baseline();
    applyNodeDamage(graph, "F", 100);
    const plan = buildPathWalkSteps(graph, "A", "F", {});
    expect(plan.reachable).toBe(false);
    expect(plan.steps).toEqual([]);
  });

  it("returns unreachable when only route to F is severed", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 100);
    applyEdgeDamage(graph, "E-F", 100);
    applyEdgeDamage(graph, "C-E", 100);
    applyNodeDamage(graph, "F", 100);
    const plan = buildPathWalkSteps(graph, "A", "F", {});
    expect(plan.reachable).toBe(false);
  });
});