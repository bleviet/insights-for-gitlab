# How to work from the keyboard

For: people who prefer the keyboard to the mouse, especially Vim users.

This solves: going through issues, charts and the issue drawer without the
mouse.

It works the same in the browser, the VS Code extension and the desktop app.
Press `?` at any time for the cheat sheet. It has a tab for the list, the
drawer, the charts and the keys that work everywhere (global), opens on the one
you are in, and the arrow keys switch tabs once a tab has the focus (press
`Tab` to reach it). The complete reference is in
the [README](../../../README.md#keyboard-shortcuts).

![The cheat sheet on its List tab, with paired keys such as j / k](../../images/screenshots/hp_keys.png)

## Turn the keys on or off

The keys are on by default. **Keyboard shortcuts (vim-style)** in the cheat
sheet (`?`) and in the settings menu (the gear button in the top bar) turns them off. Keys
typed in a text field are never taken. `Ctrl+[` works as `Esc` everywhere, as
in Vim.

## The three panes

The dashboard has three panes, side by side: the charts, the issue list and
the issue drawer. The keys work in one pane at a time. A thin accent line marks
that pane once you have used a key.

- `Ctrl+h` moves one pane to the left: from the drawer to the list, from the
  list to the charts.
- `Ctrl+l` moves one pane to the right: from the charts to the list, from the
  list to the open drawer.
- A click into a pane moves the keys there too.

In VS Code, `Ctrl+H` and `Ctrl+L` can be reserved by the editor in some setups.
Check them before you rely on them there.

## Go through the list

1. Press `j` to show the cursor on the first issue. `j` and `k` move it,
   `gg` and `G` go to the first and last issue, `]` and `[` change the page.
2. Press `Enter` (or `Space`, or `o`) to open the issue under the cursor in
   the drawer. The keys stay in the list, so `j` and `k` keep moving the cursor
   while the drawer shows the opened issue.
3. Press `Enter` again on another row to show that issue instead. `Enter` or
   `Space` on the row that is already open closes the drawer.

Opening an issue also marks it as covered for today. See [Walk through issues
in a standup](run-a-standup.md).

## Go through the merge requests and the to-dos

`g m` shows My merge requests, `g d` My to-dos and `g i` the issues, as the
account menu and the switch at the start of their toolbars do (the issue list
has no switch). From the drawer or a chart panel they
also move the keys to the list. Both lists have the same cursor and the
same keys as the issue list:

- `j` and `k` (or the arrows), `gg` and `G`, `Ctrl+d` and `Ctrl+u` (or `PgDn`
  and `PgUp`) move the cursor. The arrows, `Space` and the page keys keep
  scrolling the page until a key has shown the cursor. `j` and `k` stop at the
  ends of a page; `]` and `[` turn it and put the cursor on the first row.
- `Esc` hides the cursor. `0` and leaving a chart panel bring it back.
- `/` focuses the search box. `Esc` leaves it; `Enter` leaves it and puts the
  cursor on the first row.
- `Enter`, `o` or `Space` open the row like a click on its title: a to-do for
  an issue of the dashboard opens the drawer, anything else opens in GitLab.
  A failure to open it shows as a message at the bottom.
- `M` turns Mine on or off in the issues (the Assignee filter). When your user
  is not known it opens the account menu with the connect form, and applies
  Mine once you are connected. It does nothing in My merge requests and My
  to-dos, which always show your own.
- `D` marks the to-do under the cursor as done, and moves the cursor to the
  next row (else the previous one). It is a capital letter so that a slow
  `g d` cannot mark a to-do as done, and holding it down marks only one. Without
  a cursor, a message asks you to select a to-do first. After `D` the focus is
  never on a **Mark as done** button, so the next `Enter` cannot mark another
  one.

## Jump to an issue

Press `s` in the list to jump to an issue by what you remember of it, in the
way of flash.nvim and EasyMotion. The "Jump to" prompt appears at the bottom of
the list.

1. Type part of a title, a reference such as `#42`, or an assignee. The count
   shows how many issues of the whole filtered list match, also on other pages
   and board columns.
2. The matches are highlighted, and each one you can see (not scrolled out of
   view or under the prompt) gets a letter. Press that
   letter to move the cursor to the issue. A letter that would continue your
   text into another match is never used as a label; it is added to the text.
3. Or press `Enter` to go to the first match at or after the cursor (it wraps
   around and turns the page when needed). With no match the prompt stays open;
   on an empty text `Enter` closes it. `Esc` closes the prompt without moving,
   and so does clicking elsewhere.

A jump only moves the cursor: it does not open the drawer or mark the issue as
covered. After a jump, `n` and `N` go to the next and previous match of the same
text.

## Use the charts

Press a number from `1` to `6` to jump to a chart panel, for example `3` for
Workflow state; the number is shown in the panel title. `Ctrl+h` from the list
goes to the panel you used last. In a panel:

- `j` `k` `h` `l` (or the arrow keys) move over its items.
- `Space` turns the item's filter on or off and stays in the panel.
- `Enter` applies the filter and goes back to the list.
- `Esc` or `0` goes back to the list.

## Work in the drawer

Press `Ctrl+l` to move the keys into the drawer. There:

- `j` and `k` scroll the issue.
- `J` and `K` open the next and previous issue of the list.
- `a`, `l`, `m`, `d`, `e` and `r` edit the assignees, labels, milestone and due
  date, edit the description, and write a comment. `Esc` cancels an editor.
- The sections are numbered: `1` Description, `2` Child items, `3` Linked
  items, `4` Development, `5` Activity. A number enters the section, `j` and `k`
  move over its items, `Enter` opens the item, `Esc` leaves the section.
- `/` searches the text of the issue; `n` and `N` go to the next and previous
  match.
- `H` and `L` go back and forward between issues you opened in the drawer.
- `yy` copies the reference (`group/project#12`), `yu` the link, and `gx` opens
  the issue in GitLab.
- `<`, `>` and `=` make the drawer narrower, wider, or the default width.
- `z` maximizes the drawer to the full window; `z` again restores its width.
- `Esc` or `Space` closes the drawer and moves the keys back to the list.

## Other keys

| Keys | Action |
|---|---|
| `/`, `@`, `~`, `%` | Focus the search box of the list (`/` in every list), or start the issue search with an assignee, label or milestone |
| `x` `X` | Remove the last filter chip; remove all filter chips. In My merge requests and My to-dos both clear the search |
| `f` | Show open, closed or all issues (cycles). `S` still works |
| `C` | Open the **Columns** picker of the table (in the board a message says the columns are in the table view). In the picker `j` `k` or the arrow keys move between the columns, `Space` shows or hides one, `Esc` closes it |
| `c` | New issue |
| `b` | Remind me about the issue: opens the reminder dialog for the cursor issue (the issue the drawer shows, with the keys in the drawer pane) |
| `gt` `gb` `gc` | Table view, board view, charts on or off |
| `gs` | Focus the scope bar in the top bar |
| `gi` `gm` `gd` | Show the issues, My merge requests or My to-dos |
| `M` `D` | Mine on or off (the account menu when the user is not known); mark the to-do under the cursor as done (to-dos only) |
| `v` `V` `R` `u` | Mark the issue as covered; cycle the covered filter; reset today's marks; undo the reset |
