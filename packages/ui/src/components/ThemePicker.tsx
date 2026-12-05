import { Check, Moon, Sun, X } from "lucide-react";
import { UI_THEMES, type UiThemeId } from "../lib/uiThemes";
import type { ThemeMode } from "../lib/types";

interface ThemePickerProps {
  mode: ThemeMode;
  colorTheme: UiThemeId;
  onChangeMode: (mode: ThemeMode) => void;
  onChangeColorTheme: (themeId: UiThemeId) => void;
  onClose: () => void;
}

/** The appearance panel: color mode and color theme. The settings menu shows it in its popover. */
export function ThemePicker({
  mode,
  colorTheme,
  onChangeMode,
  onChangeColorTheme,
  onClose,
}: ThemePickerProps) {
  return (
    <div className="theme-picker-panel" role="dialog" aria-label="Appearance and color themes">
      <div className="scope-popover-head">
        <span className="insights-panel-title">Appearance</span>
        <div className="insights-segmented compact" role="group" aria-label="Color mode">
          <button type="button" aria-pressed={mode === "dark"} onClick={() => onChangeMode("dark")}>
            <Moon size={11} aria-hidden="true" />
            <span>Dark</span>
          </button>
          <button type="button" aria-pressed={mode === "light"} onClick={() => onChangeMode("light")}>
            <Sun size={11} aria-hidden="true" />
            <span>Light</span>
          </button>
        </div>
        <button
          type="button"
          className="insights-icon-btn rule-popover-close"
          aria-label="Close appearance"
          onClick={onClose}
        >
          <X size={12} />
        </button>
      </div>

      <div className="theme-picker-grid" role="group" aria-label="Color themes">
        {UI_THEMES.map((item) => {
          const preview = item.preview[mode];
          const isSelected = item.id === colorTheme;
          const sub = mode === "dark" ? item.darkLabel : item.lightLabel;
          return (
            <button
              key={item.id}
              type="button"
              className={`theme-choice-card${isSelected ? " active" : ""}`}
              aria-pressed={isSelected}
              style={{
                background: preview.bg,
                color: preview.text,
                borderColor: isSelected ? preview.accent : undefined,
              }}
              onClick={() => onChangeColorTheme(item.id)}
            >
              <div
                className="theme-choice-surface"
                style={{ background: preview.card }}
              >
                <div className="theme-choice-head">
                  <span className="theme-choice-name" style={{ color: preview.text }}>
                    {item.name}
                  </span>
                  {isSelected && (
                    <span
                      className="theme-choice-check"
                      style={{ background: preview.accent, color: preview.bg }}
                      aria-hidden="true"
                    >
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="theme-choice-variant">{sub}</span>
                <div className="theme-choice-swatches" aria-hidden="true">
                  {preview.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="theme-choice-swatch"
                      style={{ background: hex }}
                    />
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <p className="theme-picker-note">
        Saved in your browser only — does not affect other users.
      </p>
    </div>
  );
}
