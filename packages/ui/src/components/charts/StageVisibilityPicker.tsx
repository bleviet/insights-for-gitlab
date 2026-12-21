import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Eye, EyeOff } from "lucide-react";
import { placePopover } from "../ColumnPicker";

interface StageVisibilityPickerProps {
  stages: string[];
  hidden: string[];
  onToggle: (stage: string) => void;
}

const POPOVER_WIDTH = 240;

/** The eye button in the Workflow State header: a popover that hides or shows single workflow states. */
export function StageVisibilityPicker({ stages, hidden, onToggle }: StageVisibilityPickerProps) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<CSSProperties>({});
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const hiddenCount = stages.filter((s) => hidden.includes(s)).length;
  const label = `Show or hide workflow states${hiddenCount > 0 ? `, ${hiddenCount} hidden` : ""}`;

  useEffect(() => {
    if (!open) return;
    const place = () => {
      if (triggerRef.current) setPlacement(placePopover(triggerRef.current, POPOVER_WIDTH));
    };
    const onPointerDown = (e: PointerEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = (e: Event) => {
      if (!(e.target instanceof Node && anchorRef.current?.contains(e.target))) place();
    };
    place();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  return (
    <div ref={anchorRef} className="column-picker-anchor">
      <button
        ref={triggerRef}
        type="button"
        className={`insights-icon-btn insights-toggle-btn${open ? " active" : ""}`}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        {hiddenCount > 0 ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
        {hiddenCount > 0 && (
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.65rem" }}>{hiddenCount}</span>
        )}
      </button>

      {open && (
        <div
          className="scope-popover column-picker-popover"
          role="dialog"
          aria-label="Workflow states"
          style={placement}
        >
          <div className="scope-popover-head">
            <span className="insights-panel-title">Workflow states</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem", overflowY: "auto" }}>
            {stages.map((stage) => {
              const visible = !hidden.includes(stage);
              const name = `${visible ? "Hide" : "Show"} ${stage}`;
              const Icon = visible ? Eye : EyeOff;
              return (
                <button
                  key={stage}
                  type="button"
                  aria-pressed={visible}
                  aria-label={name}
                  title={name}
                  onClick={() => onToggle(stage)}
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
                  <span>{stage}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
