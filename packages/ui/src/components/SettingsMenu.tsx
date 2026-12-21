import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import { ChevronLeft, Eye, EyeOff, Settings, Shield, X } from "lucide-react";
import { IS_DEMO } from "../lib/api";
import { CHART_CHOICES } from "../lib/hiddenCharts";
import type { PanelId } from "../lib/usePanelNav";
import type { ThemeMode } from "../lib/types";
import { getUiTheme, type UiThemeId } from "../lib/uiThemes";
import { ThemePicker } from "./ThemePicker";
import { UnlockForm } from "./settings/UnlockForm";

type View = "menu" | "appearance" | "charts";

/** The menu item that opens a view, so the menu returning from it focuses that item. */
const VIEW_ITEM: Record<View, string | null> = {
  menu: null,
  appearance: "[data-appearance-item]",
  charts: "[data-charts-item]",
};

interface SettingsMenuProps {
  theme: ThemeMode;
  colorTheme: UiThemeId;
  isAdmin: boolean;
  editMode: boolean;
  unlockPopoverOpen: boolean;
  shortcutsEnabled?: boolean;
  hiddenCharts?: readonly PanelId[];
  onToggleChart?: (id: PanelId) => void;
  onChangeTheme: (mode: ThemeMode) => void;
  onChangeColorTheme: (themeId: UiThemeId) => void;
  onChangeShortcuts?: (enabled: boolean) => void;
  onShowShortcuts?: () => void;
  onOpenAdmin: () => void;
  onToggleEditMode: () => void;
  onCloseUnlockPopover: () => void;
  onLogin: (password: string) => Promise<void>;
  onUnlocked: () => void;
}

/**
 * The gear button of the top bar: a menu with the appearance panel, the keyboard-shortcut settings and, outside
 * the static demo, rule editing and the admin operations. The password form that unlocks rule editing opens
 * under the gear as well.
 */
export function SettingsMenu({
  theme,
  colorTheme,
  isAdmin,
  editMode,
  unlockPopoverOpen,
  shortcutsEnabled = true,
  hiddenCharts = [],
  onToggleChart,
  onChangeTheme,
  onChangeColorTheme,
  onChangeShortcuts,
  onShowShortcuts,
  onOpenAdmin,
  onToggleEditMode,
  onCloseUnlockPopover,
  onLogin,
  onUnlocked,
}: SettingsMenuProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  /** The view of the last effect: the menu returning from a panel focuses the item that opened it. */
  const lastView = useRef<View>("menu");

  useEffect(() => {
    if (!open) return;
    if (view === "appearance") {
      anchorRef.current?.querySelector<HTMLElement>(".theme-picker-panel button")?.focus();
      return;
    }
    if (view === "charts") {
      anchorRef.current?.querySelector<HTMLElement>(".charts-panel [aria-pressed]")?.focus();
      return;
    }
    const returnItem = VIEW_ITEM[lastView.current];
    const target = returnItem
      ? menuRef.current?.querySelector<HTMLElement>(returnItem)
      : menuRef.current?.querySelector<HTMLElement>('[role^="menuitem"]');
    target?.focus();
  }, [open, view]);

  useEffect(() => {
    lastView.current = view;
  }, [view]);

  // Only a press outside closes it; Escape and the focus leaving it are handled below.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !anchorRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!unlockPopoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) onCloseUnlockPopover();
    };
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onCloseUnlockPopover();
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [unlockPopoverOpen, onCloseUnlockPopover]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };
  const openMenu = () => {
    lastView.current = "menu";
    setView("menu");
    setOpen(true);
  };
  /** Closes the menu, then does what the item stands for. */
  const choose = (action: () => void) => {
    close();
    action();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open) return;
    e.preventDefault();
    // A panel goes back to the menu, which is where it came from.
    if (view !== "menu") setView("menu");
    else close();
  };
  // The focus moving to another element outside closes it; a blur without a target does not.
  const onBlur = (e: FocusEvent) => {
    if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const entries = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
    const at = entries.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (e.key === "ArrowDown") next = (at + 1) % entries.length;
    else if (e.key === "ArrowUp") next = (at - 1 + entries.length) % entries.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = entries.length - 1;
    if (next === null) return;
    e.preventDefault();
    entries[next]?.focus();
  };

  const current = getUiTheme(colorTheme);

  return (
    <div ref={anchorRef} className="settings-anchor" onKeyDown={onKeyDown} onBlur={onBlur}>
      <button
        ref={triggerRef}
        type="button"
        className={`insights-icon-btn insights-toggle-btn settings-btn${open ? " active" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open || unlockPopoverOpen}
        aria-label="Settings"
        title="Settings"
        onClick={() => {
          if (unlockPopoverOpen) onCloseUnlockPopover();
          if (open) close();
          else openMenu();
        }}
      >
        <Settings size={15} aria-hidden="true" />
      </button>

      {open && view === "appearance" && (
        <div className="scope-popover theme-picker-popover">
          <ThemePicker
            mode={theme}
            colorTheme={colorTheme}
            onChangeMode={onChangeTheme}
            onChangeColorTheme={onChangeColorTheme}
            onClose={() => setView("menu")}
          />
        </div>
      )}

      {open && view === "charts" && (
        <div className="scope-popover theme-picker-popover">
          <div className="charts-panel" role="dialog" aria-label="Charts">
            <div className="scope-popover-head">
              <span className="insights-panel-title">Charts</span>
              <button
                type="button"
                className="insights-icon-btn rule-popover-close"
                aria-label="Back"
                onClick={() => setView("menu")}
              >
                <ChevronLeft size={12} aria-hidden="true" />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem" }}>
              {CHART_CHOICES.map(({ id, name }) => {
                const visible = !hiddenCharts.includes(id);
                const label = `${visible ? "Hide" : "Show"} ${name}`;
                const Icon = visible ? Eye : EyeOff;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={visible}
                    aria-label={label}
                    title={label}
                    onClick={() => onToggleChart?.(id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      border: "none",
                      background: "transparent",
                      padding: "0.25rem 0.2rem",
                      fontSize: "0.78rem",
                      textAlign: "left",
                      color: visible ? "var(--text)" : "var(--muted)",
                      textDecoration: visible ? "none" : "line-through",
                      cursor: "pointer",
                    }}
                  >
                    <Icon size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {open && view === "menu" && (
        <div className="scope-popover settings-popover">
          <div ref={menuRef} className="account-menu" role="menu" aria-label="Settings" onKeyDown={onMenuKeyDown}>
            <button
              type="button"
              role="menuitem"
              className="account-item"
              aria-haspopup="dialog"
              data-appearance-item=""
              onClick={() => setView("appearance")}
            >
              <span>Appearance…</span>
              <span className="settings-item-hint" aria-hidden="true">
                <span
                  className="theme-picker-dot"
                  style={{
                    background: current.preview[theme].accent,
                    borderColor: current.preview[theme].bg,
                  }}
                />
                {current.name}
              </span>
            </button>
            {onToggleChart && (
              <button
                type="button"
                role="menuitem"
                className="account-item"
                aria-haspopup="dialog"
                data-charts-item=""
                onClick={() => setView("charts")}
              >
                <span>Charts…</span>
                <span className="settings-item-hint" aria-hidden="true">
                  {hiddenCharts.length > 0 ? `${hiddenCharts.length} hidden` : "All shown"}
                </span>
              </button>
            )}
            {onChangeShortcuts && (
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={shortcutsEnabled}
                className="account-item"
                onClick={() => onChangeShortcuts(!shortcutsEnabled)}
              >
                <span>Keyboard shortcuts (vim-style)</span>
                <span className="settings-item-hint" aria-hidden="true">
                  {shortcutsEnabled ? "On" : "Off"}
                </span>
              </button>
            )}
            {onChangeShortcuts && onShowShortcuts && (
              <button
                type="button"
                role="menuitem"
                className="account-item"
                onClick={() => choose(onShowShortcuts)}
              >
                <span>Keyboard shortcuts</span>
                {shortcutsEnabled && (
                  <kbd className="kbd" aria-hidden="true">
                    ?
                  </kbd>
                )}
              </button>
            )}
            {!IS_DEMO && (
              <>
                <div className="account-separator" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  className="account-item"
                  onClick={() => choose(onToggleEditMode)}
                >
                  {editMode ? "Lock rules" : "Edit rules"}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="account-item"
                  onClick={() => choose(onOpenAdmin)}
                >
                  <span>Admin operations</span>
                  <span className="settings-item-hint">
                    {isAdmin && <span>Signed in</span>}
                    <Shield size={13} color={isAdmin ? "var(--accent)" : undefined} aria-hidden="true" />
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {!IS_DEMO && unlockPopoverOpen && (
        <div
          className="scope-popover topbar-unlock-popover"
          role="dialog"
          aria-label="Unlock rule editing"
        >
          <div className="scope-popover-head">
            <span className="insights-panel-title">Unlock Editing</span>
            <button
              type="button"
              className="insights-icon-btn rule-popover-close"
              aria-label="Close"
              onClick={() => {
                onCloseUnlockPopover();
                triggerRef.current?.focus();
              }}
            >
              <X size={12} />
            </button>
          </div>
          <p className="settings-hint">Enter the admin password to edit rules directly on the dashboard.</p>
          <UnlockForm onLogin={onLogin} onDone={onUnlocked} />
        </div>
      )}
    </div>
  );
}
