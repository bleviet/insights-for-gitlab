import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OverviewWorkspace } from "../../components/OverviewWorkspace";
import { StageVisibilityPicker } from "../../components/charts/StageVisibilityPicker";
import { WorkflowStateRow } from "../../components/charts/WorkflowStateRow";
import { readHiddenStages, useHiddenStages } from "../hiddenStages";
import type { ValueMode } from "../types";
import { issue } from "./listTestData";

const KEY = "insights_hidden_stages";

const issues = [
  ...[1, 2, 3, 4].map((id) => issue(id, { stage: "Backlog", priority: "P1" })),
  issue(5, { stage: "Review", priority: "P1" }),
  issue(6, { stage: "Review", priority: "P2", priority_rank: 2 }),
];

const withDone = [...issues, issue(7, { stage: "Done", state: "closed", priority: "P1" })];

interface HarnessProps {
  items: typeof issues;
  stages: string[];
  valueMode: ValueMode;
  activeStage: string | null;
  filterActive: boolean;
}

function Harness({ items, stages, valueMode, activeStage, filterActive }: HarnessProps) {
  const [hidden, toggle] = useHiddenStages();
  return (
    <>
      <StageVisibilityPicker stages={stages} hidden={hidden} onToggle={toggle} />
      <WorkflowStateRow
        issues={items}
        stages={stages}
        hiddenStages={hidden}
        palette={{}}
        priorityOrder={["P1", "P2"]}
        theme="dark"
        valueMode={valueMode}
        activeStage={activeStage}
        activePriority={null}
        isStageChartFilterActive={filterActive}
        onSelectBar={vi.fn()}
      />
    </>
  );
}

function renderRow(
  valueMode: ValueMode = "count",
  opts: {
    items?: typeof issues;
    stages?: string[];
    activeStage?: string | null;
    filterActive?: boolean;
  } = {},
) {
  return render(
    <Harness
      items={opts.items ?? issues}
      stages={opts.stages ?? ["Backlog", "Review"]}
      valueMode={valueMode}
      activeStage={opts.activeStage ?? null}
      filterActive={opts.filterActive ?? false}
    />,
  );
}

const openPicker = () =>
  fireEvent.click(screen.getByRole("button", { name: /^Show or hide workflow states/ }));

const stageButton = (stage: string) => screen.queryByRole("button", { name: stage });
const segments = (stage: string) =>
  screen.getAllByRole("button", { name: new RegExp(`^${stage}, P\\d`) }) as HTMLElement[];
const widthSum = (stage: string) =>
  segments(stage).reduce((sum, el) => sum + parseFloat(el.style.width), 0);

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

describe("readHiddenStages", () => {
  it("reads a JSON array of strings", () => {
    localStorage.setItem(KEY, JSON.stringify(["Backlog", "Done"]));
    expect(readHiddenStages()).toEqual(["Backlog", "Done"]);
  });

  it("returns an empty list for junk, non-arrays and non-string entries", () => {
    expect(readHiddenStages()).toEqual([]);
    localStorage.setItem(KEY, "{not json");
    expect(readHiddenStages()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify({ a: 1 }));
    expect(readHiddenStages()).toEqual([]);
    localStorage.setItem(KEY, JSON.stringify(["Backlog", 3]));
    expect(readHiddenStages()).toEqual([]);
  });
});

describe("WorkflowStateRow hidden states", () => {
  it("hides a state, remembers it, and shows it again", () => {
    const first = renderRow();
    expect(stageButton("Backlog")).not.toBeNull();
    openPicker();
    fireEvent.click(screen.getByRole("button", { name: "Hide Backlog" }));
    expect(stageButton("Backlog")).toBeNull();
    expect(stageButton("Review")).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY) ?? "null")).toEqual(["Backlog"]);
    first.unmount();

    renderRow();
    expect(stageButton("Backlog")).toBeNull();
    openPicker();
    fireEvent.click(screen.getByRole("button", { name: "Show Backlog" }));
    expect(stageButton("Backlog")).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY) ?? "null")).toEqual([]);
  });

  it("marks a visible state as pressed in the picker", () => {
    renderRow();
    openPicker();
    expect(screen.getByRole("button", { name: "Hide Backlog" })).toHaveAttribute("aria-pressed", "true");
  });

  it("does not dim visible rows when the active stage is hidden", () => {
    localStorage.setItem(KEY, JSON.stringify(["Backlog"]));
    renderRow("count", { activeStage: "Backlog", filterActive: true });
    const row = stageButton("Review")?.parentElement;
    expect(row?.style.opacity).toBe("1");
  });

  it("still dims non-matching rows when the active stage is visible", () => {
    renderRow("count", { activeStage: "Backlog", filterActive: true });
    expect(stageButton("Review")?.parentElement?.style.opacity).toBe("0.24");
    expect(stageButton("Backlog")?.parentElement?.style.opacity).toBe("1");
  });

  it("rescales the largest remaining open row to full width in count mode", () => {
    localStorage.setItem(KEY, JSON.stringify(["Backlog"]));
    renderRow("count");
    expect(widthSum("Review")).toBeCloseTo(100);
  });

  it("reads 100% for the only visible open row in percent mode", () => {
    localStorage.setItem(KEY, JSON.stringify(["Backlog"]));
    renderRow("percent");
    expect(screen.getByText("100%")).toBeTruthy();
  });

  it("drops the dashed divider when the only closed-only state is hidden", () => {
    const opts = { items: withDone, stages: ["Backlog", "Review", "Done"] };
    const first = renderRow("count", opts);
    expect(first.container.querySelector('[aria-hidden="true"][style*="dashed"]')).not.toBeNull();
    first.unmount();

    localStorage.setItem(KEY, JSON.stringify(["Done"]));
    const second = renderRow("count", opts);
    expect(second.container.querySelector('[aria-hidden="true"][style*="dashed"]')).toBeNull();
  });

  it("says so when every state is hidden and keeps the picker", () => {
    localStorage.setItem(KEY, JSON.stringify(["Backlog", "Review"]));
    renderRow();
    expect(screen.getByText("All states are hidden.")).toBeTruthy();
    openPicker();
    expect(screen.getByRole("button", { name: "Show Review" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("StageVisibilityPicker", () => {
  it("opens from the header button, keeps open on toggle and closes on Escape", () => {
    renderRow();
    expect(screen.queryByRole("dialog", { name: "Workflow states" })).toBeNull();
    openPicker();
    expect(screen.getByRole("dialog", { name: "Workflow states" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide Review" }));
    expect(screen.getByRole("dialog", { name: "Workflow states" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Workflow states" })).toBeNull();
  });

  it("shows the hidden count on the trigger", () => {
    localStorage.setItem(KEY, JSON.stringify(["Backlog", "Review"]));
    renderRow();
    const trigger = screen.getByRole("button", { name: "Show or hide workflow states, 2 hidden" });
    expect(trigger).toHaveTextContent("2");
    expect(trigger).not.toHaveAttribute("data-panel-item");
  });

  it("sits in the Workflow state header and leaves no chip group below the rows", () => {
    render(
      <OverviewWorkspace
        chartsVisible
        viewMode="table"
        issues={issues}
        timelineIssues={issues}
        workflowStages={["Backlog", "Review", "Gone"]}
        activeMilestone={null}
        facets={{}}
        activeChart={null}
        palette={{}}
        priorityOrder={["P1", "P2"]}
        theme="dark"
        onSelectMilestone={vi.fn()}
        onSetChartFilter={vi.fn()}
        onToggleCharts={vi.fn()}
        issuePanel={null}
      />,
    );
    const panel = screen.getByRole("group", { name: "Workflow state" });
    expect(within(panel).getByRole("button", { name: /^Show or hide workflow states/ })).toBeTruthy();
    expect(within(panel).queryByRole("group", { name: "Workflow states shown" })).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: /^Show or hide workflow states/ }));
    expect(screen.getByRole("button", { name: "Hide Backlog" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Hide Gone" })).toBeNull();
  });
});

describe("WorkflowStateRow percent mode", () => {
  it("fills every bar to 100%", () => {
    renderRow("percent");
    expect(widthSum("Backlog")).toBeCloseTo(100);
    expect(widthSum("Review")).toBeCloseTo(100);
  });

  it("scales the smaller state below 100% in count mode", () => {
    renderRow("count");
    expect(widthSum("Backlog")).toBeCloseTo(100);
    expect(widthSum("Review")).toBeLessThan(100);
  });
});
