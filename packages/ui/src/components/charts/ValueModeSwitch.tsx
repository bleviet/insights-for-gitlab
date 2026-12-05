import type { ValueMode } from "../../lib/types";

interface ValueModeSwitchProps {
  /** The chart's name, for the accessible group label ("Values: Open mix"). */
  chart: string;
  mode: ValueMode;
  onChange: (mode: ValueMode) => void;
}

/** The small # / % switch in a chart panel's header. */
export function ValueModeSwitch({ chart, mode, onChange }: ValueModeSwitchProps) {
  return (
    <div className="insights-segmented compact" role="group" aria-label={`Values: ${chart}`}>
      <button
        type="button"
        aria-pressed={mode === "count"}
        aria-label="Show counts"
        title="Show counts"
        onClick={() => onChange("count")}
      >
        #
      </button>
      <button
        type="button"
        aria-pressed={mode === "percent"}
        aria-label="Show percentages"
        title="Show percentages"
        onClick={() => onChange("percent")}
      >
        %
      </button>
    </div>
  );
}
