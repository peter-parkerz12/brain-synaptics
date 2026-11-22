import { edgeHasAppliedDamage, nodeHasAppliedDamage } from "@/simulation/graph.js";

/**
 * Legacy helper — prefer buildPathWalkSteps(graph, source, target).
 */
export function buildRoutePulseSteps(graph, path, edgeIds) {
  if (!path?.length) return [];
  const safeNodes = [];
  const safeEdges = [];

  for (let i = 0; i < path.length; i += 1) {
    const nodeId = path[i];
    const node = graph.getNode(nodeId);
    if (!node || nodeHasAppliedDamage(node)) break;

    if (i > 0) {
      const edgeId = edgeIds?.[i - 1];
      const edge = edgeId ? graph.getEdge(edgeId) : null;
      if (!edge || edgeHasAppliedDamage(edge)) break;
      const prev = safeNodes[i - 1];
      const connects =
        (edge.source === prev && edge.target === nodeId) ||
        (edge.source === nodeId && edge.target === prev);
      if (!connects) break;
      safeEdges.push(edgeId);
    }
    safeNodes.push(nodeId);
  }

  if (!safeNodes.length) return [];

  const steps = [];
  for (let i = 0; i < safeNodes.length; i += 1) {
    steps.push({ kind: "node", nodeId: safeNodes[i] });
    if (i < safeEdges.length) {
      steps.push({
        kind: "edge",
        edgeId: safeEdges[i],
        from: safeNodes[i],
        to: safeNodes[i + 1],
      });
    }
  }
  return steps;
}

export function routePulseFrameFromSteps(steps, stepIndex) {
  if (!steps?.length) return { kind: "none" };
  return steps[stepIndex % steps.length];
}

/** @deprecated use buildRoutePulseSteps + routePulseFrameFromSteps */
export function routePulseFrame(path, hop) {
  if (!path?.length) return { kind: "none" };
  const index = hop % path.length;
  return { kind: "node", nodeId: path[index] };
}