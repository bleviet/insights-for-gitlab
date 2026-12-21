import { describe, expect, it } from "vitest";

import { bodyToRule, ruleSetBody, ruleToBody } from "../../src/host/ruleBody.js";
import { defaultRule, parseRuleFile } from "../../src/rules/loader.js";
import type { DomainRule } from "../../src/rules/loader.js";
import { matchLabels } from "../../src/rules/match.js";
import { processIssues } from "../../src/rules/process.js";
import { dumpRule, parseRuleYaml } from "../../src/rules/store.js";
import type { RawIssue } from "../../src/types.js";

const NOW = new Date("2025-03-01T12:00:00Z");

function issue(id: number, overrides: Partial<RawIssue> = {}): RawIssue {
  return {
    id,
    iid: id,
    project_id: 1,
    title: `Issue ${id}`,
    state: "opened",
    created_at: "2025-01-01T00:00:00Z",
    updated_at: "2025-02-20T00:00:00Z",
    closed_at: null,
    labels: [],
    description: null,
    work_item_type: "ISSUE",
    parent_id: null,
    child_ids: [],
    web_url: null,
    assignee: null,
    milestone: null,
    milestone_id: null,
    milestone_due_date: null,
    milestone_start_date: null,
    ...overrides,
  };
}

function rule(text: string): DomainRule {
  const parsed = parseRuleFile("t.yaml", text);
  if (parsed.rule === null) throw new Error(JSON.stringify(parsed.problems));
  return parsed.rule;
}

describe("matchLabels", () => {
  it("any is hasAnyLabel; all needs every target and at least one", () => {
    expect(matchLabels(["a", "b"], ["x", "b"], "any")).toBe(true);
    expect(matchLabels(["a", "b"], ["x", "b"], "all")).toBe(false);
    expect(matchLabels(["a", "b"], ["a", "contains:b"], "all")).toBe(true);
    expect(matchLabels(["a"], [], "all")).toBe(false);
    expect(matchLabels([], ["a"], "all")).toBe(false);
  });
});

describe("label_match in processing", () => {
  it("classification all needs every label; title still matches", () => {
    const r = rule(`
classification:
  type:
    Bug: {labels: [bug, backend], label_match: all, title: ["contains:crash"]}
`);
    const rows = processIssues(
      [
        issue(1, { labels: ["bug", "backend"] }),
        issue(2, { labels: ["bug"] }),
        issue(3, { labels: ["bug"], title: "a crash" }),
      ],
      r,
      NOW,
    ).valid;
    expect(rows.map((row) => row.issue_type)).toEqual(["Bug", null, "Bug"]);
  });

  it("stages all pick the first stage whose labels are all present", () => {
    const r = rule(`
workflow:
  stages:
    - {name: Both, labels: [a, b], label_match: all}
    - {name: Either, labels: [a, b]}
`);
    const rows = processIssues(
      [issue(1, { labels: ["a", "b"] }), issue(2, { labels: ["a"] })],
      r,
      NOW,
    ).valid;
    expect(rows.map((row) => row.stage)).toEqual(["Both", "Either"]);
  });

  it("contexts all add one context named after the rule; any is unchanged", () => {
    const r = rule(`
contexts:
  rules:
    - {name: Combo, labels: ["exact:x", "exact:y"], label_match: all}
    - {name: Each, labels: ["exact:x", "exact:y"]}
`);
    const rows = processIssues(
      [issue(1, { labels: ["x", "y"] }), issue(2, { labels: ["x"] })],
      r,
      NOW,
    ).valid;
    expect(rows.map((row) => [row.id, row.context, row.context_group])).toEqual([
      [1, "Combo", "Combo"],
      [1, "x", "Each"],
      [1, "y", "Each"],
      [2, "x", "Each"],
    ]);
  });

  it("required labels any: one finding with the joined patterns", () => {
    const r = rule(`
classification:
  type: {Bug: {labels: [bug]}}
validation:
  required_labels: {Bug: ["exact:p1", "exact:p2"]}
  required_label_match: {Bug: any}
`);
    const { quality } = processIssues(
      [
        issue(1, { labels: ["bug"] }),
        issue(2, { labels: ["bug", "p2"] }),
      ],
      r,
      NOW,
    );
    expect(quality.map((row) => [row.id, row.error_code, row.error_message])).toEqual([
      [1, "MISSING_LABEL", "Missing one of the required labels: exact:p1, exact:p2"],
    ]);
  });

  it("required labels default to all: one finding per missing pattern", () => {
    const r = rule(`
classification:
  type: {Bug: {labels: [bug]}}
validation:
  required_labels: {Bug: ["exact:p1", "exact:p2"]}
`);
    const { quality } = processIssues([issue(1, { labels: ["bug"] })], r, NOW);
    expect(quality.map((row) => row.error_message)).toEqual([
      "Missing required label: exact:p1",
      "Missing required label: exact:p2",
    ]);
  });
});

describe("label_match parsing and writing", () => {
  it("defaults to any and reads explicit values", () => {
    const r = rule(`
classification:
  type:
    A: {labels: [a]}
    B: {labels: [a, b], label_match: all}
contexts:
  rules: [{name: C, labels: [a], label_match: all}]
workflow:
  stages: [{name: S, labels: [a], label_match: all}]
validation:
  required_label_match: {Bug: any}
`);
    expect(r.classification.get("type")?.get("A")?.label_match).toBe("any");
    expect(r.classification.get("type")?.get("B")?.label_match).toBe("all");
    expect(r.contexts.rules[0]?.label_match).toBe("all");
    expect(r.workflow.stages[0]?.label_match).toBe("all");
    expect(r.validation.required_label_match.get("Bug")).toBe("any");
    expect(defaultRule().validation.required_label_match.size).toBe(0);
  });

  it("reports an invalid value as a schema problem", () => {
    const parsed = parseRuleFile(
      "t.yaml",
      "classification:\n  type:\n    A: {labels: [a], label_match: some}\nvalidation:\n  required_label_match: {A: maybe}\n",
    );
    expect(parsed.rule).toBeNull();
    expect(parsed.problems.map((p) => [p.kind, p.path, p.message])).toEqual([
      ["schema", "classification.type.A.label_match", "Input should be 'any' or 'all'"],
      ["schema", "validation.required_label_match.A", "Input should be 'any' or 'all'"],
    ]);
  });

  it("writes no new keys for a rule that does not use them", () => {
    const text = dumpRule(
      rule(`
classification:
  type: {Bug: {labels: [bug]}}
contexts:
  rules: [{name: C, labels: [a]}]
workflow:
  stages: [{name: S, labels: [a]}]
validation:
  required_labels: {Bug: [p1]}
  required_label_match: {Bug: all}
`),
    );
    expect(text).not.toContain("label_match");
  });

  it("round-trips all and any through a write and load", () => {
    const original = rule(`
classification:
  type: {Bug: {labels: [bug, be], label_match: all}}
contexts:
  rules: [{name: C, labels: [a, b], label_match: all}]
workflow:
  stages: [{name: S, labels: [a, b], label_match: all}]
validation:
  required_labels: {Bug: [p1, p2]}
  required_label_match: {Bug: any}
`);
    const text = dumpRule(original);
    expect(text).toContain("label_match: all");
    expect(text).toContain("required_label_match:\n    Bug: any");
    const loaded = parseRuleYaml(text);
    expect(loaded.classification.get("type")?.get("Bug")?.label_match).toBe("all");
    expect(loaded.contexts.rules[0]?.label_match).toBe("all");
    expect(loaded.workflow.stages[0]?.label_match).toBe("all");
    expect(loaded.validation.required_label_match.get("Bug")).toBe("any");
    expect(dumpRule(loaded)).toBe(text);
  });
});

describe("label_match in the rule body", () => {
  it("defaults to any and rejects other strings", () => {
    const issues: Parameters<typeof ruleSetBody>[2] = [];
    const parsed = ruleSetBody(
      {
        classification: [{ name: "type", values: [{ name: "Bug" }] }],
        contexts: { rules: [{ name: "C" }] },
        workflow: { stages: [{ name: "S" }] },
        validation: {},
      },
      ["rule"],
      issues,
    );
    expect(issues).toEqual([]);
    expect(parsed?.classification[0]?.values[0]?.label_match).toBe("any");
    expect(parsed?.contexts.rules[0]?.label_match).toBe("any");
    expect(parsed?.workflow.stages[0]?.label_match).toBe("any");
    expect(parsed?.validation.required_label_match).toEqual({});

    const bad: Parameters<typeof ruleSetBody>[2] = [];
    expect(
      ruleSetBody(
        { contexts: { rules: [{ name: "C", label_match: "some" }] }, workflow: { stages: [] }, validation: {} },
        ["rule"],
        bad,
      ),
    ).toBeUndefined();
    expect(bad.map((i) => [i.loc.join("."), i.msg])).toEqual([
      ["rule.contexts.rules.0.label_match", "Input should be 'any' or 'all'"],
    ]);
  });

  it("round-trips the modes through the rule", () => {
    const original = rule(`
classification:
  type: {Bug: {labels: [bug, be], label_match: all}}
contexts:
  rules: [{name: C, labels: [a, b], label_match: all}]
workflow:
  stages: [{name: S, labels: [a, b], label_match: all}]
validation:
  required_label_match: {Bug: any}
`);
    const body = ruleToBody(original);
    expect(body.validation.required_label_match).toEqual({ Bug: "any" });
    expect(body.workflow.stages[0]?.label_match).toBe("all");
    const back = bodyToRule(body);
    expect(back.classification.get("type")?.get("Bug")?.label_match).toBe("all");
    expect(back.contexts.rules[0]?.label_match).toBe("all");
    expect(back.workflow.stages[0]?.label_match).toBe("all");
    expect(back.validation.required_label_match.get("Bug")).toBe("any");
  });
});
