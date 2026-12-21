import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OverviewWorkspace } from "../../components/OverviewWorkspace";
import { EditModeBar } from "../../components/settings/EditModeBar";
import { readHiddenCharts, useHiddenCharts } from "../hiddenCharts";
import type { RuleSetItem } from "../types";
import type { PanelId } from "../usePanelNav";
import { issue } from "./listTestData";

const KEY = "insights_hidden_charts";
const issues = [issue(1, { stage: "Backlog" }), issue(2, { stage: "Review" })];

function renderWorkspace(hiddenCharts: PanelId[]) {
  const props: ComponentProps<typeof OverviewWorkspace> = {
    chartsVisible: true,
    hiddenCharts,
    viewMode: "table",
    issues,
    timelineIssues: issues,
    workflowStages: ["Backlog", "Review"],
    activeMilestone: null,
    facets: {},
    activeChart: null,
    palette: {},
    priorityOrder: ["P1", "P2"],
    theme: "dark",
    onSelectMilestone: vi.fn(),
    onSetChartFilter: vi.fn(),
    onToggleCharts: vi.fn(),
    issuePanel: <div>issues</div>,
  };
  return render(<OverviewWorkspace {...props} />);
}

describe("readHiddenCharts", () => {
  beforeEach(() => localStorage.clear());

  it("is empty without a saved choice", () => {
    expect(readHiddenCharts()).toEqual([]);
  });

  it("keeps known chart ids and drops anything else", () => {
    localStorage.setItem(KEY, JSON.stringify(["velocity", "nope", 3, "mix"]));
    expect(readHiddenCharts()).toEqual(["mix", "velocity"]);
  });

  it("is empty for bad JSON or a value that is not a list", () => {
    localStorage.setItem(KEY, "{oops");
    expect(readHiddenCharts()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify({ mix: true }));
    expect(readHiddenCharts()).toEqual([]);
  });

  it("saves a toggled chart and shows it again on the second toggle", () => {
    const { result } = renderHook(() => useHiddenCharts());
    act(() => result.current[1]("velocity"));
    expect(result.current[0]).toEqual(["velocity"]);
    expect(readHiddenCharts()).toEqual(["velocity"]);
    act(() => result.current[1]("velocity"));
    expect(readHiddenCharts()).toEqual([]);
  });
});

describe("OverviewWorkspace with hidden charts", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows every chart panel by default", () => {
    renderWorkspace([]);
    for (const name of ["Releases", "Open mix", "Workflow state", "Daily new versus closed", "Issue quality signals"]) {
      expect(screen.getByRole("group", { name })).toBeTruthy();
    }
  });

  it("leaves hidden panels out and renumbers the badges of the rest", () => {
    renderWorkspace(["releases", "workflow"]);
    expect(screen.queryByRole("group", { name: "Releases" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Workflow state" })).toBeNull();
    expect(screen.getByRole("group", { name: "Open mix" }).textContent).toContain("[1]");
    expect(screen.getByRole("group", { name: "Daily new versus closed" }).textContent).toContain("[2]");
    expect(screen.getByRole("group", { name: "Issue quality signals" }).textContent).toContain("[3]");
  });

  it("shows no charts handle or tab when no strip card is left", () => {
    renderWorkspace(["mix", "workflow", "velocity", "quality"]);
    expect(screen.queryByRole("button", { name: "Hide charts" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Show charts" })).toBeNull();
    expect(screen.getByText("issues")).toBeTruthy();
  });
});

const ruleSet: RuleSetItem = {
  name: "default",
  revision: "rev1",
  rule: {
    project_ids: [],
    team: "Core",
    classification: [],
    contexts: { rules: [], require_assignment: false },
    workflow: { stages: [] },
    validation: {
      required_labels: {},
      required_fields: {},
      stale_threshold_days: 14,
      max_cycle_time_days: 30,
    },
    colors: {},
  },
};

describe("EditModeBar with hidden charts", () => {
  afterEach(cleanup);

  it("offers the rule chip of a hidden chart while the charts are shown", () => {
    vi.stubGlobal("ResizeObserver", class { observe(): void {} disconnect(): void {} });
    render(
      <EditModeBar
        loadState="ready"
        loadError={null}
        chartsVisible
        hiddenCharts={["workflow"]}
        ruleSets={[ruleSet]}
        selected={ruleSet}
        defaultName="default"
        dirty={false}
        saving={false}
        problemCount={0}
        problemCountBySection={{}}
        unplacedProblems={[]}
        loadErrors={[]}
        notice={null}
        activePopover={null}
        onRetryLoad={vi.fn()}
        onSelectRuleSet={vi.fn()}
        onOpenPopover={vi.fn()}
        onOpenBrokenFile={vi.fn()}
        onNewRuleSet={vi.fn()}
        onExportYaml={vi.fn()}
        onImportYaml={vi.fn()}
        onDiscard={vi.fn()}
        onSave={vi.fn()}
        onDismissNotice={vi.fn()}
        onReloadLatest={vi.fn()}
        onLock={vi.fn()}
      />,
    );
    const chips = screen.getByRole("group", { name: "Rule editors" });
    expect(chips.textContent).toContain("Stages");
    expect(chips.textContent).not.toContain("Types & Priority");
    expect(chips.textContent).not.toContain("Quality");
    vi.unstubAllGlobals();
  });
});
