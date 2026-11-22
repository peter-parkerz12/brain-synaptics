import { useEffect, useMemo, useRef, useState } from "react";
import { isEdgeVisuallyTraversable } from "@/simulation/graph.js";
import { computeLayoutPositions } from "@/components/simulator/layout.js";
import { buildGraphVisualContext, recruitTierColor } from "@/components/simulator/graph-visual-state.js";
import {
  buildPathWalkSteps,
  recordPathWalkEvent,
  resetPathWalkEventLog,
} from "@/components/simulator/path-walk-sequencer.js";

const BASELINE_POSITIONS = {
  A: { x: 70, y: 215 },
  B: { x: 250, y: 115 },
  C: { x: 450, y: 115 },
  D: { x: 250, y: 320 },
  E: { x: 450, y: 320 },
  F: { x: 650, y: 215 },
  G: { x: 180, y: 42 },
  H: { x: 330, y: 42 },
  I: { x: 165, y: 393 },
  J: { x: 330, y: 393 },
  K: { x: 535, y: 48 },
  L: { x: 665, y: 100 },
  M: { x: 65, y: 95 },
  N: { x: 145, y: 165 },
  O: { x: 535, y: 390 },
  P: { x: 665, y: 340 },
  Q: { x: 360, y: 178 },
  R: { x: 360, y: 260 },
};

const ANIM_MS = 420;
const WALK_TRANSITION_MS = 400;

function weightToWidth(weight) {
  return 1.5 + Math.max(0, Math.min(1, weight)) * 5;
}

function applyWalkCompletionClasses(cy, pathWalkVisual) {
  if (!pathWalkVisual) return;
  for (const nodeId of pathWalkVisual.completedNodes ?? []) {
    const node = cy.getElementById(nodeId);
    if (!node.empty()) node.addClass("route-walk-done");
  }
  for (const edgeId of pathWalkVisual.completedEdges ?? []) {
    const edge = cy.getElementById(edgeId);
    if (!edge.empty()) edge.addClass("route-walk-done");
  }
}

function runWalkStep(cy, step, graph, durationMs) {
  if (cy.destroyed?.()) return Promise.resolve();

  return new Promise((resolve) => {
    const id = step.kind === "node" ? step.nodeId : step.edgeId;
    const el = cy.getElementById(id);
    if (el.empty()) {
      resolve();
      return;
    }

    cy.nodes(".route-walk-active").removeClass("route-walk-active");
    cy.edges(".route-walk-active").removeClass("route-walk-active");

    if (step.kind === "edge") {
      const edge = graph.getEdge(step.edgeId);
      if (edge) {
        const width = weightToWidth(edge.weight);
        el.data("label", edge.weight.toFixed(2));
        el.data("weight", edge.weight);
        el.data("vizWidth", width);
        el.data("vizColor", "#B7F7C5");
      }
    }

    el.addClass("route-walk-active");

    const finish = () => {
      el.removeClass("route-walk-active");
      el.addClass("route-walk-done");
      resolve();
    };

    if (durationMs <= 0 || typeof el.animation !== "function") {
      finish();
      return;
    }

    const pulseStyle =
      step.kind === "node"
        ? {
            "border-width": 5,
            "overlay-opacity": 0.42,
            "background-color": "#3A5540",
          }
        : {
            width: weightToWidth(graph.getEdge(step.edgeId)?.weight ?? 0.5),
            "line-color": "#B7F7C5",
            color: "#B7F7C5",
            "overlay-opacity": 0.28,
          };

    if (typeof el.stop === "function") el.stop(true, true);
    el.animation(
      { style: pulseStyle },
      { duration: durationMs, easing: "ease-out-cubic", complete: finish },
    ).play();
  });
}

export function GraphCanvas({
  graph,
  source,
  target,
  selected,
  onSelect,
  layoutKey,
  currentEdgeIds = [],
  presentationToken = "",
  onPathWalkComplete,
  visualOptions = {},
  nodePositions = {},
  onNodePositionChange,
  connectFromNodeId = null,
}) {
  const hostRef = useRef(null);
  const cyRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  const onNodePositionChangeRef = useRef(onNodePositionChange);
  const prevWeightsRef = useRef(new Map());
  const animatingRef = useRef(false);
  const knownNodeIdsRef = useRef(new Set());
  const knownEdgeIdsRef = useRef(new Set());
  const walkControllerRef = useRef({ generation: 0, resumeIndex: 0, steps: [] });
  const onPathWalkCompleteRef = useRef(onPathWalkComplete);
  const isPausedRef = useRef(visualOptions.isPaused);
  const [pathWalkVisual, setPathWalkVisual] = useState({
    inProgress: false,
    completedNodes: new Set(),
    completedEdges: new Set(),
  });
  onSelectRef.current = onSelect;
  onNodePositionChangeRef.current = onNodePositionChange;
  onPathWalkCompleteRef.current = onPathWalkComplete;
  isPausedRef.current = visualOptions.isPaused;

  const reducedMotion = useMemo(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const visualContext = useMemo(
    () =>
      buildGraphVisualContext({
        graph,
        activeRouteEdgeIds: currentEdgeIds,
        workflowStep: visualOptions.workflowStep,
        iteration: visualOptions.iteration ?? 0,
        maxIterations: visualOptions.maxIterations ?? 20,
        isRunning: Boolean(visualOptions.isRunning),
        animationEnabled:
          !reducedMotion && Boolean(visualOptions.isRunning) && !pathWalkVisual.inProgress,
        pathWalk: pathWalkVisual,
      }),
    [graph, currentEdgeIds, visualOptions, reducedMotion, pathWalkVisual],
  );

  const autoLayout = useMemo(
    () => computeLayoutPositions(graph, source, target),
    [graph, source, target, layoutKey],
  );

  const syncKey = [
    graph,
    source,
    target,
    layoutKey,
    currentEdgeIds.join("|"),
    presentationToken,
    pathWalkVisual.inProgress,
    [...pathWalkVisual.completedNodes].join(","),
    [...pathWalkVisual.completedEdges].join(","),
    selected?.type,
    selected?.id,
    visualOptions.iteration,
    visualOptions.workflowStep,
    visualOptions.isRunning,
    connectFromNodeId,
    JSON.stringify(nodePositions),
  ].join(";");

  useEffect(() => {
    let disposed = false;
    let cy;
    let fitting = false;
    let observer;
    let unbindGrid;
    import("cytoscape").then(({ default: cytoscape }) => {
      if (disposed || !hostRef.current) return;
      cy = cytoscape({
        container: hostRef.current,
        elements: [],
        layout: { name: "preset" },
        minZoom: 0.45,
        maxZoom: 2.2,
        wheelSensitivity: reducedMotion ? 0.2 : 0.18,
        boxSelectionEnabled: false,
        style: graphStyle(),
      });
      cy.on("tap", "node", (event) => onSelectRef.current({ type: "node", id: event.target.id() }));
      cy.on("tap", "edge", (event) => onSelectRef.current({ type: "edge", id: event.target.id() }));
      cy.on("zoom pan", () => {
        if (!fitting) cy.scratch("userAdjusted", true);
      });
      cy.on("dragfree", "node", (event) => {
        const id = event.target.id();
        const position = event.target.position();
        onNodePositionChangeRef.current?.(id, { x: position.x, y: position.y });
      });
      unbindGrid = bindGraphPaperBackground(cy, hostRef.current);
      cyRef.current = cy;
      fitting = true;
      syncGraph(cy, {
        graph,
        source,
        target,
        selected,
        autoLayout,
        nodePositions,
        connectFromNodeId,
        visualContext,
        prevWeightsRef,
        animatingRef,
        knownNodeIdsRef,
        knownEdgeIdsRef,
        reducedMotion,
        pathWalkVisual,
      });
      cy.nodes().grabify();
      cy.fit(undefined, 24);
      fitting = false;
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {
          if (!cyRef.current) return;
          cyRef.current.resize();
          if (!cyRef.current.scratch("userAdjusted")) {
            fitting = true;
            cyRef.current.fit(undefined, 24);
            fitting = false;
          }
        });
        observer.observe(hostRef.current);
      }
    });
    return () => {
      disposed = true;
      animatingRef.current = false;
      observer?.disconnect();
      unbindGrid?.();
      if (typeof cy?.elements === "function") cy.elements().stop(true, true);
      cy?.destroy?.();
      cyRef.current = null;
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (!cyRef.current) return;
    syncGraph(cyRef.current, {
      graph,
      source,
      target,
      selected,
      autoLayout,
      nodePositions,
      connectFromNodeId,
      visualContext,
      prevWeightsRef,
      animatingRef,
      knownNodeIdsRef,
      knownEdgeIdsRef,
      reducedMotion,
      pathWalkVisual,
    });
    cyRef.current.nodes().grabify();
  }, [syncKey, autoLayout, visualContext, graph, selected, source, target, reducedMotion, nodePositions, connectFromNodeId, pathWalkVisual]);

  useEffect(() => {
    const headlessTests = import.meta.env.MODE === "test";

    const presentPathWalkHeadless = (damageFreeOnly) => {
      const plan = buildPathWalkSteps(graph, source, target, { damageFreeOnly });
      resetPathWalkEventLog();
      if (!plan.reachable || !plan.steps.length) {
        setPathWalkVisual({ inProgress: false, completedNodes: new Set(), completedEdges: new Set() });
        onPathWalkCompleteRef.current?.({ reachable: false });
        return;
      }
      plan.steps.forEach((step, index) => {
        recordPathWalkEvent({
          type: step.kind,
          id: step.kind === "node" ? step.nodeId : step.edgeId,
          index,
        });
      });
      recordPathWalkEvent({ type: "complete" });
      const completedNodes = new Set(plan.steps.filter((s) => s.kind === "node").map((s) => s.nodeId));
      const completedEdges = new Set(plan.steps.filter((s) => s.kind === "edge").map((s) => s.edgeId));
      setPathWalkVisual({ inProgress: false, completedNodes, completedEdges });
      onPathWalkCompleteRef.current?.({ reachable: true });
    };

    const clearWalk = () => {
      const cy = cyRef.current;
      if (!cy) return;
      if (typeof cy.nodes !== "function" || typeof cy.edges !== "function") return;
      cy.nodes().removeClass("route-walk-active route-walk-done");
      cy.edges().removeClass("route-walk-active route-walk-done");
    };

    if (!visualOptions.isRunning || !presentationToken) {
      clearWalk();
      setPathWalkVisual({ inProgress: false, completedNodes: new Set(), completedEdges: new Set() });
      return clearWalk;
    }

    const damageFreeOnly = Boolean(visualOptions.damageFreeRouting);
    if (headlessTests) {
      presentPathWalkHeadless(damageFreeOnly);
      return undefined;
    }

    const cy = cyRef.current;
    if (!cy) return undefined;

    const generation = (walkControllerRef.current.generation += 1);
    walkControllerRef.current.resumeIndex = 0;
    const plan = buildPathWalkSteps(graph, source, target, { damageFreeOnly });
    resetPathWalkEventLog();

    if (!plan.reachable || !plan.steps.length) {
      clearWalk();
      setPathWalkVisual({ inProgress: false, completedNodes: new Set(), completedEdges: new Set() });
      onPathWalkCompleteRef.current?.({ reachable: false });
      return clearWalk;
    }

    let cancelled = false;
    let stepIndex = 0;
    const completedNodes = new Set();
    const completedEdges = new Set();

    walkControllerRef.current.steps = plan.steps;
    setPathWalkVisual({ inProgress: true, completedNodes: new Set(), completedEdges: new Set() });
    clearWalk();

    const waitWhilePaused = () =>
      new Promise((resolve) => {
        const check = () => {
          if (cancelled || walkControllerRef.current.generation !== generation) {
            resolve();
            return;
          }
          if (!isPausedRef.current) {
            resolve();
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      });

    const run = async () => {
      for (; stepIndex < plan.steps.length; stepIndex += 1) {
        if (cancelled || walkControllerRef.current.generation !== generation) break;
        await waitWhilePaused();
        if (cancelled || walkControllerRef.current.generation !== generation) break;

        const step = plan.steps[stepIndex];
        await runWalkStep(
          cy,
          step,
          graph,
          reducedMotion || import.meta.env.MODE === "test" ? 0 : WALK_TRANSITION_MS,
        );

        if (step.kind === "node") completedNodes.add(step.nodeId);
        if (step.kind === "edge") completedEdges.add(step.edgeId);

        recordPathWalkEvent({
          type: step.kind,
          id: step.kind === "node" ? step.nodeId : step.edgeId,
          index: stepIndex,
        });

        setPathWalkVisual({
          inProgress: true,
          completedNodes: new Set(completedNodes),
          completedEdges: new Set(completedEdges),
        });
      }

      if (!cancelled && walkControllerRef.current.generation === generation) {
        walkControllerRef.current.resumeIndex = 0;
        setPathWalkVisual({
          inProgress: false,
          completedNodes: new Set(completedNodes),
          completedEdges: new Set(completedEdges),
        });
        recordPathWalkEvent({ type: "complete" });
        onPathWalkCompleteRef.current?.({ reachable: true });
      } else {
        walkControllerRef.current.resumeIndex = stepIndex;
      }
    };

    run();

    return () => {
      cancelled = true;
      if (walkControllerRef.current.generation === generation) walkControllerRef.current.resumeIndex = stepIndex;
    };
  }, [
    presentationToken,
    graph,
    source,
    target,
    reducedMotion,
    visualOptions.isRunning,
    visualOptions.damageFreeRouting,
  ]);

  const onKeyDown = (event) => {
    const items = [
      ...[...graph.nodes.keys()].map((id) => ({ type: "node", id })),
      ...[...graph.edges.keys()].map((id) => ({ type: "edge", id })),
    ];
    if (!items.length) return;
    const index = items.findIndex(
      (item) => item.type === selected?.type && item.id === selected?.id,
    );
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      onSelect(items[(index + 1 + items.length) % items.length]);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      onSelect(items[(index - 1 + items.length) % items.length]);
    } else if (event.key === "Home") {
      event.preventDefault();
      onSelect(items[0]);
    } else if (event.key === "End") {
      event.preventDefault();
      onSelect(items[items.length - 1]);
    }
  };

  const selectionLabel = selected ? ` Selected ${selected.type} ${selected.id}.` : "";
  return (
    <div className="graph-scroll">
      <div
        className="graph-canvas"
        ref={hostRef}
        tabIndex={0}
        role="application"
        aria-roledescription="network graph"
        aria-label={`Weighted network with ${graph.nodes.size} nodes and ${graph.edges.size} connections.${selectionLabel} Click or use arrow keys to select.`}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

function findEdgeBetween(cy, sourceId, targetId) {
  return cy.edges(
    `[source = "${sourceId}"][target = "${targetId}"], [source = "${targetId}"][target = "${sourceId}"]`,
  );
}

function nodePosition(graph, nodeId, autoLayout, nodePositions) {
  if (nodePositions?.[nodeId]) return nodePositions[nodeId];
  if (graph.nodes.size === 18 && BASELINE_POSITIONS[nodeId]) return BASELINE_POSITIONS[nodeId];
  return autoLayout[nodeId] ?? { x: 100, y: 100 };
}

function bindGraphPaperBackground(cy, host) {
  const paint = () => {
    if (cy.destroyed?.() || !host?.isConnected) return;
    if (typeof cy.zoom !== "function" || typeof cy.pan !== "function") return;
    const zoom = cy.zoom();
    const pan = cy.pan();
    const minor = 24 * zoom;
    const major = 120 * zoom;
    host.style.backgroundColor = "#0B1010";
    host.style.backgroundImage = [
      "linear-gradient(to right, rgba(101, 233, 138, 0.05) 1px, transparent 1px)",
      "linear-gradient(to bottom, rgba(101, 233, 138, 0.05) 1px, transparent 1px)",
      "linear-gradient(to right, rgba(101, 233, 138, 0.1) 1px, transparent 1px)",
      "linear-gradient(to bottom, rgba(101, 233, 138, 0.1) 1px, transparent 1px)",
    ].join(", ");
    host.style.backgroundSize = `${minor}px ${minor}px, ${minor}px ${minor}px, ${major}px ${major}px, ${major}px ${major}px`;
    host.style.backgroundPosition = `${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px`;
  };
  cy.on("pan zoom resize", paint);
  paint();
  return () => {
    cy.off("pan zoom resize", paint);
  };
}

function syncGraph(
  cy,
  {
    graph,
    source,
    target,
    selected,
    autoLayout,
    nodePositions,
    connectFromNodeId,
    visualContext,
    prevWeightsRef,
    animatingRef,
    knownNodeIdsRef,
    knownEdgeIdsRef,
    reducedMotion,
    pathWalkVisual,
  },
) {
  const nodeIds = new Set(graph.nodes.keys());
  const edgeIds = new Set(graph.edges.keys());
  cy.batch(() => {
    cy.nodes().forEach((node) => {
      if (!nodeIds.has(node.id())) node.remove();
    });
    cy.edges().forEach((edge) => {
      if (!edgeIds.has(edge.id())) edge.remove();
    });
    for (const node of graph.nodes.values()) {
      const viz = visualContext.nodes[node.id] ?? { role: "neutral" };
      const classes = nodeClassNames(node, source, target, selected, viz, connectFromNodeId);
      const position = nodePosition(graph, node.id, autoLayout, nodePositions);
      const existing = cy.getElementById(node.id);
      const isNew = !knownNodeIdsRef.current.has(node.id);
      if (existing.empty()) {
        cy.add({ data: { id: node.id, label: node.id, name: node.name }, position, classes });
        knownNodeIdsRef.current.add(node.id);
        if (!reducedMotion && isNew) {
          const element = cy.getElementById(node.id);
          element.style({ opacity: 0 });
          element
            .animation({ style: { opacity: 1 } }, { duration: ANIM_MS, easing: "ease-out-cubic" })
            .play();
        }
      } else {
        if (!existing.grabbed()) existing.position(position);
        existing.classes(classes);
        knownNodeIdsRef.current.add(node.id);
      }
    }
    for (const edge of graph.edges.values()) {
      const traversable = isEdgeVisuallyTraversable(graph, edge);
      const label = traversable ? edge.weight.toFixed(2) : "×";
      const viz = visualContext.edges[edge.id] ?? { role: "neutral", recruitTier: -1 };
      const classes = edgeClassNames(selected, viz, edge);
      const width = edgeVisualWidth(edge, viz);
      const color = edgeVisualColor(viz);
      const existing = cy.getElementById(edge.id);
      const edgeIsNew = !knownEdgeIdsRef.current.has(edge.id);
      if (existing.empty()) {
        cy.add({
          data: {
            id: edge.id,
            source: edge.source,
            target: edge.target,
            label,
            weight: edge.weight,
            vizWidth: width,
            vizColor: color,
          },
          classes,
        });
        knownEdgeIdsRef.current.add(edge.id);
        if (!reducedMotion && edgeIsNew) {
          const element = cy.getElementById(edge.id);
          element.style({ opacity: 0, width: 0.5 });
          element
            .animation(
              { style: { opacity: 0.88, width } },
              { duration: ANIM_MS, easing: "ease-out-cubic" },
            )
            .play();
        }
        prevWeightsRef.current.set(edge.id, edge.weight);
      } else {
        existing.data("label", label);
        existing.data("weight", edge.weight);
        existing.classes(classes);
        const prev = prevWeightsRef.current.get(edge.id);
        const shouldAnimate =
          !reducedMotion &&
          viz.animate &&
          prev !== undefined &&
          Math.abs(prev - edge.weight) > 1e-9 &&
          !animatingRef.current;
        if (shouldAnimate && typeof existing.animation === "function") {
          animatingRef.current = true;
          if (typeof existing.stop === "function") existing.stop(true, true);
          existing
            .animation(
              {
                style: {
                  width,
                  "line-color": color,
                  color,
                },
              },
              { duration: ANIM_MS, easing: "ease-out-cubic" },
            )
            .play();
          window.setTimeout(() => {
            animatingRef.current = false;
          }, ANIM_MS + 30);
        } else {
          existing.data({ vizWidth: width, vizColor: color });
          existing.style({
            width,
            "line-color": color,
            color,
          });
        }
        prevWeightsRef.current.set(edge.id, edge.weight);
        knownEdgeIdsRef.current.add(edge.id);
      }
    }
    applyWalkCompletionClasses(cy, pathWalkVisual);
  });
  for (const id of [...knownNodeIdsRef.current]) {
    if (!nodeIds.has(id)) knownNodeIdsRef.current.delete(id);
  }
  for (const id of [...knownEdgeIdsRef.current]) {
    if (!edgeIds.has(id)) knownEdgeIdsRef.current.delete(id);
  }
}

function nodeClassNames(node, source, target, selected, viz, connectFromNodeId) {
  return [
    viz.role === "damaged" ? "damaged" : "neutral",
    node.id === source ? "source" : "",
    node.id === target ? "target" : "",
    node.id === connectFromNodeId ? "connect-pending" : "",
    selected?.type === "node" && selected.id === node.id ? "selected" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function edgeClassNames(selected, viz, edge) {
  const tierClass = viz.recruitTier >= 0 ? `recruit-${viz.recruitTier}` : "";
  return [
    viz.role === "damaged" ? "damaged" : "",
    viz.role === "neutral" ? "neutral" : "",
    viz.role === "recruited" ? "recruited" : "",
    tierClass,
    !edge.active || edge.weight <= 0 ? "disrupted" : "",
    selected?.type === "edge" && selected.id === edge.id ? "selected" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function edgeVisualWidth(edge, viz) {
  const base = weightToWidth(edge.weight);
  if (viz.role === "recruited" && viz.recruitTier >= 0) {
    return base + 0.35 * (viz.recruitTier + 1);
  }
  return base;
}

function edgeVisualColor(viz) {
  if (viz.role === "damaged") return "#FF4545";
  if (viz.role === "recruited" && viz.recruitTier >= 0) return recruitTierColor(viz.recruitTier);
  return "#41494D";
}

function graphStyle() {
  return [
    {
      selector: "node",
      style: {
        "background-color": "#626B70",
        "border-color": "#51585C",
        "border-width": 2,
        label: "data(label)",
        color: "#8A9399",
        "font-family": "JetBrains Mono, monospace",
        "font-size": 14,
        "font-weight": 700,
        width: 46,
        height: 46,
        "text-valign": "center",
        "text-halign": "center",
        "overlay-opacity": 0,
      },
    },
    {
      selector: "node.damaged",
      style: {
        "background-color": "#5A2E2E",
        "border-color": "#FF4545",
        "border-width": 3,
        color: "#FFB4B4",
        "overlay-color": "#FF4545",
        "overlay-opacity": 0.22,
      },
    },
    {
      selector: "node.source",
      style: {
        "border-color": "#65E98A",
        "border-width": 3,
        color: "#D8FFE3",
      },
    },
    {
      selector: "node.target",
      style: {
        "border-color": "#65E98A",
        "border-width": 3,
        "background-color": "#4A565C",
        color: "#D8FFE3",
      },
    },
    {
      selector: "node.selected",
      style: {
        "border-color": "#E8F4EA",
        "border-width": 4,
        "overlay-color": "#E8F4EA",
        "overlay-opacity": 0.12,
      },
    },
    {
      selector: "node.connect-pending",
      style: {
        "border-color": "#E8B84A",
        "border-width": 4,
        "overlay-color": "#E8B84A",
        "overlay-opacity": 0.16,
      },
    },
    {
      selector: "node.route-walk-active",
      style: {
        "border-color": "#D8FFE3",
        "border-width": 5,
        "background-color": "#3A5540",
        color: "#E8F4EA",
        "overlay-color": "#65E98A",
        "overlay-opacity": 0.42,
        "transition-property": "border-width, overlay-opacity, background-color",
        "transition-duration": `${WALK_TRANSITION_MS}ms`,
      },
    },
    {
      selector: "node.route-walk-done",
      style: {
        "border-color": "#65E98A",
        "border-width": 4,
        "background-color": "#35463C",
        color: "#D8FFE3",
        "overlay-color": "#65E98A",
        "overlay-opacity": 0.22,
      },
    },
    {
      selector: "edge",
      style: {
        width: "data(vizWidth)",
        "line-color": "data(vizColor)",
        "curve-style": "straight",
        label: "data(label)",
        color: "data(vizColor)",
        "font-family": "JetBrains Mono, monospace",
        "font-size": 10,
        "text-background-color": "#0B1010",
        "text-background-opacity": 0.92,
        "text-background-padding": 2,
        "overlay-opacity": 0,
      },
    },
    {
      selector: "edge.neutral",
      style: {
        label: "",
        opacity: 0.88,
      },
    },
    {
      selector: "edge.damaged",
      style: {
        "line-color": "#FF4545",
        color: "#FF4545",
        "overlay-color": "#FF4545",
        "overlay-opacity": 0.28,
      },
    },
    {
      selector: "edge.disrupted",
      style: {
        "line-style": "dashed",
        opacity: 0.75,
      },
    },
    {
      selector: "edge.recruited",
      style: {
        label: "data(label)",
        opacity: 1,
        "overlay-opacity": 0.18,
        "overlay-color": "#65E98A",
      },
    },
    {
      selector: "edge.selected",
      style: {
        width: 7,
        "overlay-opacity": 0.2,
        "overlay-color": "#E8F4EA",
      },
    },
    {
      selector: "edge.route-walk-active",
      style: {
        "line-color": "#B7F7C5",
        color: "#B7F7C5",
        opacity: 1,
        "overlay-color": "#65E98A",
        "overlay-opacity": 0.32,
        "transition-property": "width, line-color, overlay-opacity",
        "transition-duration": `${WALK_TRANSITION_MS}ms`,
      },
    },
    {
      selector: "edge.route-walk-done",
      style: {
        "line-color": "#65E98A",
        color: "#65E98A",
        opacity: 1,
        "overlay-opacity": 0.18,
        "overlay-color": "#65E98A",
      },
    },
  ];
}