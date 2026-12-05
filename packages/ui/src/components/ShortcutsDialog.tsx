import { Fragment, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { X } from "lucide-react";
import { CHEAT_SHEET_TABS, cheatSheetRows, type CheatSheetTab } from "../lib/keymap";

interface ShortcutsDialogProps {
  /** The tab that opens first: the one of the key context the dialog was opened from. */
  initialTab: CheatSheetTab;
  enabled: boolean;
  onChangeEnabled: (enabled: boolean) => void;
  onClose: () => void;
}

const FOCUSABLE = 'button:not([tabindex="-1"]), input, [href], [tabindex]:not([tabindex="-1"])';

/** The cheat sheet: the bindings by group on a tab per context, and the switch that turns the single-key shortcuts off. */
export function ShortcutsDialog({ initialTab, enabled, onChangeEnabled, onClose }: ShortcutsDialogProps) {
  const [tab, setTab] = useState<CheatSheetTab>(initialTab);
  const idBase = useId();
  const tabRefs = useRef<Map<CheatSheetTab, HTMLButtonElement>>(new Map());
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  const selectTab = (target: number, focusTab: boolean) => {
    const next = CHEAT_SHEET_TABS[target];
    if (!next) return;
    setTab(next);
    if (focusTab) tabRefs.current.get(next)?.focus();
  };

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    selectTab(event.key === "Home" ? 0 : CHEAT_SHEET_TABS.length - 1, true);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "?") {
      // Marked as handled so the window listener of the keymap does not toggle it open again.
      event.preventDefault();
      onClose();
      return;
    }
    if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && !event.altKey && !event.ctrlKey && !event.metaKey) {
      // From any control of the dialog; the focus moves with the selection only when it is on a tab already.
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : CHEAT_SHEET_TABS.length - 1;
      const onTab = event.target instanceof HTMLElement && event.target.getAttribute("role") === "tab";
      selectTab((CHEAT_SHEET_TABS.indexOf(tab) + step) % CHEAT_SHEET_TABS.length, onTab);
      return;
    }
    if (event.key !== "Tab") return;
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = nodes?.[0];
    const last = nodes?.[nodes.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card shortcuts-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        <div className="new-issue-head">
          <h2 id={titleId}>Keyboard shortcuts</h2>
          <button
            ref={closeRef}
            type="button"
            className="insights-icon-btn"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <label className="shortcuts-toggle">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onChangeEnabled(event.target.checked)}
          />
          <span>Keyboard shortcuts (vim-style)</span>
        </label>
        <p className="shortcuts-note">
          {enabled
            ? "Esc cancels a started sequence. Ctrl+[ works as Esc everywhere."
            : "The single-key shortcuts are off. Ctrl/Cmd+K and Esc (or Ctrl+[) still work."}
        </p>

        <div className="shortcuts-tabs" role="tablist" aria-label="Shortcuts by context">
          {CHEAT_SHEET_TABS.map((name) => (
            <button
              key={name}
              ref={(node) => {
                if (node) tabRefs.current.set(name, node);
                else tabRefs.current.delete(name);
              }}
              type="button"
              role="tab"
              id={`${idBase}-tab-${name}`}
              aria-selected={tab === name}
              aria-controls={`${idBase}-panel`}
              tabIndex={tab === name ? 0 : -1}
              className={`shortcuts-tab${tab === name ? " active" : ""}`}
              onClick={() => setTab(name)}
              onKeyDown={handleTabKeyDown}
            >
              {name}
            </button>
          ))}
        </div>
        {/* Every tab is laid out in the same grid cell, the others hidden, so the dialog keeps the size of the tallest. */}
        <div className="shortcuts-panels">
          {CHEAT_SHEET_TABS.map((name) => (
            <div
              key={name}
              className={`shortcuts-groups${tab === name ? "" : " is-inactive"}`}
              {...(tab === name
                ? { role: "tabpanel", id: `${idBase}-panel`, "aria-labelledby": `${idBase}-tab-${name}` }
                : { "aria-hidden": true, inert: true })}
            >
              {cheatSheetRows(name).map(({ group, rows }) => (
                <section key={group} className="shortcuts-group" aria-label={group}>
                  <h3>{group}</h3>
                  <dl>
                    {rows.map((row) => (
                      <div key={row.label} className="shortcuts-row">
                        <dt>{row.label}</dt>
                        <dd>
                          {row.parts.map((sequences, partIndex) => (
                            <Fragment key={partIndex}>
                              {partIndex > 0 && (
                                <span className="shortcuts-sep" aria-hidden="true">
                                  {row.separator}
                                </span>
                              )}
                              {sequences.map((sequence) => (
                                <span key={sequence.join(" ")} className="shortcuts-keys">
                                  {sequence.map((key, index) => (
                                    <kbd key={index} className="kbd">
                                      {key}
                                    </kbd>
                                  ))}
                                </span>
                              ))}
                            </Fragment>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          ))}
        </div>
        <p className="shortcuts-note">
          PgDn and PgUp page the list where VS Code reserves Ctrl+D. Ctrl/Cmd+K also focuses the
          search.
        </p>
      </div>
    </div>
  );
}
