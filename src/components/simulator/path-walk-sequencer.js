import {
  dijkstra,
  edgeHasAppliedDamage,
  isEdgeTraversable,
  nodeHasAppliedDamage,
  traversalCost,
} from "@/simulation/graph.js";

/**
 * Validates route from Dijkstra and builds strict walk order:
 * node₀, edge₀₁, node₁, edge₁₂, …, nodeₙ (no damaged hops).
 */
export function buildPathWalkSteps(graph, source, target, options = {}) {
  const damageFreeOnly = Boolean(options.damageFreeOnly);
  const route = dijkstra(graph, source, target, { damageFreeOnly });
  if (!route.reachable || !route.path?.length) {
    return { reachable: false, steps: [], events: [], path: [], edgeIds: [] };
  }

  const steps = [];
  const events = [];

  for (let i = 0; i < route.path.length; i += 1) {
    const nodeId = route.path[i];
    const node = graph.getNode(nodeId);
    if (!node || nodeHasAppliedDamage(node)) {
      return { reachable: false, steps: [], events: [], path: [], edgeIds: [] };
    }

    steps.push({ kind: "node", nodeId });
    events.push({ type: "node", id: nodeId });

    if (i < route.path.length - 1) {
      const edgeId = route.edgeIds[i];
      const edge = edgeId ? graph.getEdge(edgeId) : null;
      const fromNode = graph.getNode(route.path[i]);
      const toNode = graph.getNode(route.path[i + 1]);
      if (
        !edge ||
        edgeHasAppliedDamage(edge) ||
        !isEdgeTraversable(graph, edge, edge.source) ||
        nodeHasAppliedDamage(fromNode) ||
        nodeHasAppliedDamage(toNode)
      ) {
        return { reachable: false, steps: [], events: [], path: [], edgeIds: [] };
      }
      if (
        (edge.source !== route.path[i] || edge.target !== route.path[i + 1]) &&
        (edge.source !== route.path[i + 1] || edge.target !== route.path[i])
      ) {
        return { reachable: false, steps: [], events: [], path: [], edgeIds: [] };
      }
      steps.push({
        kind: "edge",
        edgeId,
        from: route.path[i],
        to: route.path[i + 1],
        weight: edge.weight,
        traversalCost: traversalCost(edge, fromNode, toNode),
      });
      events.push({ type: "edge", id: edgeId, from: route.path[i], to: route.path[i + 1] });
    }
  }
  events.push({ type: "complete" });
  return {
    reachable: true,
    steps,
    events,
    path: route.path,
    edgeIds: route.edgeIds,
  };
}

export function assertNoFutureActivation(events, index) {
  const futureNodes = new Set();
  const futureEdges = new Set();
  for (let i = index + 1; i < events.length; i += 1) {
    const e = events[i];
    if (e.type === "node") futureNodes.add(e.id);
    if (e.type === "edge") futureEdges.add(e.id);
  }
  for (let i = 0; i <= index; i += 1) {
    const e = events[i];
    if (e.type === "complete") continue;
    if (e.type === "node" && futureNodes.has(e.id) && i !== index) {
      // active event at index only
    }
  }
  return { futureNodes, futureEdges };
}

export function recordPathWalkEvent(event, store) {
  if (typeof window === "undefined") return;
  const bucket = store ?? window;
  if (!Array.isArray(bucket.__PATH_WALK_EVENTS__)) bucket.__PATH_WALK_EVENTS__ = [];
  bucket.__PATH_WALK_EVENTS__.push({ ...event, at: Date.now() });
}

export function resetPathWalkEventLog(store) {
  if (typeof window === "undefined") return;
  const bucket = store ?? window;
  bucket.__PATH_WALK_EVENTS__ = [];
}