import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../App";
import { ApiError } from "../transport";
import {
  clearGitLabToken,
  clearGitLabWriteToken,
  getSavedGitLabWriteToken,
  GITLAB_TOKEN_STORAGE_KEY,
  GITLAB_WRITE_TOKEN_STORAGE_KEY,
  setGitLabToken,
  setGitLabWriteToken,
} from "../gitlabToken";
import { setHost, type InsightsHost } from "../host";
import { dispatchCommand } from "../vimKeys";
import type { DashboardPayload, GitLabUser } from "../types";
import { deferred, issue, mergeRequest, todo } from "./listTestData";

const fetchDashboard = vi.fn();
const fetchMe = vi.fn();
const fetchTodos = vi.fn();
const fetchGitLabUser = vi.fn();
const markTodoDone = vi.fn();
const demo = vi.hoisted(() => ({ on: false }));

vi.mock("../api", async (importOriginal) => {
  const original = await importOriginal<typeof import("../api")>();
  return {
    ...original,
    get IS_DEMO() {
      return demo.on;
    },
    fetchDashboard: () => fetchDashboard(),
    fetchAdminStatus: async () => ({ authenticated: false }),
    fetchRules: () => new Promise(() => undefined),
    fetchSyncSchedulerStatus: async () => ({ enabled: false, running: false }),
    fetchMe: () => fetchMe(),
    fetchTodos: () => fetchTodos(),
    fetchGitLabUser: (token?: string | null) => fetchGitLabUser(token),
    markTodoDone: (id: number) => markTodoDone(id),
    searchIssueTextIds: async () => ({ hits: [] }),
    fetchIssueTextSnippets: async () => ({ snippets: [] }),
  };
});

vi.mock("../../components/IssueDrawer", () => ({ IssueDrawer: () => <div data-testid="issue-drawer" /> }));
vi.mock("../../components/OverviewWorkspace", () => ({
  OverviewWorkspace: ({
    issuePanel,
    onSetChartFilter,
    onSelectMilestone,
  }: {
    issuePanel: React.ReactNode;
    onSetChartFilter: (id: string, facets: Record<string, string>) => void;
    onSelectMilestone: (title: string) => void;
  }) => (
    <div>
      <button type="button" onClick={() => onSetChartFilter("stage_bar_0", { stage: "Review" })}>
        chart: Review
      </button>
      <button type="button" onClick={() => onSelectMilestone("v1")}>
        chart: milestone
      </button>
      {issuePanel}
    </div>
  ),
}));

const me: GitLabUser = { name: "Me", username: "me", avatar_url: null, web_url: null };

const payload = {
  issues: [issue(1, { assignee: "me" }), issue(2, { assignee: "ann" })],
  merge_requests: [
    mergeRequest(10, { author: "me", issue_ids: [1] }),
    mergeRequest(11, { author: "ann", reviewers: ["bob"] }),
    mergeRequest(12, { author: "ann", assignees: ["me"] }),
    mergeRequest(13, { author: "me", state: "merged" }),
    mergeRequest(14, { author: "me", state: "closed" }),
  ],
  filter_options: { teams: ["Core"], contexts: [], milestones: ["v1"], min_date: "2026-01-01", max_date: "2026-01-31" },
  label_styles: {},
  stages: [],
  palettes: { light: {}, dark: {}, priority_order: [] },
  sync_status: { status: "ok", last_sync: "now", projects: [] },
  version: "1",
  generated_at: "2026-01-02T00:00:00Z",
} as unknown as DashboardPayload;

const switchButton = (name: string) => within(screen.getByRole("group", { name: "List" })).getByRole("button", { name });
const account = () => screen.getByRole("button", { name: /^Account:/ });
const knownUser = () => waitFor(() => expect(account()).toHaveAttribute("aria-label", "Account: @me"));
const mineIssues = () => screen.queryByRole("button", { name: /Assignee: me/ });
const pressM = () => act(() => void dispatchCommand("list.mine"));
const goTodos = () => act(() => void dispatchCommand("view.todos"));
const goMergeRequests = () => act(() => void dispatchCommand("view.mergeRequests"));
/** An item of the account menu; the menu is opened first when it is closed. */
const pick = (name: string) => {
  if (!screen.queryByRole("menu")) fireEvent.click(account());
  fireEvent.click(screen.getByRole("menuitem", { name: new RegExp(`^${name}`) }));
};

async function show(search = "") {
  window.history.replaceState(null, "", `/${search}`);
  render(<App />);
  // The issue list has no switch; the other lists have one.
  if (search.includes("list=")) await screen.findByRole("group", { name: "List" });
  else await waitFor(() => expect(screen.queryByText("Loading analytics dataset...")).toBeNull());
}

beforeEach(() => {
  demo.on = false;
  clearGitLabToken();
  clearGitLabWriteToken();
  window.history.replaceState(null, "", "/");
  fetchDashboard.mockReset().mockResolvedValue(payload);
  fetchMe.mockReset().mockResolvedValue(me);
  fetchTodos.mockReset().mockResolvedValue({ items: [todo(1)], more: false });
  fetchGitLabUser.mockReset().mockResolvedValue({ ...me, scopes: null });
  markTodoDone.mockReset();
});

afterEach(() => {
  setHost(null);
  clearGitLabToken();
  clearGitLabWriteToken();
  window.history.replaceState(null, "", "/");
});

describe("the switch between the lists", () => {
  it("is not on the issue list, which has no switch and no list in the URL", async () => {
    setGitLabToken("glpat-a");
    await show();

    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
    // "Merge requests" is the issue table's column header (a sort button), not a list switch.
    expect(screen.queryByRole("button", { name: "My merge requests" })).toBeNull();
    expect(screen.getByRole("region", { name: "Issues" })).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("shows the merge requests and the to-dos, keeps the choice in the URL, and mounts only the active list", async () => {
    setGitLabToken("glpat-a");
    await show();

    goMergeRequests();
    expect(await screen.findByRole("region", { name: "My merge requests" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Issues" })).toBeNull();
    expect(within(screen.getByRole("group", { name: "List" })).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Issues",
      "My merge requests",
    ]);
    expect(switchButton("My merge requests")).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(3));
    await waitFor(() => expect(window.location.search).toBe("?list=merge-requests"));
    expect(fetchTodos).not.toHaveBeenCalled();

    goTodos();
    expect(await screen.findByText("Todo 1")).toBeInTheDocument();
    expect(fetchTodos).toHaveBeenCalledTimes(1);
    expect(switchButton("My to-dos")).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(window.location.search).toBe("?list=todos"));
    expect(screen.queryByRole("region", { name: "My merge requests" })).toBeNull();

    fireEvent.click(switchButton("Issues"));
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("goes back to the issues from My merge requests with the Issues segment", async () => {
    setGitLabToken("glpat-a");
    await show("?list=merge-requests");
    fireEvent.click(switchButton("Issues"));
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("opens on the list the URL names, and on the back button", async () => {
    await show("?list=merge-requests");
    expect(switchButton("My merge requests")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: "My merge requests" })).toBeInTheDocument();

    window.history.replaceState(null, "", "/");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
  });

  it("keeps the filters of the merge requests when switching away and back", async () => {
    setGitLabToken("glpat-a");
    await show("?list=merge-requests");
    await screen.findByRole("table");
    fireEvent.change(screen.getByRole("searchbox", { name: "Search merge requests" }), { target: { value: "ann" } });
    expect(screen.getByText("1 merge request")).toBeInTheDocument();

    fireEvent.click(switchButton("Issues"));
    goMergeRequests();
    expect(screen.getByRole("searchbox", { name: "Search merge requests" })).toHaveValue("ann");
    expect(screen.getByText("1 merge request")).toBeInTheDocument();
  });

  it("goes back to the issues on a chart click", async () => {
    await show("?list=todos");
    fireEvent.click(screen.getByRole("button", { name: "chart: Review" }));
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
    expect(screen.getByRole("button", { name: /Stage: Review/ })).toBeInTheDocument();

    goMergeRequests();
    fireEvent.click(screen.getByRole("button", { name: "chart: milestone" }));
    expect(await screen.findByText("No issues match the current filters.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
  });

  it.each(["view.table", "view.board"] as const)("goes back to the issues on the %s command", async (command) => {
    await show("?list=merge-requests");
    act(() => {
      dispatchCommand(command);
    });
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
  });

  it("is still reachable while the scope matches no issue, and the merge requests say so", async () => {
    await show("?g_preset=custom&g_start=2030-01-01&g_end=2030-02-01");
    expect(await screen.findByText("No issues match the current filters.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
    expect(document.querySelector(".list-empty-controls")).toBeNull();

    goMergeRequests();
    expect(await screen.findByRole("region", { name: "My merge requests" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("The scope and the charts do not filter this list.");

    goTodos();
    expect(await screen.findByText("Todo 1")).toBeInTheDocument();
    fireEvent.click(switchButton("Issues"));
    expect(await screen.findByText("No issues match the current filters.")).toBeInTheDocument();
  });

  it("is reachable when the dashboard has no issue at all", async () => {
    setGitLabToken("glpat-a");
    fetchDashboard.mockResolvedValue({ ...payload, issues: [] });
    await show("?list=merge-requests");
    expect(screen.getByRole("region", { name: "My merge requests" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(3));

    fireEvent.click(switchButton("Issues"));
    expect(await screen.findByText(/No analytics data available yet/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
    expect(document.querySelector(".list-empty-controls")).toBeNull();
    goTodos();
    expect(await screen.findByText("Todo 1")).toBeInTheDocument();
  });

  it("is not there in the static demo, whatever the URL says", async () => {
    demo.on = true;
    window.history.replaceState(null, "", "/?list=todos");
    render(<App />);
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Account:/ })).toBeNull();
    expect(fetchMe).not.toHaveBeenCalled();
    expect(fetchTodos).not.toHaveBeenCalled();
  });
});

describe("the account menu", () => {
  it("shows the initials of the user on the button, which opens a menu with the name and the username", async () => {
    setGitLabToken("glpat-a");
    await show();
    await knownUser();
    expect(account()).toHaveTextContent("M");
    expect(account()).toHaveAttribute("aria-haspopup", "menu");
    expect(account()).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(account());
    expect(account()).toHaveAttribute("aria-expanded", "true");
    const menu = screen.getByRole("menu", { name: "Account" });
    expect(screen.getByText("@me")).toBeInTheDocument();
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "My issues",
      "My merge requestsg m",
      "My to-dosg d",
      "Update access token",
      "Disconnect GitLab account",
    ]);
    expect(within(menu).getAllByRole("menuitem")[0]).toHaveFocus();
  });

  it("is the last item of the top bar", async () => {
    setGitLabToken("glpat-a");
    await show();
    const right = account().closest(".insights-topbar-right");
    expect(right?.lastElementChild).toBe(account().parentElement);
  });

  it("is not there in the static demo", async () => {
    demo.on = true;
    render(<App />);
    await screen.findByRole("region", { name: "Issues" });
    expect(screen.queryByRole("button", { name: /^Account:/ })).toBeNull();
  });

  it("sets the assignee facet from My issues, keeping the other facets, and does not toggle it", async () => {
    setGitLabToken("glpat-a");
    await show("?list=merge-requests&f_stage=Review");
    await knownUser();

    pick("My issues");
    expect(await screen.findByRole("region", { name: "Issues" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Assignee: me/ })).toBeInTheDocument();
    expect(window.location.search).toContain("f_assignee=me");
    expect(window.location.search).toContain("f_stage=Review");
    expect(screen.getByText("1–1 of 1")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(account()).toHaveFocus();

    pick("My issues");
    expect(screen.getByRole("button", { name: /Assignee: me/ })).toBeInTheDocument();
    expect(screen.getByText("1–1 of 1")).toBeInTheDocument();
  });

  it("shows only the open merge requests of the user from My merge requests", async () => {
    setGitLabToken("glpat-a");
    await show();
    await knownUser();

    pick("My merge requests");
    expect(await screen.findByRole("region", { name: "My merge requests" })).toBeInTheDocument();
    expect(screen.getByText("2 merge requests")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mine/ })).toBeNull();
    await waitFor(() => expect(window.location.search).toBe("?list=merge-requests"));
    // Merged and closed ones of the user and the open one of others are not in the list.
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.queryByText("Merge request 11")).toBeNull();
    expect(screen.queryByText("Merge request 13")).toBeNull();
    expect(screen.queryByText("Merge request 14")).toBeNull();
  });

  it("shows the connect prompt in My merge requests without an identity, and the list once connected", async () => {
    await show("?list=merge-requests");
    expect(screen.getByText("Connect your GitLab account to see your merge requests.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();

    fireEvent.change(screen.getByLabelText("Read only (read_api)"), { target: { value: "glpat-new" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByText("2 merge requests")).toBeInTheDocument();
  });

  it("shows no connect prompt while the identity of a stored token is read", async () => {
    setGitLabToken("glpat-a");
    const answer = deferred<GitLabUser>();
    fetchMe.mockReturnValue(answer.promise);
    await show("?list=merge-requests");
    expect(screen.getByText("Loading your merge requests...")).toBeInTheDocument();
    expect(screen.queryByText(/Connect your GitLab account/)).toBeNull();

    await act(async () => answer.resolve(me));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("ends in the connect prompt, without search or pager, when the identity of a stored token cannot be read", async () => {
    setGitLabToken("glpat-a");
    const answer = deferred<GitLabUser>();
    fetchMe.mockReturnValue(answer.promise);
    await show("?list=merge-requests");
    expect(screen.getByText("Loading your merge requests...")).toBeInTheDocument();

    await act(async () => answer.reject(new ApiError("GitLab rejected the access token.", 401)));
    expect(await screen.findByText("Connect your GitLab account to see your merge requests.")).toBeInTheDocument();
    expect(screen.queryByText("Loading your merge requests...")).toBeNull();
    expect(screen.queryByRole("searchbox", { name: "Search merge requests" })).toBeNull();
    expect(screen.queryByText("0 of 0")).toBeNull();
  });

  it("shows the to-dos from My to-dos, with the switch only on the lists of the user's own items", async () => {
    setGitLabToken("glpat-a");
    await show();
    await knownUser();
    expect(screen.queryByRole("group", { name: "List" })).toBeNull();

    pick("My to-dos");
    expect(await screen.findByText("Todo 1")).toBeInTheDocument();
    expect(switchButton("My to-dos")).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(window.location.search).toBe("?list=todos"));

    goMergeRequests();
    expect(await screen.findByRole("region", { name: "My merge requests" })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "List" })).queryByRole("button", { name: "My to-dos" })).toBeNull();
  });

  it("moves with the arrow keys, wraps, and closes with Escape, returning the focus to the button", async () => {
    setGitLabToken("glpat-a");
    await show();
    await knownUser();
    fireEvent.click(account());
    const items = screen.getAllByRole("menuitem");
    const menu = screen.getByRole("menu");

    fireEvent.keyDown(items[0] as HTMLElement, { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(items[1] as HTMLElement, { key: "ArrowUp" });
    fireEvent.keyDown(items[0] as HTMLElement, { key: "ArrowUp" });
    expect(items[4]).toHaveFocus();
    fireEvent.keyDown(items[4] as HTMLElement, { key: "Home" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(items[0] as HTMLElement, { key: "End" });
    expect(items[4]).toHaveFocus();

    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(account()).toHaveFocus();
  });

  it("closes on a press outside", async () => {
    setGitLabToken("glpat-a");
    await show();
    await knownUser();
    fireEvent.click(account());
    fireEvent.pointerDown(screen.getByText("@me"));
    expect(screen.queryByRole("menu")).not.toBeNull();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("disconnects, forgetting the token and the identity", async () => {
    setGitLabToken("glpat-a");
    setGitLabWriteToken("glpat-w");
    await show();
    await knownUser();
    pick("Disconnect GitLab account");

    expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(GITLAB_WRITE_TOKEN_STORAGE_KEY)).toBeNull();
    await waitFor(() => expect(account()).toHaveAttribute("aria-label", "Account: not connected"));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  describe("replacing the access token", () => {
    const openToken = async () => {
      setGitLabToken("glpat-a");
      await show();
      await knownUser();
      pick("Update access token");
      return screen.getByLabelText("Read only (read_api)");
    };

    it("replaces the stored token and shows the new user in the header", async () => {
      const input = await openToken();
      expect(screen.getByRole("dialog", { name: "GitLab account" })).toBeInTheDocument();
      expect(input).toHaveFocus();
      fetchGitLabUser.mockResolvedValue({ ...me, name: "Other Person", username: "other", scopes: null });
      fetchMe.mockResolvedValue({ ...me, name: "Other Person", username: "other" });

      fireEvent.change(input, { target: { value: "glpat-new" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(await screen.findByRole("menu", { name: "Account" })).toBeInTheDocument();
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-new");
      expect(fetchGitLabUser).toHaveBeenCalledWith("glpat-new");
      expect(screen.getByText("Other Person")).toBeInTheDocument();
      expect(screen.getByText("@other")).toBeInTheDocument();
      await waitFor(() => expect(account()).toHaveAttribute("aria-label", "Account: @other"));
      expect(screen.getByRole("menuitem", { name: "Update access token" })).toHaveFocus();
    });

    it("keeps the form open with the reason when the token is refused", async () => {
      const input = await openToken();
      fetchGitLabUser.mockRejectedValue(new ApiError("GitLab rejected the access token.", 401));
      fireEvent.change(input, { target: { value: "glpat-bad" } });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("GitLab rejected the access token.");
      expect(screen.getByRole("dialog", { name: "GitLab account" })).toBeInTheDocument();
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-a");
    });

    const writeInput = () => screen.getByLabelText("Read-write (api)");
    const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

    it("has two password fields, the read-write one optional, with their hints", async () => {
      const input = await openToken();
      expect(input).toHaveAttribute("type", "password");
      expect(writeInput()).toHaveAttribute("type", "password");
      expect(screen.getByText("Reads your issues, merge requests and to-dos.")).toBeInTheDocument();
      expect(
        screen.getByText("Needed to comment, edit and create issues. Leave empty to only read."),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
      expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();

      fireEvent.change(input, { target: { value: "glpat-new" } });
      expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
      save();
      await screen.findByRole("menu", { name: "Account" });
      expect(getSavedGitLabWriteToken()).toBeNull();
    });

    it("validates both tokens and saves them", async () => {
      await openToken();
      fireEvent.change(writeInput(), { target: { value: "glpat-w" } });
      save();

      expect(await screen.findByRole("menu", { name: "Account" })).toBeInTheDocument();
      expect(fetchGitLabUser).toHaveBeenCalledWith("glpat-a");
      expect(fetchGitLabUser).toHaveBeenCalledWith("glpat-w");
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-a");
      expect(getSavedGitLabWriteToken()).toBe("glpat-w");
    });

    it("refuses a read-write token that GitLab rejects, saving nothing", async () => {
      const input = await openToken();
      fetchGitLabUser.mockImplementation(async (token?: string | null) => {
        if (token === "glpat-bad") throw new ApiError("GitLab rejected the access token.", 401);
        return { ...me, scopes: null };
      });
      fireEvent.change(input, { target: { value: "glpat-new" } });
      fireEvent.change(writeInput(), { target: { value: "glpat-bad" } });
      save();

      expect(await screen.findByRole("alert")).toHaveTextContent("Read-write token: GitLab rejected the access token.");
      expect(screen.getByRole("dialog", { name: "GitLab account" })).toBeInTheDocument();
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-a");
      expect(getSavedGitLabWriteToken()).toBeNull();
    });

    it("refuses a read-write token of another user, saving nothing", async () => {
      await openToken();
      fetchGitLabUser.mockImplementation(async (token?: string | null) =>
        token === "glpat-w" ? { ...me, username: "other", scopes: null } : { ...me, scopes: null },
      );
      fireEvent.change(writeInput(), { target: { value: "glpat-w" } });
      save();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "The read-write token belongs to another GitLab user than the read-only token.",
      );
      expect(getSavedGitLabWriteToken()).toBeNull();
    });

    it("shows no saved token, keeps the saved ones when left empty, and removes the read-write one with Remove and Save", async () => {
      setGitLabWriteToken("glpat-w");
      const input = await openToken();
      expect(input).toHaveValue("");
      expect(writeInput()).toHaveValue("");
      expect(writeInput()).toHaveAttribute("placeholder", "Token saved; leave empty to keep it");

      fireEvent.change(input, { target: { value: "glpat-new" } });
      save();
      await screen.findByRole("menu", { name: "Account" });
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-new");
      expect(getSavedGitLabWriteToken()).toBe("glpat-w");

      pick("Update access token");
      fireEvent.click(screen.getByRole("button", { name: "Remove the saved read-write token" }));
      expect(writeInput()).toHaveAttribute("placeholder", "Will be removed on Save");
      expect(getSavedGitLabWriteToken()).toBe("glpat-w");
      save();
      await screen.findByRole("menu", { name: "Account" });
      expect(getSavedGitLabWriteToken()).toBeNull();
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-new");
    });

    it("goes back to the menu with Cancel and with Escape, without changing the token", async () => {
      await openToken();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.getByRole("menu", { name: "Account" })).toBeInTheDocument();
      expect(screen.getByRole("menuitem", { name: "Update access token" })).toHaveFocus();

      pick("Update access token");
      fireEvent.keyDown(screen.getByLabelText("Read only (read_api)"), { key: "Escape" });
      expect(screen.getByRole("menu", { name: "Account" })).toBeInTheDocument();
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBe("glpat-a");

      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      expect(screen.queryByRole("menu")).toBeNull();
      expect(account()).toHaveFocus();
    });
  });
});

describe("Mine", () => {
  it("is toggled with M in the issues, like the assignee chip does", async () => {
    setGitLabToken("glpat-a");
    await show();
    await knownUser();
    expect(mineIssues()).toBeNull();

    pressM();
    expect(mineIssues()).not.toBeNull();
    expect(window.location.search).toContain("f_assignee=me");
    expect(screen.getByText("1–1 of 1")).toBeInTheDocument();

    pressM();
    expect(mineIssues()).toBeNull();
    expect(screen.getByText("1–2 of 2")).toBeInTheDocument();
  });

  it("is on when the assignee facet is the user's name, however it is written, so that M switches it off", async () => {
    setGitLabToken("glpat-a");
    await show("?f_assignee=ME");
    await knownUser();
    expect(screen.getByText("1–1 of 1")).toBeInTheDocument();
    pressM();
    expect(screen.getByText("1–2 of 2")).toBeInTheDocument();
  });

  it("is off for another assignee, and M sets the user's", async () => {
    setGitLabToken("glpat-a");
    await show("?f_assignee=ann");
    await knownUser();
    pressM();
    expect(window.location.search).toContain("f_assignee=me");
  });

  it("is not offered in the merge requests, which are all the user's", async () => {
    setGitLabToken("glpat-a");
    await show("?list=merge-requests");
    await knownUser();
    await screen.findByRole("table");
    pressM();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "GitLab account" })).toBeNull();
    expect(screen.getByText("2 merge requests")).toBeInTheDocument();
  });

  it("is not offered in the to-do list, which is all the user's", async () => {
    setGitLabToken("glpat-a");
    await show("?list=todos");
    await knownUser();
    pressM();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "GitLab account" })).toBeNull();
  });

  it("reads the identity once on load, with the user's own token, and never through fetchGitLabUser", async () => {
    setGitLabToken("glpat-a");
    await show();
    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(1));
    expect(fetchGitLabUser).not.toHaveBeenCalled();
  });

  it("makes no request in a browser without a stored token, and asks for one in the account menu", async () => {
    await show();
    expect(fetchMe).not.toHaveBeenCalled();
    expect(account()).toHaveAttribute("aria-label", "Account: not connected");

    fireEvent.click(account());
    const dialog = screen.getByRole("dialog", { name: "GitLab account" });
    expect(within(dialog).getByText("read_api")).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryByRole("button", { name: /Assignee:/ })).toBeNull();
    expect(window.location.search).toBe("");
    expect(within(dialog).getByLabelText("Read only (read_api)")).toHaveFocus();
  });

  it("closes the connect form with Escape, returning the focus, and with Cancel", async () => {
    await show();
    fireEvent.click(account());
    fireEvent.keyDown(screen.getByLabelText("Read only (read_api)"), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "GitLab account" })).toBeNull();
    expect(account()).toHaveFocus();

    fireEvent.click(account());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog", { name: "GitLab account" })).toBeNull();
    expect(account()).toHaveFocus();
  });

  it("learns the identity after connecting, reading it again for the new token, and shows the menu", async () => {
    await show();
    fireEvent.click(account());
    fireEvent.change(screen.getByLabelText("Read only (read_api)"), { target: { value: "glpat-new" } });
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(1));
    expect(fetchGitLabUser).toHaveBeenCalledWith("glpat-new");
    expect(await screen.findByRole("menu", { name: "Account" })).toBeInTheDocument();
    expect(screen.getByText("@me")).toBeInTheDocument();
    await knownUser();
    expect(mineIssues()).toBeNull();
  });

  it("forgets the identity when the token is removed, and reads it again for another token", async () => {
    setGitLabToken("glpat-a");
    await show();
    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(1));
    await knownUser();

    act(() => clearGitLabToken());
    await waitFor(() => expect(account()).toHaveAttribute("aria-label", "Account: not connected"));
    expect(fetchMe).toHaveBeenCalledTimes(1);

    fetchMe.mockResolvedValueOnce({ ...me, username: "other" });
    act(() => setGitLabToken("glpat-b"));
    await waitFor(() => expect(account()).toHaveAttribute("aria-label", "Account: @other"));
    expect(fetchMe).toHaveBeenCalledTimes(2);
  });

  describe("the connect form", () => {
    const open = async () => {
      await show();
      pressM();
      const input = screen.getByLabelText("Read only (read_api)");
      fireEvent.change(input, { target: { value: "glpat-bad" } });
      return input;
    };
    const dialog = () => screen.queryByRole("dialog", { name: "GitLab account" });

    it("opens with M and stays open while Connect runs, and shows why the token was refused", async () => {
      const answer = deferred<unknown>();
      fetchGitLabUser.mockReturnValue(answer.promise);
      await open();

      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      expect(screen.getByRole("button", { name: "Connecting..." })).toBeDisabled();
      expect(dialog()).not.toBeNull();

      await act(async () => answer.reject(new ApiError("GitLab rejected the access token.", 401)));
      expect(await screen.findByRole("alert")).toHaveTextContent("GitLab rejected the access token.");
      expect(dialog()).not.toBeNull();
    });

    it("says the read-only token is required when only the read-write one is entered", async () => {
      await show();
      fireEvent.click(account());
      fireEvent.change(screen.getByLabelText("Read-write (api)"), { target: { value: "glpat-w" } });
      expect(screen.getByLabelText("Read only (read_api)")).toHaveAttribute("aria-required", "true");
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Enter the read-only token too");
      expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBeNull();
      expect(getSavedGitLabWriteToken()).toBeNull();
    });

    it("drops the read-write token with a saved read-only token that GitLab now rejects", async () => {
      setGitLabToken("glpat-old");
      setGitLabWriteToken("glpat-w");
      fetchMe.mockRejectedValue(new ApiError("GitLab rejected the access token.", 401));
      fetchGitLabUser.mockImplementation(async (token?: string | null) => {
        if (token === "glpat-old") throw new ApiError("GitLab rejected the access token.", 401);
        return { ...me, scopes: null };
      });
      await show();
      fireEvent.click(account());

      await waitFor(() => expect(localStorage.getItem(GITLAB_TOKEN_STORAGE_KEY)).toBeNull());
      expect(getSavedGitLabWriteToken()).toBeNull();
    });

    it("stays open when the window loses the focus", async () => {
      const input = await open();
      fireEvent.blur(input, { relatedTarget: null });
      expect(dialog()).not.toBeNull();
    });

    it("closes on a press outside, not inside", async () => {
      await open();
      fireEvent.pointerDown(screen.getByText(/to see your issues, merge requests and/));
      expect(dialog()).not.toBeNull();
      fireEvent.pointerDown(document.body);
      expect(dialog()).toBeNull();
    });

    it("closes when the focus moves to another element outside it", async () => {
      const input = await open();
      act(() => input.focus());
      act(() => screen.getByRole("button", { name: "chart: Review" }).focus());
      expect(dialog()).toBeNull();
    });

    it("applies Mine at once when it connects, in the issues", async () => {
      await open();
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));

      await waitFor(() => expect(mineIssues()).not.toBeNull());
      expect(dialog()).toBeNull();
      expect(screen.queryByRole("menu")).toBeNull();
    });

    it("puts the focus back on the account button after connecting", async () => {
      await open();
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      await waitFor(() => expect(dialog()).toBeNull());
      expect(account()).toHaveFocus();
    });

    it("shows the menu, not Mine, when it connects from the button", async () => {
      await show();
      fireEvent.click(account());
      fireEvent.change(screen.getByLabelText("Read only (read_api)"), { target: { value: "glpat-new" } });
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));
      expect(await screen.findByRole("menu", { name: "Account" })).toBeInTheDocument();
      await knownUser();
      expect(mineIssues()).toBeNull();
    });

    it("keeps Mine on when the filter already names the user", async () => {
      window.history.replaceState(null, "", "/?f_assignee=me");
      render(<App />);
      await screen.findByRole("region", { name: "Issues" });
      expect(mineIssues()).not.toBeNull();
      pressM();
      fireEvent.change(screen.getByLabelText("Read only (read_api)"), { target: { value: "glpat-new" } });
      fireEvent.click(screen.getByRole("button", { name: "Connect" }));

      await waitFor(() => expect(fetchMe).toHaveBeenCalled());
      await waitFor(() => expect(dialog()).toBeNull());
      await act(async () => {});
      expect(mineIssues()).not.toBeNull();
      expect(screen.getByText("1–1 of 1")).toBeInTheDocument();
    });

    it("does not apply Mine after Cancel when the identity arrives later", async () => {
      await show();
      pressM();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      act(() => setGitLabToken("glpat-other"));
      await waitFor(() => expect(fetchMe).toHaveBeenCalled());
      await knownUser();
      expect(mineIssues()).toBeNull();
    });
  });

  it("stays unknown when GitLab refuses the token", async () => {
    setGitLabToken("glpat-a");
    fetchMe.mockRejectedValue(new ApiError("GitLab rejected the access token.", 401));
    await show();
    await waitFor(() => expect(fetchMe).toHaveBeenCalled());
    fireEvent.click(account());
    expect(screen.getByRole("dialog", { name: "GitLab account" })).toBeInTheDocument();
  });

  it("asks a host for the identity even without a stored token, as the host holds its own", async () => {
    setHost({ kind: "desktop", capabilities: {} } as unknown as InsightsHost);
    await show();
    await waitFor(() => expect(fetchMe).toHaveBeenCalledTimes(1));
  });
});

describe("the to-do list and the token", () => {
  const showTodos = async () => {
    setGitLabToken("glpat-a");
    await show("?list=todos");
    await screen.findByText("Todo 1");
  };

  it("drops the to-dos of the old user when the token is removed, and reads again", async () => {
    await showTodos();
    fetchTodos.mockReturnValue(new Promise(() => undefined));

    act(() => clearGitLabToken());

    await waitFor(() => expect(screen.queryByText("Todo 1")).toBeNull());
    expect(fetchTodos).toHaveBeenCalledTimes(2);
  });

  it("shows only the new user's to-dos when another token is connected", async () => {
    await showTodos();
    fetchTodos.mockResolvedValue({ items: [todo(2)], more: false });

    act(() => setGitLabToken("glpat-b"));

    expect(await screen.findByText("Todo 2")).toBeInTheDocument();
    expect(screen.queryByText("Todo 1")).toBeNull();
    expect(fetchTodos).toHaveBeenCalledTimes(2);
  });

  it("keeps a to-do marked done out of the list when the user switches lists and back before GitLab answers", async () => {
    await showTodos();
    const pending = deferred<{ ok: boolean }>();
    markTodoDone.mockReturnValue(pending.promise);
    fetchTodos.mockResolvedValue({ items: [todo(1), todo(2)], more: false });
    fireEvent.click(screen.getByRole("button", { name: "Mark as done: Todo 1" }));

    fireEvent.click(switchButton("Issues"));
    goTodos();

    expect(await screen.findByText("Todo 2")).toBeInTheDocument();
    expect(screen.queryByText("Todo 1")).toBeNull();
    await act(async () => pending.resolve({ ok: true }));
  });
});
