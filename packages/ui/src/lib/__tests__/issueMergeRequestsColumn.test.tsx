import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IssuePanel } from "../../components/IssuePanel";
import { mergeRequestsByIssue } from "../mergeRequests";
import { DEFAULT_LAYOUT, serializeLayout, TABLE_COLUMNS_STORAGE_KEY, toggleColumn } from "../tableColumns";
import type { MergeRequestItem } from "../types";
import { issue, mergeRequest } from "./listTestData";

vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  searchIssueTextIds: () => Promise.resolve({ hits: [] }),
  fetchIssueTextSnippets: () => Promise.resolve({ snippets: [] }),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderTable(mergeRequests: MergeRequestItem[], onShowIssue = vi.fn()) {
  render(
    <IssuePanel
      issues={[issue(1, { title: "One" }), issue(2, { title: "Two" }), issue(3, { title: "Three" })]}
      overviewStages={["Review"]}
      facets={{}}
      globalFilters={{ team: "All", context: "All", milestone: "All", startDate: "", endDate: "", preset: "all" }}
      defaultStartDate=""
      defaultEndDate=""
      chartsVisible={false}
      viewMode="table"
      labelStyles={{}}
      palette={{}}
      priorityOrder={[]}
      theme="dark"
      valueMode="count"
      onChangeViewMode={vi.fn()}
      onChangeFacets={vi.fn()}
      onRemoveSidebarFilter={vi.fn()}
      onSetMilestone={vi.fn()}
      onClearAll={vi.fn()}
      onShowIssue={onShowIssue}
      mergeRequests={mergeRequestsByIssue(mergeRequests)}
      listControls={<span>switch</span>}
    />,
  );
  return onShowIssue;
}

const showColumn = () =>
  localStorage.setItem(TABLE_COLUMNS_STORAGE_KEY, serializeLayout(toggleColumn(DEFAULT_LAYOUT, "merge_requests")));

const cell = (issueId: number) => {
  const index = screen.getAllByRole("columnheader").findIndex((th) => th.textContent === "Merge requests");
  return document.querySelector(`tr[data-issue-id="${issueId}"]`)?.querySelectorAll("td")[index] as HTMLElement;
};

describe("the Merge requests column", () => {
  it("is hidden by default", () => {
    renderTable([mergeRequest(1, { issue_ids: [1] })]);
    expect(screen.queryByRole("columnheader", { name: "Merge requests" })).toBeNull();
  });

  it("lists the merge requests of an issue as !iid links to GitLab with the full title as tooltip", () => {
    showColumn();
    renderTable(
      [
        mergeRequest(10, { issue_ids: [1], title: "Fix everything in the login flow" }),
        mergeRequest(11, { issue_ids: [1], draft: true }),
      ],
    );

    const links = within(cell(1)).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(["!10", "!11"]);
    expect(links[0]).toHaveAttribute("href", "https://gitlab.example.com/g/p/-/merge_requests/10");
    expect(links[0]).toHaveAttribute("target", "_blank");
    expect(links[0]).toHaveAttribute("title", "Open · Fix everything in the login flow");
    expect(links[0]).toHaveClass("is-open");
    expect(links[0]).not.toHaveClass("is-draft");
    expect(links[1]).toHaveClass("is-draft");
    expect(within(cell(2)).queryByRole("link")).toBeNull();
    expect(cell(2)).toHaveTextContent("—");
  });

  it("shows the first three and +n, and a click on a link does not open the drawer", () => {
    showColumn();
    const onShowIssue = vi.fn();
    renderTable(
      [10, 11, 12, 13, 14].map((id) => mergeRequest(id, { issue_ids: [1] })),
      onShowIssue,
    );

    expect(within(cell(1)).getAllByRole("link").map((a) => a.textContent)).toEqual(["!10", "!11", "!12"]);
    expect(cell(1)).toHaveTextContent("+2");
    // The desktop app and VS Code open links from a handler on the document, so the click must reach it.
    const reached = vi.fn();
    document.addEventListener("click", reached);
    fireEvent.click(within(cell(1)).getByRole("link", { name: "!10" }));
    document.removeEventListener("click", reached);
    expect(reached).toHaveBeenCalledTimes(1);
    expect(onShowIssue).not.toHaveBeenCalled();
  });

  it("sorts by the number of merge requests", () => {
    showColumn();
    renderTable([mergeRequest(10, { issue_ids: [2] }), mergeRequest(11, { issue_ids: [2, 3] })]);

    const titles = () => Array.from(document.querySelectorAll("tbody tr .issue-title-text")).map((el) => el.textContent);
    fireEvent.click(within(screen.getByRole("columnheader", { name: "Merge requests" })).getByRole("button"));
    const first = titles();
    fireEvent.click(within(screen.getByRole("columnheader", { name: "Merge requests" })).getByRole("button"));
    const second = titles();
    expect(first).toEqual(["Two", "Three", "One"]);
    expect(second).toEqual(["One", "Three", "Two"]);
  });

  it("shows the switch first in the toolbar", () => {
    renderTable([]);
    expect(screen.getByText("switch")).toBeInTheDocument();
  });
});

describe("the Merge requests column title", () => {
  it("shows a draft's title without its prefix as the tooltip", () => {
    showColumn();
    renderTable([mergeRequest(10, { issue_ids: [1], draft: true, title: "[Draft] Fix login" })]);
    expect(within(cell(1)).getByRole("link")).toHaveAttribute("title", "Draft · Fix login");
  });
});

describe("the state icons of the Merge requests column", () => {
  const states = () => [
    mergeRequest(10, { issue_ids: [1], title: "Closed one", state: "closed", closed_at: "2026-02-10T00:00:00Z", updated_at: "2026-02-10T00:00:00Z" }),
    mergeRequest(11, { issue_ids: [1], title: "Merged one", state: "merged", merged_at: "2026-01-03T12:00:00Z", updated_at: "2026-01-03T12:00:00Z" }),
    mergeRequest(12, { issue_ids: [1], title: "Open one", updated_at: "2026-01-02T00:00:00Z" }),
    mergeRequest(13, { issue_ids: [1], title: "Draft: Draft one", draft: true, updated_at: "2026-01-05T00:00:00Z" }),
  ];
  const icon = (link: HTMLElement) => link.querySelector("svg");

  it("shows open and draft first, then merged, then closed, with a state color class, icon, label and title", () => {
    showColumn();
    renderTable(states());

    const links = within(cell(1)).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual(["!13 (draft)", "!12", "!11 (merged)"]);
    expect(links.map((a) => a.getAttribute("title"))).toEqual([
      "Draft · Draft one",
      "Open · Open one",
      "Merged Jan 3, 2026 · Merged one",
    ]);
    expect(links.map((a) => a.className)).toEqual([
      "issue-mr-link is-draft",
      "issue-mr-link is-open",
      "issue-mr-link is-merged",
    ]);
    expect(links.map((a) => a.textContent)).toEqual(["!13", "!12", "!11"]);
    expect(links.map((a) => icon(a)?.getAttribute("class"))).toEqual([
      expect.stringContaining("lucide-git-pull-request-draft"),
      expect.stringContaining("lucide-git-pull-request"),
      expect.stringContaining("lucide-git-merge"),
    ]);
    for (const a of links) expect(icon(a)).toHaveAttribute("aria-hidden", "true");
    expect(cell(1)).toHaveTextContent("+1");
  });

  it("shows a closed one with its icon, label and date", () => {
    showColumn();
    renderTable(states().filter((item) => item.state === "closed"));

    const link = within(cell(1)).getByRole("link");
    expect(link).toHaveAttribute("aria-label", "!10 (closed)");
    expect(link).toHaveAttribute("title", "Closed Feb 10, 2026 · Closed one");
    expect(link).toHaveClass("is-closed");
    expect(icon(link)?.getAttribute("class")).toContain("lucide-git-pull-request-closed");
  });

  it("orders each group by the newest update first", () => {
    showColumn();
    renderTable([
      mergeRequest(1, { issue_ids: [1], updated_at: "2026-01-01T00:00:00Z" }),
      mergeRequest(2, { issue_ids: [1], updated_at: "2026-01-03T00:00:00Z" }),
      mergeRequest(3, { issue_ids: [1], state: "merged", updated_at: "2026-01-09T00:00:00Z" }),
    ]);
    expect(within(cell(1)).getAllByRole("link").map((a) => a.textContent)).toEqual(["!2", "!1", "!3"]);
  });

  it("counts a merge request without a state as open", () => {
    showColumn();
    const { state: _state, ...old } = mergeRequest(10, { issue_ids: [1] });
    renderTable([old as MergeRequestItem]);

    const link = within(cell(1)).getByRole("link");
    expect(link).toHaveClass("is-open");
    expect(link).toHaveAttribute("aria-label", "!10");
    expect(link).toHaveAttribute("title", "Open · Merge request 10");
    expect(icon(link)?.getAttribute("class")).toContain("lucide-git-pull-request");
  });
});
