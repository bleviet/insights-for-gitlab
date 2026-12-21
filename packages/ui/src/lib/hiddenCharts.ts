import { useState } from "react";
import type { PanelId } from "./usePanelNav";

const STORAGE_KEY = "insights_hidden_charts";

/** The dashboard charts in screen order, with the names the Settings menu lists. */
export const CHART_CHOICES: ReadonlyArray<{ id: PanelId; name: string }> = [
  { id: "releases", name: "Releases" },
  { id: "mix", name: "Open Mix" },
  { id: "workflow", name: "Workflow State" },
  { id: "velocity", name: "Daily New vs. Closed" },
  { id: "quality", name: "Issue Quality Signals" },
  { id: "unscheduled", name: "Unscheduled Milestones" },
];

/** The charts of the strip or rail beside the list; with all of them hidden the charts count as collapsed. */
export const STRIP_CHARTS: readonly PanelId[] = ["mix", "workflow", "velocity", "quality"];

/** The charts the user has hidden, else none; ids that are not a chart are dropped. */
export function readHiddenCharts(): PanelId[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return CHART_CHOICES.map((c) => c.id).filter((id) => parsed.includes(id));
  } catch {
    return [];
  }
}

/** The hidden charts and a toggle that hides or shows one, saved in the browser. */
export function useHiddenCharts(): [PanelId[], (id: PanelId) => void] {
  const [hidden, setHidden] = useState<PanelId[]>(readHiddenCharts);
  const toggle = (id: PanelId) => {
    const next = hidden.includes(id) ? hidden.filter((c) => c !== id) : [...hidden, id];
    setHidden(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage restriction
    }
  };
  return [hidden, toggle];
}
