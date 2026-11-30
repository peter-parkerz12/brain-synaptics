import { WeightedGraph, dijkstra, validateGraphIntegrity } from "./graph.js";
import { MAX_NETWORK_NODES, nodeIdForIndex } from "./network-generator.js";

export function suggestNodeId(graph) {
  for (let index = 0; index < MAX_NETWORK_NODES + 5; index += 1) {
    const id = nodeIdForIndex(index);
    if (!graph.nodes.has(id)) return id;
  }
  throw new Error("No available node IDs in the supported range.");
}

export function suggestEdgeId(graph, source, target) {
  if (!graph.nodes.has(source) || !graph.nodes.has(target))
    throw new Error("Both endpoint nodes must exist.");
  if (source === target) throw new Error("Self-connections are not supported.");
  const canonical = source < target ? `${source}-${target}` : `${target}-${source}`;
  if (!graph.edges.has(canonical)) return canonical;
  let index = 2;
  while (graph.edges.has(`${canonical}#${index}`)) index += 1;
  return `${canonical}#${index}`;
}

export function defaultNodeRecord(id, sourceId, targetId) {
  let role = "Intermediate";
  if (id === sourceId) role = "Source";
  else if (id === targetId) role = "Target";
  return {
    id,
    name: role === "Intermediate" ? `Region ${id}` : role === "Source" ? "Sensory Input" : "Target Function",
    role,
    activation: 0.35,
    capacity: 1,
    status: "active",
  };
}

const NODE_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,7}$/;

export function addStructuralNode(graph, options = {}) {
  if (graph.nodes.size >= MAX_NETWORK_NODES)
    throw new Error(`Network cannot exceed ${MAX_NETWORK_NODES} nodes.`);
  const id = options.id?.trim() ? options.id.trim() : suggestNodeId(graph);
  if (!NODE_ID_PATTERN.test(id))
    throw new Error("Node ID must start with a letter and use up to 8 alphanumeric characters.");
  if (graph.nodes.has(id)) throw new Error(`Node ${id} already exists.`);
  const sourceId = options.sourceId ?? "A";
  const targetId = options.targetId ?? "F";
  graph.addNode({ ...defaultNodeRecord(id, sourceId, targetId), ...options.node, id });
  return id;
}

export function addStructuralEdge(graph, source, target, options = {}) {
  const id = options.id ?? suggestEdgeId(graph, source, target);
  const weight = options.weight ?? 0.3;
  graph.addEdge({
    id,
    source,
    target,
    initialWeight: options.initialWeight ?? weight,
    weight,
    active: true,
    damageSeverity: 0,
    usageCount: 0,
  });
  return id;
}

/**
 * After a live topology or attribute edit during adaptation, decide whether the run can continue.
 */
export function reconcileLiveGraphEdit(graph, source, target, { damageFreeRouting = false } = {}) {
  const integrity = validateGraphIntegrity(graph);
  if (!integrity.valid) {
    return {
      ok: false,
      reachable: false,
      notice: integrity.errors[0] ?? "Graph integrity check failed.",
      haltAdaptation: true,
    };
  }
  const route = dijkstra(graph, source, target, { damageFreeOnly: damageFreeRouting });
  if (!route.reachable) {
    return {
      ok: false,
      reachable: false,
      notice: route.error ?? "Target is unreachable under the updated graph.",
      haltAdaptation: true,
    };
  }
  return { ok: true, reachable: true, notice: "", haltAdaptation: false, route };
}

export function cloneGraphJson(graph) {
  return graph instanceof WeightedGraph ? graph.toJSON() : graph;
}