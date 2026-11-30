import { describe, expect, it } from "vitest";
import {
  WeightedGraph,
  adaptationStep,
  applyEdgeDamage,
  dijkstra,
  restoreEdge,
} from "./graph.js";
import {
  addStructuralEdge,
  addStructuralNode,
  reconcileLiveGraphEdit,
  suggestEdgeId,
  suggestNodeId,
} from "./graph-editing.js";

describe("dynamic graph editing", () => {
  it("adds and removes nodes with unique IDs", () => {
    const graph = WeightedGraph.baseline();
    const id = addStructuralNode(graph);
    expect(graph.getNode(id)).toBeTruthy();
    graph.deleteNodeStructural(id);
    expect(graph.getNode(id)).toBeFalsy();
  });

  it("creates parallel edges with distinct IDs", () => {
    const graph = new WeightedGraph({
      nodes: [{ id: "A" }, { id: "B" }],
      edges: [{ id: "A-B", source: "A", target: "B", initialWeight: 0.5 }],
    });
    const second = addStructuralEdge(graph, "A", "B", { weight: 0.4 });
    expect(second).toBe("A-B#2");
    expect(graph.edges.size).toBe(2);
  });

  it("rejects invalid edge endpoints and self connections", () => {
    const graph = WeightedGraph.baseline();
    expect(() => suggestEdgeId(graph, "A", "A")).toThrow(/Self-connections/);
    expect(() => addStructuralEdge(graph, "A", "Z")).toThrow();
  });

  it("updates Dijkstra after structural edge add", () => {
    const graph = new WeightedGraph({
      nodes: [{ id: "A" }, { id: "B" }, { id: "C" }],
      edges: [
        { id: "A-B", source: "A", target: "B", initialWeight: 0.2 },
        { id: "B-C", source: "B", target: "C", initialWeight: 0.2 },
      ],
    });
    addStructuralEdge(graph, "A", "C", { weight: 0.9 });
    expect(dijkstra(graph, "A", "C").path).toEqual(["A", "C"]);
  });

  it("deleting a node removes incident edges", () => {
    const graph = WeightedGraph.baseline();
    graph.deleteNodeStructural("C");
    expect(graph.getNode("C")).toBeFalsy();
    expect(graph.getEdge("B-C")).toBeFalsy();
    expect(graph.getEdge("C-E")).toBeFalsy();
  });

  it("never traverses fully damaged edges after structural edits", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 100);
    const route = dijkstra(graph, "A", "F");
    expect(route.edgeIds).not.toContain("B-C");
  });

  it("halts adaptation when the target becomes unreachable", () => {
    const graph = WeightedGraph.baseline();
    graph.deleteNodeStructural("F");
    const result = reconcileLiveGraphEdit(graph, "A", "F");
    expect(result.haltAdaptation).toBe(true);
    expect(result.reachable).toBe(false);
  });

  it("skips plasticity updates on damaged edges", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 40);
    const before = graph.getEdge("B-C").weight;
    const step = adaptationStep(graph, "A", "F", 0.1, 0, 1, { damageFreeRouting: true });
    expect(step.reachable).toBe(true);
    expect(graph.getEdge("B-C").weight).toBe(before);
  });

  it("suggests the next free node id", () => {
    const graph = WeightedGraph.baseline();
    const id = suggestNodeId(graph);
    expect(graph.nodes.has(id)).toBe(false);
    expect(id).toMatch(/^[A-Z]|N\d+$/);
  });

  it("accepts a caller-supplied unique node id", () => {
    const graph = WeightedGraph.baseline();
    const id = addStructuralNode(graph, { id: "Z9" });
    expect(id).toBe("Z9");
    expect(graph.getNode("Z9")).toBeTruthy();
  });

  it("rejects duplicate and malformed node ids", () => {
    const graph = WeightedGraph.baseline();
    expect(() => addStructuralNode(graph, { id: "A" })).toThrow(/already exists/);
    expect(() => addStructuralNode(graph, { id: "9Z" })).toThrow(/letter/);
  });

  it("updates edge weight and keeps Dijkstra in sync", () => {
    const graph = new WeightedGraph({
      nodes: [{ id: "A" }, { id: "B" }, { id: "C" }],
      edges: [
        { id: "A-B", source: "A", target: "B", initialWeight: 0.2 },
        { id: "B-C", source: "B", target: "C", initialWeight: 0.2 },
        { id: "A-C", source: "A", target: "C", initialWeight: 0.1 },
      ],
    });
    graph.updateEdgeWeight("A-C", 0.95);
    expect(dijkstra(graph, "A", "C").edgeIds).toEqual(["A-C"]);
  });

  it("removes structural edges without orphan adjacency entries", () => {
    const graph = WeightedGraph.baseline();
    graph.deleteEdgeStructural("B-C");
    expect(graph.getEdge("B-C")).toBeFalsy();
    expect(graph.validate().valid).toBe(true);
  });

  it("rejects duplicate non-parallel edge ids", () => {
    const graph = new WeightedGraph({
      nodes: [{ id: "A" }, { id: "B" }],
      edges: [{ id: "A-B", source: "A", target: "B", initialWeight: 0.5 }],
    });
    expect(() => addStructuralEdge(graph, "A", "B", { id: "A-B", weight: 0.4 })).toThrow(
      /duplicate/i,
    );
  });

  it("stays reachable after adding a bridging edge during a damaged corridor", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 100);
    addStructuralEdge(graph, "B", "D", { weight: 0.85 });
    const route = dijkstra(graph, "A", "F");
    expect(route.reachable).toBe(true);
    expect(reconcileLiveGraphEdit(graph, "A", "F").haltAdaptation).toBe(false);
  });

  it("restores partial edge damage and recalculates reachability", () => {
    const graph = WeightedGraph.baseline();
    applyEdgeDamage(graph, "B-C", 100);
    restoreEdge(graph, "B-C");
    expect(graph.getEdge("B-C").active).toBe(true);
    expect(dijkstra(graph, "A", "F").path).toEqual(["A", "B", "C", "E", "F"]);
  });
});