import { useState } from "react";

const STORAGE_KEY = "insights_hidden_stages";

/** The workflow stages the user has hidden in the Workflow State chart, else none. */
export function readHiddenStages(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) && parsed.every((s) => typeof s === "string") ? parsed : [];
  } catch {
    return [];
  }
}

/** The hidden workflow stages and a toggle that hides or shows one, saved in the browser. */
export function useHiddenStages(): [string[], (stage: string) => void] {
  const [hidden, setHidden] = useState<string[]>(readHiddenStages);
  const toggle = (stage: string) => {
    const next = hidden.includes(stage) ? hidden.filter((s) => s !== stage) : [...hidden, stage];
    setHidden(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage restriction
    }
  };
  return [hidden, toggle];
}
