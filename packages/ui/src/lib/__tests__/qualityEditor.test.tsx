import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QualityEditor } from "../../components/settings/QualityEditor";
import type { RuleSetBody } from "../types";

const RULE: RuleSetBody = {
  project_ids: [],
  team: "T",
  classification: [],
  contexts: { rules: [], require_assignment: false },
  workflow: { stages: [] },
  validation: {
    required_labels: {},
    required_fields: { Bug: ["assignee"] },
    stale_threshold_days: 30,
    max_cycle_time_days: 60,
  },
  colors: {},
};

describe("QualityEditor", () => {
  it("shows the problems of required labels and fields without a type", () => {
    render(
      <QualityEditor
        rule={RULE}
        onChange={() => {}}
        inventory={[]}
        problems={{
          "validation.required_labels": "Required labels need a type classification.",
          "validation.required_fields": "Required fields need a type classification.",
        }}
      />,
    );
    const alerts = screen.getAllByRole("alert").map((node) => node.textContent);
    expect(alerts).toEqual([
      "Required labels need a type classification.",
      "Required fields need a type classification.",
    ]);
  });
});
