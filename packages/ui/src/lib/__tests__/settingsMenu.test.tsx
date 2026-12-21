import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TopBar } from "../../components/TopBar";

const demo = vi.hoisted(() => ({ on: false }));

vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  get IS_DEMO() {
    return demo.on;
  },
  fetchSyncSchedulerStatus: async () => ({ enabled: false, running: false }),
}));

function props(extra: Partial<Parameters<typeof TopBar>[0]> = {}): Parameters<typeof TopBar>[0] {
  return {
    theme: "dark",
    colorTheme: "bahonavi",
    isAdmin: false,
    editMode: false,
    unlockPopoverOpen: false,
    refreshing: false,
    onRefreshData: vi.fn(),
    onChangeTheme: vi.fn(),
    onChangeColorTheme: vi.fn(),
    onOpenAdmin: vi.fn(),
    onNewIssue: vi.fn(),
    shortcutsEnabled: true,
    onChangeShortcuts: vi.fn(),
    onShowShortcuts: vi.fn(),
    onToggleEditMode: vi.fn(),
    onCloseUnlockPopover: vi.fn(),
    onLogin: vi.fn(),
    onUnlocked: vi.fn(),
    ...extra,
  };
}

const gear = () => screen.getByRole("button", { name: "Settings" });
const openMenu = () => {
  fireEvent.click(gear());
  return screen.getByRole("menu", { name: "Settings" });
};
const itemsOf = (menu: HTMLElement) => Array.from(menu.querySelectorAll<HTMLElement>('[role^="menuitem"]'));

describe("settings menu", () => {
  beforeEach(() => {
    demo.on = false;
  });

  it("is one gear button in place of the appearance, Edit and Ops buttons", () => {
    render(<TopBar {...props()} />);
    expect(gear()).toHaveAttribute("aria-haspopup", "menu");
    expect(gear()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /^Appearance/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Unlock rules to edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open admin operations" })).toBeNull();
    expect(screen.queryByText("Ops")).toBeNull();
    expect(screen.queryByRole("group", { name: "Show numbers as" })).toBeNull();
  });

  it("lists appearance, the shortcut items, then rule editing and admin operations", () => {
    render(<TopBar {...props()} />);
    const menu = openMenu();
    expect(gear()).toHaveAttribute("aria-expanded", "true");
    expect(itemsOf(menu).map((item) => item.textContent)).toEqual([
      "Appearance…Bahonavi Insights",
      "Keyboard shortcuts (vim-style)On",
      "Keyboard shortcuts?",
      "Edit rules",
      "Admin operations",
    ]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Keyboard shortcuts" })).toBeInTheDocument();
  });

  it("offers Lock rules instead of Edit rules while rules are unlocked", () => {
    const onToggleEditMode = vi.fn();
    render(<TopBar {...props({ editMode: true, isAdmin: true, onToggleEditMode })} />);
    const menu = openMenu();
    expect(within(menu).queryByRole("menuitem", { name: "Edit rules" })).toBeNull();
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Lock rules" }));
    expect(onToggleEditMode).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(gear()).toHaveFocus();
  });

  it("starts the unlock flow with Edit rules and shows the password form under the gear", () => {
    const onToggleEditMode = vi.fn();
    const { rerender } = render(<TopBar {...props({ onToggleEditMode })} />);
    fireEvent.click(within(openMenu()).getByRole("menuitem", { name: "Edit rules" }));
    expect(onToggleEditMode).toHaveBeenCalledTimes(1);

    const onClose = vi.fn();
    rerender(<TopBar {...props({ onToggleEditMode, unlockPopoverOpen: true, onCloseUnlockPopover: onClose })} />);
    const dialog = screen.getByRole("dialog", { name: "Unlock rule editing" });
    expect(within(dialog).getByLabelText("Admin Password")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("opens admin operations and shows who is signed in", () => {
    const onOpenAdmin = vi.fn();
    const { unmount } = render(<TopBar {...props({ onOpenAdmin })} />);
    expect(within(openMenu()).queryByText("Signed in")).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Admin operations" }));
    expect(onOpenAdmin).toHaveBeenCalledTimes(1);
    unmount();

    render(<TopBar {...props({ isAdmin: true })} />);
    expect(within(openMenu()).getByText("Signed in")).toBeInTheDocument();
  });

  it("toggles the keyboard shortcuts and opens the list", () => {
    const onChangeShortcuts = vi.fn();
    const onShowShortcuts = vi.fn();
    render(<TopBar {...props({ onChangeShortcuts, onShowShortcuts })} />);
    const menu = openMenu();
    const toggle = within(menu).getByRole("menuitemcheckbox", { name: "Keyboard shortcuts (vim-style)" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);
    expect(onChangeShortcuts).toHaveBeenCalledWith(false);
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.click(within(menu).getByRole("menuitem", { name: "Keyboard shortcuts" }));
    expect(onShowShortcuts).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(gear()).toHaveFocus();
  });

  it("has no shortcut items for a host that does not handle them, and no ? hint while they are off", () => {
    const { unmount } = render(
      <TopBar {...props({ onChangeShortcuts: undefined, onShowShortcuts: undefined })} />,
    );
    const menu = openMenu();
    expect(within(menu).queryByRole("menuitemcheckbox")).toBeNull();
    expect(within(menu).queryByRole("menuitem", { name: "Keyboard shortcuts" })).toBeNull();
    unmount();

    render(<TopBar {...props({ shortcutsEnabled: false })} />);
    const off = openMenu();
    expect(within(off).getByRole("menuitem", { name: "Keyboard shortcuts" })).not.toHaveTextContent("?");
  });

  it("keeps the rule and admin items out of the static demo", () => {
    demo.on = true;
    render(<TopBar {...props()} />);
    const menu = openMenu();
    expect(within(menu).getByRole("menuitem", { name: /^Appearance/ })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemcheckbox")).toBeInTheDocument();
    expect(within(menu).queryByRole("menuitem", { name: "Edit rules" })).toBeNull();
    expect(within(menu).queryByRole("menuitem", { name: "Admin operations" })).toBeNull();
    expect(within(menu).queryByRole("separator")).toBeNull();
  });

  it("moves with the arrow keys, Home and End and wraps", () => {
    render(<TopBar {...props()} />);
    const menu = openMenu();
    const items = itemsOf(menu);
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: "End" });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(items[items.length - 1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: "Home" });
    expect(items[0]).toHaveFocus();
  });

  it("closes with Escape and returns the focus to the gear, or on a press outside", () => {
    render(<TopBar {...props()} />);
    const menu = openMenu();
    fireEvent.keyDown(itemsOf(menu)[0]!, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(gear()).toHaveFocus();

    openMenu();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("shows the appearance panel in the same popover, with its behavior", () => {
    const onChangeTheme = vi.fn();
    const onChangeColorTheme = vi.fn();
    render(<TopBar {...props({ onChangeTheme, onChangeColorTheme })} />);
    fireEvent.click(within(openMenu()).getByRole("menuitem", { name: "Appearance…" }));

    const panel = screen.getByRole("dialog", { name: "Appearance and color themes" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(within(panel).getByRole("button", { name: /Light/ }));
    expect(onChangeTheme).toHaveBeenCalledWith("light");
    fireEvent.click(within(panel).getByRole("button", { name: /Dracula/ }));
    expect(onChangeColorTheme).toHaveBeenCalledWith("dracula");
    expect(within(panel).queryByRole("checkbox")).toBeNull();

    // Escape goes back to the menu, on the item that opened the panel; a second one closes it.
    fireEvent.keyDown(within(panel).getByRole("button", { name: "Dark" }), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Appearance and color themes" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Appearance…" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("menuitem", { name: "Appearance…" }), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("goes back from the appearance panel with its close button", () => {
    render(<TopBar {...props()} />);
    fireEvent.click(within(openMenu()).getByRole("menuitem", { name: "Appearance…" }));
    fireEvent.click(screen.getByRole("button", { name: "Close appearance" }));
    expect(screen.getByRole("menu", { name: "Settings" })).toBeInTheDocument();
  });
});

describe("charts view", () => {
  beforeEach(() => {
    demo.on = false;
  });

  const chartsItem = (menu: HTMLElement) => within(menu).getByRole("menuitem", { name: /^Charts…/ });

  it("shows how many charts are hidden", () => {
    const { rerender } = render(<TopBar {...props({ hiddenCharts: [], onToggleChart: vi.fn() })} />);
    const item = chartsItem(openMenu());
    expect(item).toHaveAttribute("aria-haspopup", "dialog");
    expect(item.textContent).toBe("Charts…All shown");
    rerender(<TopBar {...props({ hiddenCharts: ["mix", "quality"], onToggleChart: vi.fn() })} />);
    expect(chartsItem(screen.getByRole("menu", { name: "Settings" })).textContent).toBe("Charts…2 hidden");
  });

  it("has no Charts item without a toggle handler", () => {
    render(<TopBar {...props()} />);
    expect(within(openMenu()).queryByRole("menuitem", { name: /^Charts…/ })).toBeNull();
  });

  it("lists every chart, toggles one and stays open", () => {
    const onToggleChart = vi.fn();
    render(<TopBar {...props({ hiddenCharts: ["velocity"], onToggleChart })} />);
    fireEvent.click(chartsItem(openMenu()));
    const panel = screen.getByRole("dialog", { name: "Charts" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(within(panel).getAllByRole("button", { pressed: true }).length).toBe(5);
    expect(within(panel).getByRole("button", { name: "Hide Releases" })).toHaveFocus();
    fireEvent.click(within(panel).getByRole("button", { name: "Hide Open Mix" }));
    expect(onToggleChart).toHaveBeenCalledWith("mix");
    expect(within(panel).getByRole("button", { name: "Show Daily New vs. Closed" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("dialog", { name: "Charts" })).toBeInTheDocument();
  });

  it("goes back with the Back button or Escape onto the Charts item", () => {
    render(<TopBar {...props({ onToggleChart: vi.fn() })} />);
    fireEvent.click(chartsItem(openMenu()));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(chartsItem(screen.getByRole("menu", { name: "Settings" }))).toHaveFocus();

    fireEvent.click(chartsItem(screen.getByRole("menu", { name: "Settings" })));
    fireEvent.keyDown(screen.getByRole("button", { name: "Hide Releases" }), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Charts" })).toBeNull();
    expect(chartsItem(screen.getByRole("menu", { name: "Settings" }))).toHaveFocus();
  });
});

describe("editing chip", () => {
  beforeEach(() => {
    demo.on = false;
  });

  it("is absent while rules are locked", () => {
    render(<TopBar {...props()} />);
    expect(screen.queryByText("Editing rules")).toBeNull();
  });

  it("shows 'Editing rules' with a Lock button that locks through the same handler", () => {
    const onToggleEditMode = vi.fn();
    render(<TopBar {...props({ editMode: true, isAdmin: true, onToggleEditMode })} />);
    const chip = screen.getByRole("group", { name: "Editing rules" });
    expect(chip).toHaveTextContent("Editing rules");
    fireEvent.click(within(chip).getByRole("button", { name: "Lock" }));
    expect(onToggleEditMode).toHaveBeenCalledTimes(1);
  });

  it("is not part of the static demo", () => {
    demo.on = true;
    render(<TopBar {...props({ editMode: true })} />);
    expect(screen.queryByText("Editing rules")).toBeNull();
  });
});
