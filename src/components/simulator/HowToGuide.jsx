import { useState } from "react";
import { ArrowLeft, CircleHelp, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import "./HowToGuide.css";

const GUIDE_SECTIONS = [
  ["introduction", "Introduction"],
  ["interface", "Understanding the Interface"],
  ["graph", "Understanding the Graph"],
  ["walkthrough", "First-Time Walkthrough"],
  ["routes", "Route Calculation"],
  ["damage-restoration", "Damage and Restoration"],
  ["plasticity", "Neuroplasticity and Adaptation"],
  ["metrics", "Metrics, Charts, and Analysis"],
  ["animation", "Animation and Visual Feedback"],
  ["experiments", "Experiments"],
  ["troubleshooting", "Troubleshooting and Edge Cases"],
  ["reset", "Resetting and Best Practices"],
  ["limitations", "Model Limitations"],
];

export function HowToGuideTrigger() {
  const [open, setOpen] = useState(false);

  const openFullGuide = () => {
    setOpen(false);
    window.requestAnimationFrame(() => {
      const section = document.getElementById("full-guide");
      if (typeof section?.scrollIntoView === "function") {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      const heading = document.getElementById("full-guide-heading");
      window.setTimeout(() => heading?.focus({ preventScroll: true }), 350);
    });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="how-to-trigger"
          aria-label="How to Use? Open the simulator guide"
        >
          <CircleHelp size={14} /> How to Use?
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="how-to-popover">
        <button
          type="button"
          className="how-to-close"
          onClick={() => setOpen(false)}
          aria-label="Close How to Use guide"
        >
          <X size={16} />
        </button>
        <p className="how-to-kicker">QUICK GUIDE</p>
        <h2>How to Use the Simulator</h2>
        <p>
          Explore damage and rerouting in a weighted network, then compare its minimum-cost route and
          simplified adaptation over time.
        </p>
        <Button className="how-to-open-button" onClick={openFullGuide}>
          Open Full Guide <ExternalLink size={14} />
        </Button>
      </PopoverContent>
    </Popover>
  );
}

export function HowToGuideSection() {
  const returnToSimulator = () => {
    const topbar = document.querySelector(".topbar");
    if (typeof topbar?.scrollIntoView === "function") {
      topbar.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section id="full-guide" className="how-to-guide" aria-labelledby="full-guide-heading">
      <div className="how-to-guide-heading">
        <div>
          <p className="how-to-kicker">SIMULATOR MANUAL</p>
          <h2 id="full-guide-heading" tabIndex={-1}>How to Use the Simulator</h2>
        </div>
        <Button variant="outline" size="sm" onClick={returnToSimulator}>
          <ArrowLeft size={14} /> Return to Simulator
        </Button>
      </div>

      <nav className="how-to-toc" aria-label="Guide section navigation">
        {GUIDE_SECTIONS.map(([id, label], index) => (
          <a href={`#guide-${id}`} key={id}>
            <span>{String(index + 1).padStart(2, "0")}</span> {label}
          </a>
        ))}
      </nav>

      <div className="how-to-content">
        <GuideSection id="introduction" number="01" title="Introduction">
          <p>The Neuroplasticity Simulator is a synthetic weighted-graph model. Nodes represent regions, connections represent links, and edge weights represent relative connection strength in this model. It is not a biological or medical simulation.</p>
          <p>You can damage regions or connections, calculate routes, run activity-dependent adaptation, and compare path costs and performance snapshots.</p>
          <Warning title="What this model is not">It does not diagnose illness, predict recovery, or reproduce every biological mechanism of neuroplasticity.</Warning>
        </GuideSection>

        <GuideSection id="interface" number="02" title="Understanding the Interface">
          <dl className="how-to-definitions">
            <div><dt>Top bar</dt><dd>Shows run status, the experience stage, the technical workflow stage, and RESET SIMULATION.</dd></div>
            <div><dt>Mission control</dt><dd>Summarises damage and the active route, and provides the main stage action.</dd></div>
            <div><dt>Left rail</dt><dd>Contains network settings, damage/restoration controls, advanced graph editing, and plasticity controls.</dd></div>
            <div><dt>Graph workspace</dt><dd>Displays nodes and connections and the live selection inspector.</dd></div>
            <div><dt>Right rail</dt><dd>Displays reachability, path analysis, simulated performance, and state comparison.</dd></div>
            <div><dt>Simulation record</dt><dd>Shows chart history, a chart-values table, recent events, and Undo.</dd></div>
          </dl>
          <Tip>Grey connections are original/active connections, red indicates disruption, and green indicates the recruited or strengthened current route.</Tip>
        </GuideSection>

        <GuideSection id="graph" number="03" title="Understanding the Graph">
          <p>Nodes have an ID and name. Source is the route start and Target is the route end. Intermediate nodes are relay regions. An edge is a connection between two nodes.</p>
          <p><strong>Edge weight</strong> is a number from 0 to 1. <strong>Traversal cost</strong> is $1 / (weight × source capacity × target capacity)$. A lower total cost is preferred. Higher weight usually means lower cost.</p>
          <Example label="Simple example">On A → B → C → E → F, every connection contributes a traversal cost. The baseline route is chosen from the lowest total of these costs, not simply the fewest nodes.</Example>
        </GuideSection>

        <GuideSection id="walkthrough" number="04" title="First-Time Walkthrough">
          <ol className="how-to-steps">
            <li>Inspect the Graph workspace and confirm the default source A and target F.</li>
            <li>Read the baseline path and baseline cost in PATH ANALYSIS.</li>
            <li>Use <strong>SIMULATE TRAUMA: B-C</strong> or choose an element in DAMAGE / RESTORE and click DAMAGE SELECTED.</li>
            <li>Open <strong>ANALYSE NETWORK</strong> or use <strong>ANALYSE &amp; SIMULATE</strong> to survey the result.</li>
            <li>If a qualifying alternative exists, start <strong>SIMULATE NEUROPLASTICITY</strong>. Pause or resume to control playback.</li>
            <li>Compare the baseline and current costs in STATE COMPARISON and the bottom charts.</li>
            <li>Use RESTORE SELECTED or RESET SIMULATION to return to a clean state.</li>
          </ol>
        </GuideSection>

        <GuideSection id="routes" number="05" title="Route Calculation">
          <p>The app uses <strong>Dijkstra's algorithm</strong>: it repeatedly chooses the lowest-cost currently known route between regions and keeps the cheapest total for each node. It therefore selects the minimum-cost route, which may have more connections than a different route.</p>
          <p>If an edge or endpoint is unavailable, Dijkstra excludes it. If no route remains, NETWORK STATUS says TARGET UNREACHABLE and the current cost is shown as infinity (∞).</p>
          <Example label="Reroute example">Damaging B–C can remove the main A–B–C–E–F route. Dijkstra then surveys remaining connections and may select A–D–E–F or another lower-cost route.</Example>
        </GuideSection>

        <GuideSection id="damage-restoration" number="06" title="Damage and Restoration">
          <ol className="how-to-steps">
            <li>Choose <strong>CONNECTION / EDGE</strong> or <strong>NODE / REGION</strong>.</li>
            <li>Select the element in the dropdown or by clicking the graph.</li>
            <li>Set severity from 1–100% and click DAMAGE SELECTED.</li>
          </ol>
          <p>Edge damage reduces current weight from its initial weight. A 100% edge is inactive and weight 0. Node damage reduces capacity; 100% makes the node unavailable. Damaged elements cannot be traversed.</p>
          <p>RESTORE SELECTED restores the selected node or edge toward the active baseline for that element. If other damage remains, run analysis again. Removing the source or target node is not allowed.</p>
          <Warning title="Unreachable network">If the source or target is unavailable, or all paths are cut, adaptation is not valid. Restore capacity or reset the network.</Warning>
        </GuideSection>

        <GuideSection id="plasticity" number="07" title="Neuroplasticity and Adaptation">
          <p><strong>Activity-dependent adaptation</strong> updates weights on the currently selected minimum-cost route. The app first requires a qualifying alternative after disruption; damage that merely raises cost on the same route may not qualify.</p>
          <p>The learning and decay controls set toy model parameters. Learning rate (0–0.50) controls route strengthening. Decay rate (0–0.20) can reduce weights. Edges off the selected route receive decay but no learning activity.</p>
          <p>The run advances in at most 20 iterations. Pause preserves the graph; Resume continues; RESET ADAPTATION restores the saved pre-adaptation checkpoint when paused or stopped. RUN ANYWAY is an explicit bypass that uses a damage-free minimum-cost route and is not the normal eligibility path.</p>
        </GuideSection>

        <GuideSection id="metrics" number="08" title="Metrics, Charts, and Analysis">
          <dl className="how-to-definitions">
            <div><dt>Baseline/current cost</dt><dd>Lower is cheaper. “∞” means unreachable.</dd></div>
            <div><dt>Simulated performance</dt><dd>100 × baseline cost ÷ current cost. It is a model ratio, not percent recovery. A value of 100% means equal cost.</dd></div>
            <div><dt>Active nodes/edges</dt><dd>Counts elements that remain traversable.</dd></div>
            <div><dt>Simple paths</dt><dd>Counts bounded simple source-to-target paths. Analysis surveys up to 200.</dd></div>
            <div><dt>Bridges and articulation points</dt><dd>Connections or nodes whose removal would disconnect the network.</dd></div>
            <div><dt>Active route strengths chart</dt><dd>Tracks weight values for route connections across recorded snapshots.</dd></div>
            <div><dt>Path cost / performance chart</dt><dd>Tracks cost and model performance over history snapshots.</dd></div>
          </dl>
        </GuideSection>

        <GuideSection id="animation" number="09" title="Animation and Visual Feedback">
          <p>During plasticity, the graph can walk through the selected route. A pulsing node is active. A highlighted connection is the active link. Completed route elements remain marked, and future elements are not highlighted.</p>
          <p>Pause stops progression while keeping state; Resume continues. RESET SIMULATION discards the run. Live graph edits also pause active adaptation, and layout changes do not change route mathematics.</p>
        </GuideSection>

        <GuideSection id="experiments" number="10" title="Experiments">
          <Experiment title="Observe rerouting" objective="See how a cut route changes the minimum cost." steps="Start with A → F baseline. Use SIMULATE TRAUMA: B-C. Analyse network." expected="B–C turns red; current route changes to an available alternative. Current cost may rise." proves="A baseline graph can reroute around a damaged connection." notProves="The result does not represent human neurological recovery." />
          <Experiment title="Compare a partial damage" objective="See damage that changes cost without qualifying adaptation." steps="At baseline, damage C by 40%, then Analyse Network." expected="C capacity falls and the route or traversal cost may change. The app may report no qualifying alternative." proves="Partial capacity loss can affect cost." notProves="No result from this toy model proves biological adaptation." />
          <Experiment title="Run controlled adaptation" objective="Observe weights changing by iteration." steps="Cut B–C, analyse, then SIMULATE NEUROPLASTICITY. Use Pause and Resume." expected="The route may reselect while edge weights update each tick. Charts add snapshots until a stop condition or 20 iterations." proves="How a fixed computational rule changes relative weights." notProves="It is not evidence of synaptic learning or clinical improvement." />
        </GuideSection>

        <GuideSection id="troubleshooting" number="11" title="Troubleshooting and Edge Cases">
          <dl className="how-to-troubleshooting">
            <div><dt>No valid route</dt><dd>NETWORK STATUS shows TARGET UNREACHABLE. Restore a damaged node/edge or reset. This is a valid disconnected state, not a crash.</dd></div>
            <div><dt>Source or target unavailable</dt><dd>Dijkstra reports that endpoint unavailable. Restore it; cannot remove source/target structurally.</dd></div>
            <div><dt>No qualifying alternative</dt><dd>The app blocks normal plasticity and may offer RUN ANYWAY after preparation. RUN ANYWAY bypasses the normal gate using a damage-free route.</dd></div>
            <div><dt>Adaptation paused</dt><dd>Use RESUME or RESET ADAPTATION when the checkpoint exists. RESET ADAPTATION is blocked while an unpaused run is active.</dd></div>
            <div><dt>Graph changes during a run</dt><dd>Live editing or damage pauses adaptation and recalculates or halts the run if the graph becomes invalid or disconnected.</dd></div>
            <div><dt>Invalid inputs</dt><dd>Severity must be greater than 0 and at most 100%. Edge weight must be 0–1. The alert explains the rejection.</dd></div>
            <div><dt>Rapid repeated actions</dt><dd>Running controls are disabled or ignore duplicate starts. Wait for the pause state or reset where appropriate.</dd></div>
            <div><dt>Structural edits</dt><dd>Adding/removing nodes or edges is available after baseline. Source and target cannot be removed. Structural edits clear the analysis/checkpoint state and are reversible through Undo.</dd></div>
            <div><dt>Browser refresh</dt><dd>There is no persisted graph state described in this app. Refreshing reloads the baseline network.</dd></div>
          </dl>
        </GuideSection>

        <GuideSection id="reset" number="12" title="Resetting and Best Practices">
          <p><strong>RESET SIMULATION</strong> regenerates a clean network for the current network size, restores source A and target F, clears history to one baseline snapshot, and resets workflow and adaptation state.</p>
          <p><strong>RESET ADAPTATION</strong> only restores the saved pre-adaptation damaged state. It does not recreate an unrelated baseline if the graph had already been damaged or edited.</p>
          <ol className="how-to-steps">
            <li>Start with the default 18-node baseline.</li>
            <li>Change one variable, such as B–C damage or learning rate.</li>
            <li>Record baseline cost before the experiment.</li>
            <li>Analyse before adaptation.</li>
            <li>Use Pause if you need to inspect or edit safely.</li>
            <li>Reset and repeat to keep experiments comparable.</li>
          </ol>
        </GuideSection>

        <GuideSection id="limitations" number="13" title="Model Limitations">
          <p>The graph is a simplified representation; nodes and edges are abstractions. Edge weights are relative computational values, not direct biological synaptic-strength measurements.</p>
          <p>The adaptation equation strengthens route edges and applies decay; it does not reproduce neuronal activity, receptor chemistry, neurogenesis, timing, learning, or full brain dynamics.</p>
          <p>Route cost and performance are computational proxies. Their results cannot establish clinical outcomes, diagnose injury, or predict patient recovery.</p>
        </GuideSection>
      </div>
    </section>
  );
}

function GuideSection({ id, number, title, children }) {
  return (
    <section id={`guide-${id}`} className="how-to-section">
      <div className="how-to-section-title"><span>{number}</span><h3>{title}</h3></div>
      {children}
    </section>
  );
}

function Tip({ children }) {
  return <aside className="how-to-note how-to-tip"><strong>TIP</strong><p>{children}</p></aside>;
}

function Warning({ title, children }) {
  return <aside className="how-to-note how-to-warning"><strong>WARNING · {title}</strong><p>{children}</p></aside>;
}

function Example({ label, children }) {
  return <aside className="how-to-note how-to-example"><strong>{label}</strong><p>{children}</p></aside>;
}

function Experiment({ title, objective, steps, expected, proves, notProves }) {
  return (
    <article className="how-to-experiment">
      <h4>{title}</h4>
      <p><strong>Objective:</strong> {objective}</p>
      <p><strong>Actions:</strong> {steps}</p>
      <p><strong>Expected:</strong> {expected}</p>
      <p><strong>It demonstrates:</strong> {proves}</p>
      <p><strong>It does not prove:</strong> {notProves}</p>
    </article>
  );
}
