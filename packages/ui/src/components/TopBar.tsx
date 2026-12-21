import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Plus } from "lucide-react";
import { IS_DEMO } from "../lib/api";
import { assetUrl } from "../lib/assetUrl";
import { shouldWrapTopBar } from "../lib/topBarWrap";
import { useHeightVar } from "../lib/useHeightVar";
import type { PanelId } from "../lib/usePanelNav";
import type { InsightsHost } from "../lib/host";
import type { UiThemeId } from "../lib/uiThemes";
import type { ProcessingError, SyncStatus, ThemeMode } from "../lib/types";
import { ProfileSwitcher } from "./ProfileSwitcher";
import { SyncFreshnessPill } from "./SyncFreshnessPill";
import { SettingsMenu } from "./SettingsMenu";

/** Viewport width (px) up to which the bar always uses its two-row layout. */
const NARROW_VIEWPORT_PX = 640;

const isNarrowViewport = (): boolean =>
  typeof window !== "undefined" && window.innerWidth <= NARROW_VIEWPORT_PX;

interface TopBarProps {
  theme: ThemeMode;
  colorTheme: UiThemeId;
  isAdmin: boolean;
  editMode: boolean;
  unlockPopoverOpen: boolean;
  scopeBar?: ReactNode;
  /** The account menu, last in the bar; not part of the static demo. */
  accountMenu?: ReactNode;
  host?: InsightsHost | null;
  syncStatus?: SyncStatus;
  processingErrors?: ProcessingError[];
  version?: string;
  refreshing: boolean;
  onRefreshData: () => void;
  onChangeTheme: (mode: ThemeMode) => void;
  onChangeColorTheme: (themeId: UiThemeId) => void;
  onOpenAdmin: () => void;
  onNewIssue: () => void;
  shortcutsEnabled?: boolean;
  onChangeShortcuts?: (enabled: boolean) => void;
  onShowShortcuts?: () => void;
  hiddenCharts?: readonly PanelId[];
  onToggleChart?: (id: PanelId) => void;
  onToggleEditMode: () => void;
  onCloseUnlockPopover: () => void;
  onLogin: (password: string) => Promise<void>;
  onUnlocked: () => void;
  onProfileSwitched?: () => void;
  /** How many reminders exist and how many are due; the bell is shown only when there is one. */
  reminderCount?: number;
  dueReminderCount?: number;
  remindersOnly?: boolean;
  onToggleReminders?: () => void;
}

export function TopBar({
  theme,
  colorTheme,
  isAdmin,
  editMode,
  unlockPopoverOpen,
  scopeBar,
  accountMenu,
  host,
  syncStatus,
  processingErrors,
  version,
  refreshing,
  onRefreshData,
  onChangeTheme,
  onChangeColorTheme,
  onOpenAdmin,
  onNewIssue,
  shortcutsEnabled,
  onChangeShortcuts,
  onShowShortcuts,
  hiddenCharts,
  onToggleChart,
  onToggleEditMode,
  onCloseUnlockPopover,
  onLogin,
  onUnlocked,
  onProfileSwitched,
  reminderCount = 0,
  dueReminderCount = 0,
  remindersOnly = false,
  onToggleReminders,
}: TopBarProps) {
  const barRef = useRef<HTMLElement | null>(null);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const centerRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const [wrapped, setWrapped] = useState(isNarrowViewport);

  // The bar wraps to several rows on narrow windows; the issue drawer starts below
  // whatever height it actually has.
  useHeightVar(barRef, "--topbar-height");

  // Wrap whenever the single-row content does not fit (long scope search, large root
  // font), not only below a viewport width: media queries cannot see the root font size.
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const measure = () => {
      const left = leftRef.current;
      const right = rightRef.current;
      if (isNarrowViewport() || !left || !right) {
        setWrapped(isNarrowViewport());
        return;
      }
      // Measure the one-row layout at the narrowest the scope box gets (it grows into free width
      // otherwise); the classes are restored before anything is painted.
      const wasWrapped = bar.classList.contains("is-wrapped");
      bar.classList.remove("is-wrapped");
      bar.classList.add("is-measuring");
      const style = getComputedStyle(bar);
      const gap = parseFloat(style.columnGap) || 0;
      const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      const content = centerRef.current?.firstElementChild;
      const centerWidth = content instanceof HTMLElement ? content.offsetWidth : 0;
      const required =
        left.offsetWidth + right.offsetWidth + centerWidth + (content ? 2 : 1) * gap + padding;
      const available = bar.clientWidth;
      bar.classList.remove("is-measuring");
      if (wasWrapped) bar.classList.add("is-wrapped");
      setWrapped(shouldWrapTopBar(required, available, wasWrapped));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    [bar, leftRef.current, rightRef.current, centerRef.current?.firstElementChild].forEach(
      (element) => element && observer.observe(element),
    );
    let active = true;
    void document.fonts?.ready.then(() => active && measure());
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [scopeBar]);

  return (
    <header ref={barRef} className={`insights-topbar${wrapped ? " is-wrapped" : ""}`}>
      <div ref={leftRef} className="insights-topbar-left">
        <div className="insights-brand">
          <img
            src={assetUrl("static/logo.svg")}
            alt=""
            width={28}
            height={28}
            style={{ borderRadius: "7px", display: "block" }}
          />
          <span className="insights-brand-title">
            Insights <span className="insights-brand-accent">for GitLab</span>
          </span>
        </div>
        {host && <ProfileSwitcher host={host} onSwitched={() => onProfileSwitched?.()} />}
      </div>

      {scopeBar && <div ref={centerRef} className="insights-topbar-center">{scopeBar}</div>}

      <div ref={rightRef} className="insights-topbar-right">
        {IS_DEMO && (
          <a
            className="insights-icon-btn"
            href="https://github.com/bleviet/insights-for-gitlab#quick-start-synthetic-demo"
            target="_blank"
            rel="noopener noreferrer"
            title="Run Insights for GitLab locally with synthetic data"
          >
            Demo · synthetic data
          </a>
        )}

        {!IS_DEMO && (
          <button
            type="button"
            className="insights-icon-btn"
            onClick={onNewIssue}
            title="Create an issue in GitLab"
          >
            <Plus size={14} aria-hidden="true" />
            <span>New issue</span>
          </button>
        )}

        {!IS_DEMO && syncStatus && (
          <SyncFreshnessPill
            syncStatus={syncStatus}
            processingErrors={processingErrors}
            version={version}
            refreshing={refreshing}
            isAdmin={isAdmin}
            onRefreshData={onRefreshData}
            onOpenAdmin={onOpenAdmin}
          />
        )}

        {reminderCount > 0 && (
          <button
            type="button"
            className="insights-icon-btn insights-toggle-btn topbar-reminders-btn"
            aria-pressed={remindersOnly}
            aria-label={dueReminderCount > 0 ? `Reminders, ${dueReminderCount} due` : `Reminders, ${reminderCount} set`}
            title={remindersOnly ? "Show all issues" : "Show only issues with a reminder"}
            onClick={onToggleReminders}
          >
            <Bell size={14} aria-hidden="true" />
            {/* Due reminders stand out; otherwise a neutral count of all reminders. */}
            <span className={`topbar-reminders-count${dueReminderCount > 0 ? " topbar-reminders-count-due" : ""}`}>
              {dueReminderCount > 0 ? dueReminderCount : reminderCount}
            </span>
          </button>
        )}

        {!IS_DEMO && editMode && (
          <div className="topbar-edit-chip" role="group" aria-label="Editing rules">
            <span>Editing rules</span>
            <button type="button" onClick={onToggleEditMode} title="Lock rules">
              Lock
            </button>
          </div>
        )}

        <SettingsMenu
          theme={theme}
          colorTheme={colorTheme}
          isAdmin={isAdmin}
          editMode={editMode}
          unlockPopoverOpen={unlockPopoverOpen}
          shortcutsEnabled={shortcutsEnabled}
          onChangeTheme={onChangeTheme}
          onChangeColorTheme={onChangeColorTheme}
          onChangeShortcuts={onChangeShortcuts}
          onShowShortcuts={onShowShortcuts}
          hiddenCharts={hiddenCharts}
          onToggleChart={onToggleChart}
          onOpenAdmin={onOpenAdmin}
          onToggleEditMode={onToggleEditMode}
          onCloseUnlockPopover={onCloseUnlockPopover}
          onLogin={onLogin}
          onUnlocked={onUnlocked}
        />

        {!IS_DEMO && accountMenu}
      </div>
    </header>
  );
}
