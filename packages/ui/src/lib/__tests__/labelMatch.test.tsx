import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ClassificationEditor } from "../../components/settings/ClassificationEditor";
import { MatcherInput } from "../../components/settings/MatcherInput";
import { QualityEditor } from "../../components/settings/QualityEditor";
import type { RuleSetBody } from "../types";

describe("label match toggle", () => {
  it("shows with two or more labels and reports the new mode", () => {
    const onMatchChange = vi.fn();
    render(
      <MatcherInput
        id="m"
        kind="label"
        value={["a", "b"]}
        onChange={() => {}}
        inventory={[]}
        ariaLabel="Labels for Bug"
        onMatchChange={onMatchChange}
      />,
    );
    const group = screen.getByRole("group", { name: "Label match for Labels for Bug" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("button", { name: "Any" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "All" }).getAttribute("title")).toBe(
      "Matches only issues that have every one of these labels",
    );
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(onMatchChange).toHaveBeenCalledWith("all");
  });

  it("is hidden with one label unless the mode is not the default", () => {
    const { rerender } = render(
      <MatcherInput
        id="m"
        kind="label"
        value={["a"]}
        onChange={() => {}}
        inventory={[]}
        ariaLabel="Labels"
        onMatchChange={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    rerender(
      <MatcherInput
        id="m"
        kind="label"
        value={["a"]}
        onChange={() => {}}
        inventory={[]}
        ariaLabel="Labels"
        match="all"
        onMatchChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "All" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("is hidden without onMatchChange and for title words", () => {
    render(
      <MatcherInput
        id="m"
        kind="label"
        value={["a", "b"]}
        onChange={() => {}}
        inventory={[]}
        ariaLabel="Labels"
      />,
    );
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
  });

  it("stores label_match on a classification row", () => {
    const onChange = vi.fn();
    render(
      <ClassificationEditor
        category="type"
        rows={[{ name: "Bug", labels: ["a", "b"], title: [] }]}
        onChange={onChange}
        inventory={[]}
        problems={{}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(onChange).toHaveBeenCalledWith([
      { name: "Bug", labels: ["a", "b"], title: [], label_match: "all" },
    ]);
  });
});

describe("QualityEditor required label match", () => {
  const rule = (match?: Record<string, "any" | "all">): RuleSetBody => ({
    project_ids: [],
    team: "T",
    classification: [{ name: "type", values: [{ name: "Bug", labels: ["bug"], title: [] }] }],
    contexts: { rules: [], require_assignment: false },
    workflow: { stages: [] },
    validation: {
      required_labels: { Bug: ["p1", "p2"] },
      required_label_match: match,
      required_fields: {},
      stale_threshold_days: 30,
      max_cycle_time_days: 60,
    },
    colors: {},
  });

  it("defaults to All and stores an any entry when switched", () => {
    const onChange = vi.fn();
    render(<QualityEditor rule={rule()} onChange={onChange} inventory={[]} problems={{}} />);
    expect(screen.getByRole("button", { name: "All" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Any" }));
    expect(onChange.mock.calls[0]?.[0].required_label_match).toEqual({ Bug: "any" });
  });

  it("removes the entry when switched back to All", () => {
    const onChange = vi.fn();
    render(
      <QualityEditor rule={rule({ Bug: "any" })} onChange={onChange} inventory={[]} problems={{}} />,
    );
    expect(screen.getByRole("button", { name: "Any" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(onChange.mock.calls[0]?.[0].required_label_match).toEqual({});
  });
});
