import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ScopeBar } from "../../components/ScopeBar";
import type { GlobalFilters } from "../types";
import { issue } from "./listTestData";

const MIN = "2025-01-01";
const MAX = "2026-12-05";

const filters = (extra: Partial<GlobalFilters> = {}): GlobalFilters => ({
  team: "All",
  project: "All",
  context: "All",
  milestone: "All",
  startDate: MIN,
  endDate: MAX,
  preset: "all",
  ...extra,
});

function renderBar(current: GlobalFilters, onChangeFilters = vi.fn()) {
  render(
    <ScopeBar
      issues={[issue(1)]}
      filters={current}
      options={{ teams: ["Core"], contexts: [], milestones: [], projects: [] }}
      minDate={MIN}
      maxDate={MAX}
      matchedCount={1}
      totalCount={1}
      onChangeFilters={onChangeFilters}
      onApplyIssueQuery={vi.fn()}
    />,
  );
  return onChangeFilters;
}

const trigger = () => screen.getByRole("button", { name: /^Date range:/ });

describe("date range button", () => {
  it.each([
    ["all", "All time"],
    ["30d", "Last 30 days"],
    ["90d", "Last 90 days"],
    ["1y", "Last year"],
  ] as const)("shows %s as '%s'", (preset, label) => {
    renderBar(filters({ preset }));
    expect(trigger()).toHaveTextContent(label);
    expect(trigger()).toHaveAccessibleName(`Date range: ${label}`);
  });

  it("shows a custom range with the year, and both years when it spans two", () => {
    renderBar(filters({ preset: "custom", startDate: "2026-03-01", endDate: "2026-06-30" }));
    expect(trigger()).toHaveTextContent("Mar 1 – Jun 30, 2026");
  });

  it("names both years of a custom range that spans two", () => {
    renderBar(filters({ preset: "custom", startDate: "2025-11-15", endDate: "2026-02-01" }));
    expect(trigger()).toHaveTextContent("Nov 15, 2025 – Feb 1, 2026");
  });

  it("has no active-filter styling for all time", () => {
    renderBar(filters({ preset: "all" }));
    expect(trigger()).not.toHaveClass("is-filtered");
  });

  it.each(["30d", "custom"] as const)("has the active-filter styling for %s", (preset) => {
    renderBar(filters({ preset }));
    expect(trigger()).toHaveClass("is-filtered");
  });

  it("opens a dialog with the four presets as radios, the one in force checked", () => {
    renderBar(filters({ preset: "90d" }));
    fireEvent.click(trigger());
    expect(screen.getByRole("dialog", { name: "Date range" })).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios.map((radio) => radio.textContent)).toEqual([
      "Last 30 days",
      "Last 90 days",
      "Last year",
      "All time",
    ]);
    expect(screen.getByRole("radio", { name: "Last 90 days" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "All time" })).toHaveAttribute("aria-checked", "false");
    // One Tab stop: only the checked preset is in the Tab order.
    expect(screen.getAllByRole("radio").filter((radio) => radio.tabIndex === 0).map((radio) => radio.textContent)).toEqual([
      "Last 90 days",
    ]);
    expect(screen.getByLabelText("Start")).toHaveValue(MIN);
  });

  it("applies a chosen preset with its dates, closes and returns the focus", () => {
    const onChangeFilters = renderBar(filters({ preset: "all" }));
    fireEvent.click(trigger());
    fireEvent.click(screen.getByRole("radio", { name: "Last 30 days" }));

    expect(onChangeFilters).toHaveBeenCalledWith(
      expect.objectContaining({ preset: "30d", startDate: "2026-11-05", endDate: MAX }),
    );
    expect(screen.queryByRole("dialog", { name: "Date range" })).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it("sets a custom range from the date inputs", () => {
    const onChangeFilters = renderBar(filters());
    fireEvent.click(trigger());
    fireEvent.change(screen.getByLabelText("Start"), { target: { value: "2026-03-01" } });
    expect(onChangeFilters).toHaveBeenCalledWith(
      expect.objectContaining({ preset: "custom", startDate: "2026-03-01", endDate: MAX }),
    );
    fireEvent.change(screen.getByLabelText("End"), { target: { value: "2026-06-30" } });
    expect(onChangeFilters).toHaveBeenLastCalledWith(
      expect.objectContaining({ preset: "custom", endDate: "2026-06-30" }),
    );
    expect(screen.getByRole("dialog", { name: "Date range" })).toBeInTheDocument();
  });

  it("focuses the checked preset, moves with the arrow keys and closes with Escape", () => {
    renderBar(filters({ preset: "1y" }));
    fireEvent.click(trigger());
    expect(screen.getByRole("radio", { name: "Last year" })).toHaveFocus();

    const group = screen.getByRole("radiogroup", { name: "Time range" });
    fireEvent.keyDown(group, { key: "ArrowDown" });
    expect(screen.getByRole("radio", { name: "All time" })).toHaveFocus();
    fireEvent.keyDown(group, { key: "ArrowDown" });
    expect(screen.getByRole("radio", { name: "Last 30 days" })).toHaveFocus();
    fireEvent.keyDown(group, { key: "End" });
    expect(screen.getByRole("radio", { name: "All time" })).toHaveFocus();
    fireEvent.keyDown(group, { key: "Home" });
    expect(screen.getByRole("radio", { name: "Last 30 days" })).toHaveFocus();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Date range" })).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it("closes on a press outside", () => {
    renderBar(filters());
    fireEvent.click(trigger());
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("dialog", { name: "Date range" })).toBeNull();
  });
});
