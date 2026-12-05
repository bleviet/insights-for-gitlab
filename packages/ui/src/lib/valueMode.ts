import { useState } from "react";
import type { ValueMode } from "./types";

/** The charts that can show their numbers as counts or as shares; each keeps its own choice. */
export type ValueChartId = "open_mix" | "workflow_state" | "quality_signals";

/** The key of the single switch the top bar used to have; it seeds a chart that has no choice of its own yet. */
const LEGACY_STORAGE_KEY = "insights_value_mode";

const storageKey = (chart: ValueChartId): string => `${LEGACY_STORAGE_KEY}:${chart}`;

function parseValueMode(value: string | null): ValueMode | null {
  return value === "count" || value === "percent" ? value : null;
}

/** The chart's saved mode, else the old global one, else counts. */
export function readValueMode(chart: ValueChartId): ValueMode {
  try {
    return (
      parseValueMode(localStorage.getItem(storageKey(chart))) ??
      parseValueMode(localStorage.getItem(LEGACY_STORAGE_KEY)) ??
      "count"
    );
  } catch {
    return "count";
  }
}

/** A chart's counts-or-percent mode, saved under its own key when the user changes it. */
export function useValueMode(chart: ValueChartId): [ValueMode, (mode: ValueMode) => void] {
  const [mode, setMode] = useState<ValueMode>(() => readValueMode(chart));
  const change = (next: ValueMode) => {
    setMode(next);
    try {
      localStorage.setItem(storageKey(chart), next);
    } catch {
      // ignore storage restriction
    }
  };
  return [mode, change];
}
