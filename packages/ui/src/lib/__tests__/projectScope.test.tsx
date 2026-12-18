import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../App";
import { clearGitLabToken, clearGitLabWriteToken, setGitLabToken } from "../gitlabToken";
import { setHost } from "../host";
import { dispatchCommand } from "../vimKeys";
import type { DashboardPayload, GitLabUser } from "../types";
import { GITLAB, issue, mergeRequest } from "./listTestData";

const fetchDashboard = vi.fn();
const fetchMe = vi.fn();

vi.mock("../api", async (importOriginal) => {
  const original = await importOriginal<typeof import("../api")>();
  return {
    ...original,
    IS_DEMO: false,
    fetchDashboard: () => fetchDashboard(),
    fetchAdminStatus: async () => ({ authenticated: false }),
    fetchRules: () => new Promise(() => undefined),
    fetchSyncSchedulerStatus: async () => ({ enabled: false, running: false }),
    fetchMe: () => fetchMe(),
    fetchTodos: async () => ({ items: [], more: false }),
    searchIssueTextIds: async () => ({ hits: [] }),
    fetchIssueTextSnippets: async () => ({ snippets: [] }),
  };
});

vi.mock("../../components/IssueDrawer", () => ({ IssueDrawer: () => <div data-testid="issue-drawer" /> }));
vi.mock("../../components/OverviewWorkspace", () => ({
  OverviewWorkspace: ({ issuePanel }: { issuePanel: React.ReactNode }) => <div>{issuePanel}</div>,
}));

const me: GitLabUser = { name: "Me", username: "me", avatar_url: null, web_url: null };

const inProject = (id: number, projectId: number, path: string, extra: Parameters<typeof issue>[1] = {}) =>
  issue(id, { project_id: projectId, web_url: `${GITLAB}/${path}/-/issues/${id}`, ...extra });

// Project 1 (g/alpha): issues 1 and 2. Project 2 (g/beta): issue 3.
// Merge request 20 belongs to project 2 but closes issue 1 of project 1.
const payload = {
  issues: [
    inProject(1, 1, "g/alpha", { contexts: ["Alpha"], milestone: "v1" }),
    inProject(2, 1, "g/alpha", { contexts: ["Alpha"] }),
    inProject(3, 2, "g/beta", { contexts: ["Beta"] }),
  ],
  merge_requests: [
    mergeRequest(10, { project_id: 1, author: "me" }),
    mergeRequest(20, { project_id: 2, author: "me", issue_ids: [1] }),
  ],
  filter_options: {
    teams: ["Core"],
    contexts: ["Alpha", "Beta"],
    milestones: ["v1"],
    min_date: "2026-01-01",
    max_date: "2026-01-31",
  },
  label_styles: {},
  stages: [],
  palettes: { light: {}, dark: {}, priority_order: [] },
  sync_status: { status: "ok", last_sync: "now", projects: [] },
  version: "1",
  generated_at: "2026-01-02T00:00:00Z",
} as unknown as DashboardPayload;

const issueRows = () => Array.from(document.querySelectorAll("tr[data-issue-id]")).map((row) => row.getAttribute("data-issue-id"));
const projectChip = (name: string) => screen.queryByRole("button", { name: `Project: ${name}` });
const account = () => screen.getByRole("button", { name: /^Account:/ });
const contextChip = () => screen.queryByRole("button", { name: /^Context:/ });

async function show(search: string) {
  window.history.replaceState(null, "", `/${search}`);
  render(<App />);
  await waitFor(() => expect(screen.queryByText("Loading analytics dataset...")).toBeNull());
  await screen.findByRole("region", { name: /Issues|My merge requests/ });
}

beforeEach(() => {
  clearGitLabToken();
  clearGitLabWriteToken();
  window.history.replaceState(null, "", "/");
  fetchDashboard.mockReset().mockResolvedValue(payload);
  fetchMe.mockReset().mockResolvedValue(me);
});

afterEach(() => {
  setHost(null);
  clearGitLabToken();
  clearGitLabWriteToken();
  window.history.replaceState(null, "", "/");
});

describe("the project in the scope", () => {
  it("shows all issues without a project in the URL, and no project chip", async () => {
    await show("");
    expect(issueRows()).toEqual(["1", "2", "3"]);
    expect(projectChip("g/alpha")).toBeNull();
  });

  it("shows only the issues of the project the URL names, with the project chip", async () => {
    await show("?g_project=2");
    expect(issueRows()).toEqual(["3"]);
    expect(projectChip("g/beta")).toBeInTheDocument();
    expect(window.location.search).toContain("g_project=2");
  });

  it("falls back to all projects for a project that is not in the data, and drops it from the URL", async () => {
    await show("?g_project=99");
    expect(issueRows()).toEqual(["1", "2", "3"]);
    expect(screen.queryByRole("button", { name: /^Project:/ })).toBeNull();
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("removes the project with its chip", async () => {
    await show("?g_project=2");
    fireEvent.click(screen.getByRole("button", { name: "Remove Project g/beta" }));
    await waitFor(() => expect(issueRows()).toEqual(["1", "2", "3"]));
    expect(window.location.search).toBe("");
  });

  it("lists only the merge requests of the project, while an issue still shows the merge request of another project", async () => {
    setGitLabToken("glpat-a");
    await show("?g_project=1");
    // Issue 1 of project 1 keeps !20, a merge request of project 2.
    const row = document.querySelector('tr[data-issue-id="1"]') as HTMLElement;
    expect(within(row).getByRole("link", { name: "!20" })).toBeInTheDocument();

    await waitFor(() => expect(account()).toHaveAttribute("aria-label", "Account: @me"));
    act(() => void dispatchCommand("view.mergeRequests"));
    expect(await screen.findByRole("region", { name: "My merge requests" })).toBeInTheDocument();
    expect(screen.getByText("1 merge request")).toBeInTheDocument();
    expect(screen.getByText("Merge request 10")).toBeInTheDocument();
    expect(screen.queryByText("Merge request 20")).toBeNull();
    expect(window.location.search).toContain("g_project=1");
  });

  it("shows the merge requests of the other project when that project is selected", async () => {
    setGitLabToken("glpat-a");
    await show("?list=merge-requests&g_project=2");
    expect(await screen.findByText("Merge request 20")).toBeInTheDocument();
    expect(screen.queryByText("Merge request 10")).toBeNull();
    expect(screen.getByText("1 merge request")).toBeInTheDocument();
  });

  it("drops a context that does not exist in the project", async () => {
    await show("?g_project=2&g_context=Alpha");
    expect(issueRows()).toEqual(["3"]);
    expect(contextChip()).toBeNull();
    expect(projectChip("g/beta")).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).not.toContain("g_context"));
    expect(window.location.search).toContain("g_project=2");
  });

  it("keeps a context that exists in the project", async () => {
    await show("?g_project=1&g_context=Alpha");
    expect(issueRows()).toEqual(["1", "2"]);
    expect(screen.getByRole("button", { name: "Context: Alpha" })).toBeInTheDocument();
    expect(window.location.search).toContain("g_context=Alpha");
  });

  it("drops a milestone that does not exist in the project", async () => {
    await show("?g_project=2&g_milestone=v1");
    expect(issueRows()).toEqual(["3"]);
    expect(screen.queryByRole("button", { name: /^Milestone:/ })).toBeNull();
    await waitFor(() => expect(window.location.search).not.toContain("g_milestone"));
  });
});
