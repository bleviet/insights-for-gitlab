import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IssueBoard } from "../../components/IssueBoard";
import { OverviewWorkspace } from "../../components/OverviewWorkspace";
import { UnscheduledMilestonesPanelBody } from "../../components/charts/UnscheduledMilestonesChart";
import { buildUnscheduledMilestonesData } from "../timeline";
import { readValueMode } from "../valueMode";
import { issue } from "./listTestData";

const issues = [
  issue(1, { priority: "P1", issue_type: "Bug", stage: "Review", quality_signals: ["NO_ESTIMATE"] }),
  issue(2, { priority: "P2", issue_type: "Task", stage: "Review", quality_signals: ["NO_ESTIMATE"] }),
  issue(3, { priority: "P2", issue_type: "Task", stage: "Doing", quality_signals: [] }),
  issue(4, { priority: "P1", issue_type: "Bug", stage: "Doing", quality_signals: [] }),
];

function renderWorkspace(onSetChartFilter = vi.fn()) {
  render(
    <OverviewWorkspace
      chartsVisible
      viewMode="table"
      issues={issues}
      timelineIssues={issues}
      workflowStages={["Review", "Doing"]}
      activeMilestone={null}
      facets={{}}
      activeChart={null}
      palette={{}}
      priorityOrder={["P1", "P2"]}
      theme="dark"
      onSelectMilestone={vi.fn()}
      onSetChartFilter={onSetChartFilter}
      onToggleCharts={vi.fn()}
      issuePanel={null}
    />,
  );
}

const panel = (name: string) => screen.getByRole("group", { name });
const switchOf = (name: string, chart: string) =>
  within(within(panel(name)).getByRole("group", { name: `Values: ${chart}` }));
const hasPercent = (name: string) => /\d%/.test(panel(name).textContent ?? "");

describe("readValueMode", () => {
  beforeEach(() => localStorage.clear());

  it("takes the chart's own key, else the old global key, else counts", () => {
    expect(readValueMode("open_mix")).toBe("count");
    localStorage.setItem("insights_value_mode", "percent");
    expect(readValueMode("open_mix")).toBe("percent");
    localStorage.setItem("insights_value_mode:open_mix", "count");
    expect(readValueMode("open_mix")).toBe("count");
    expect(readValueMode("quality_signals")).toBe("percent");
  });

  it("ignores values it does not know", () => {
    localStorage.setItem("insights_value_mode", "bogus");
    expect(readValueMode("workflow_state")).toBe("count");
  });
});

describe("per-chart value switches", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("puts a labelled # / % switch in the header of Open mix, Workflow state and Quality signals", () => {
    renderWorkspace();
    for (const [name, chart] of [
      ["Open mix", "Open mix"],
      ["Workflow state", "Workflow state"],
      ["Issue quality signals", "Quality signals"],
    ]) {
      const sw = switchOf(name, chart);
      expect(sw.getByRole("button", { name: "Show counts" })).toHaveAttribute("aria-pressed", "true");
      expect(sw.getByRole("button", { name: "Show percentages" })).toHaveAttribute("aria-pressed", "false");
    }
    expect(screen.queryByRole("group", { name: "Show numbers as" })).toBeNull();
  });

  it("switches one chart at a time and saves each under its own key", () => {
    renderWorkspace();
    fireEvent.click(switchOf("Workflow state", "Workflow state").getByRole("button", { name: "Show percentages" }));

    expect(hasPercent("Workflow state")).toBe(true);
    expect(hasPercent("Open mix")).toBe(false);
    expect(hasPercent("Issue quality signals")).toBe(false);
    expect(localStorage.getItem("insights_value_mode:workflow_state")).toBe("percent");
    expect(localStorage.getItem("insights_value_mode:open_mix")).toBeNull();
    expect(localStorage.getItem("insights_value_mode:quality_signals")).toBeNull();

    fireEvent.click(switchOf("Open mix", "Open mix").getByRole("button", { name: "Show percentages" }));
    fireEvent.click(switchOf("Open mix", "Open mix").getByRole("button", { name: "Show counts" }));
    expect(localStorage.getItem("insights_value_mode:open_mix")).toBe("count");
    expect(hasPercent("Workflow state")).toBe(true);
  });

  it("starts from the old global choice, and from a chart's own choice when it has one", () => {
    localStorage.setItem("insights_value_mode", "percent");
    localStorage.setItem("insights_value_mode:open_mix", "count");
    renderWorkspace();

    expect(hasPercent("Open mix")).toBe(false);
    expect(hasPercent("Workflow state")).toBe(true);
    expect(hasPercent("Issue quality signals")).toBe(true);
    expect(switchOf("Workflow state", "Workflow state").getByRole("button", { name: "Show percentages" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("does not trigger a chart filter when the switch is clicked", () => {
    const onSetChartFilter = vi.fn();
    renderWorkspace(onSetChartFilter);
    for (const [name, chart] of [
      ["Open mix", "Open mix"],
      ["Workflow state", "Workflow state"],
      ["Issue quality signals", "Quality signals"],
    ]) {
      fireEvent.click(switchOf(name, chart).getByRole("button", { name: "Show percentages" }));
      fireEvent.click(switchOf(name, chart).getByRole("button", { name: "Show counts" }));
    }
    expect(onSetChartFilter).not.toHaveBeenCalled();
  });

  it("keeps the switches out of the panels' keyboard cursor items", () => {
    renderWorkspace();
    for (const name of ["Open mix", "Workflow state", "Issue quality signals"]) {
      const buttons = within(panel(name)).getAllByRole("button", { name: /Show (counts|percentages)/ });
      buttons.forEach((button) => expect(button).not.toHaveAttribute("data-panel-item"));
    }
  });
});

describe("views without a value switch", () => {
  beforeEach(() => localStorage.setItem("insights_value_mode", "percent"));

  it("shows the board lane mix as counts", () => {
    const { container } = render(
      <IssueBoard
        issues={issues}
        laneCountSource={issues}
        overviewStages={["Review", "Doing"]}
        laneHeaders
        facets={{}}
        palette={{}}
        priorityOrder={["P1", "P2"]}
        theme="dark"
        pageStart={0}
        pageSize={20}
        coveredIds={new Set()}
        activeIssueId={null}
        onToggleLanePill={vi.fn()}
        onOpenIssue={vi.fn()}
        onShowIssue={vi.fn()}
        onToggleCovered={vi.fn()}
      />,
    );
    const pills = container.querySelectorAll(".lane-prio-pill");
    expect(pills.length).toBeGreaterThan(0);
    pills.forEach((pill) => expect(pill.textContent).not.toMatch(/%/));
  });

  it("shows the unscheduled milestones tray as counts", () => {
    const model = buildUnscheduledMilestonesData(
      [issue(1, { milestone: "Later", milestone_id: 9, milestone_due_date: null }), issue(2)],
      {},
      ["P1", "P2"],
      "dark",
    );
    const { container } = render(
      <UnscheduledMilestonesPanelBody
        model={model}
        mode="priority"
        palette={{}}
        activeMilestone={null}
        onChangeMode={vi.fn()}
        onSelectMilestone={vi.fn()}
      />,
    );
    expect(container.textContent).toContain("Later");
    expect(container.textContent).not.toMatch(/\d%/);
    expect(screen.queryByRole("group", { name: /Values:/ })).toBeNull();
  });
});
