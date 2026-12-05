import { matchesText, timeMs } from "./listTable";
import type { MergeRequestItem } from "./types";

/** The project path of a merge request, from its reference `group/project!12`; the payload has no project names. */
export function mergeRequestProject(mr: Pick<MergeRequestItem, "reference" | "project_id">): string {
  const at = mr.reference.lastIndexOf("!");
  return at > 0 ? mr.reference.slice(0, at) : `Project ${mr.project_id}`;
}

const DRAFT_PREFIX = /^\s*(?:draft:|\[draft\]|\(draft\))\s*/i;

/** The title without GitLab's draft prefix ("Draft:", "[Draft]", "(Draft)"), for a draft only: the list marks drafts itself. */
export function mergeRequestTitle(mr: Pick<MergeRequestItem, "title" | "draft">): string {
  if (!mr.draft) return mr.title;
  const bare = mr.title.replace(DRAFT_PREFIX, "");
  return bare === "" ? mr.title : bare;
}

export interface MergeRequestFilters {
  query: string;
}

export const NO_MERGE_REQUEST_FILTERS: MergeRequestFilters = {
  query: "",
};

export function mergeRequestFiltersActive(filters: MergeRequestFilters): boolean {
  return filters.query.trim() !== "";
}

export type MergeRequestSortKey = "title" | "project" | "author" | "reviewers" | "issues" | "updated";
export interface MergeRequestSort {
  key: MergeRequestSortKey;
  dir: "asc" | "desc";
}

/** What a header click does: text columns start ascending, the count and the date start with the most. */
export function nextSort(current: MergeRequestSort | null, key: MergeRequestSortKey): MergeRequestSort | null {
  const first = key === "issues" || key === "updated" ? "desc" : "asc";
  if (current?.key !== key) return { key, dir: first };
  return current.dir === first ? { key, dir: first === "asc" ? "desc" : "asc" } : null;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const has = (names: readonly string[], username: string) => names.some((name) => same(name, username));

/** Whether `username` wrote, is assigned to or reviews the merge request. */
export function isMine(mr: MergeRequestItem, username: string): boolean {
  return (mr.author !== null && same(mr.author, username)) || has(mr.assignees, username) || has(mr.reviewers, username);
}

/** The merge requests of the user `me` (username) that match the search (title, reference, people). */
export function filterMergeRequests(
  mergeRequests: readonly MergeRequestItem[],
  filters: MergeRequestFilters,
  me: string,
): MergeRequestItem[] {
  return mergeRequests.filter(
    (mr) =>
      isMine(mr, me) &&
      matchesText(filters.query, [mr.title, mr.reference, mr.author, ...mr.assignees, ...mr.reviewers]),
  );
}

/** A new array in the order of the header clicked; ties and no sort keep the payload's order (newest update first). */
export function sortMergeRequests(
  mergeRequests: readonly MergeRequestItem[],
  sort: MergeRequestSort | null,
  issueCount: (mr: MergeRequestItem) => number,
): MergeRequestItem[] {
  if (!sort) return [...mergeRequests];
  const text = (mr: MergeRequestItem): string =>
    sort.key === "title"
      ? mergeRequestTitle(mr)
      : sort.key === "project"
        ? mergeRequestProject(mr)
        : sort.key === "author"
          ? (mr.author ?? "")
          : [...mr.reviewers].sort((a, b) => a.localeCompare(b)).join(", ");
  const compare = (a: MergeRequestItem, b: MergeRequestItem): number => {
    if (sort.key === "issues") return issueCount(a) - issueCount(b);
    if (sort.key === "updated") return timeMs(a.updated_at) - timeMs(b.updated_at);
    return text(a).localeCompare(text(b));
  };
  const sign = sort.dir === "asc" ? 1 : -1;
  const emptyLast = sort.key === "author" || sort.key === "reviewers";
  return [...mergeRequests].sort((a, b) => {
    // No author or no reviewer sorts last in both directions.
    if (emptyLast && (text(a) === "") !== (text(b) === "")) return text(a) === "" ? 1 : -1;
    return sign * compare(a, b);
  });
}

/**
 * The open merge requests. A row without `state` (a Remote profile on a server from before merged
 * and closed merge requests were synced) is open: such a server sent only open ones.
 */
export function openMergeRequests(mergeRequests: readonly MergeRequestItem[]): MergeRequestItem[] {
  return mergeRequests.filter((mr) => mr.state !== "merged" && mr.state !== "closed");
}

export type MergeRequestStatus = "open" | "draft" | "merged" | "closed";

/** What a merge request is to the reader: a missing `state` (an older server) is open, a draft is an open one. */
export function mergeRequestStatus(mr: Pick<MergeRequestItem, "state" | "draft">): MergeRequestStatus {
  if (mr.state === "merged") return "merged";
  if (mr.state === "closed") return "closed";
  return mr.draft ? "draft" : "open";
}

const STATUS_RANK: Record<MergeRequestStatus, number> = { open: 0, draft: 0, merged: 1, closed: 2 };

/** A new array for the issue table's cell: open (drafts too) first, then merged, then closed; newest update first in each. */
export function sortForIssueCell(mergeRequests: readonly MergeRequestItem[]): MergeRequestItem[] {
  return [...mergeRequests].sort(
    (a, b) =>
      STATUS_RANK[mergeRequestStatus(a)] - STATUS_RANK[mergeRequestStatus(b)] ||
      timeMs(b.updated_at) - timeMs(a.updated_at),
  );
}

/** The merge requests of each issue, by issue id, in the payload's order; built once per payload. */
export function mergeRequestsByIssue(mergeRequests: readonly MergeRequestItem[]): Map<number, MergeRequestItem[]> {
  const byIssue = new Map<number, MergeRequestItem[]>();
  for (const mr of mergeRequests) {
    for (const id of mr.issue_ids) {
      const list = byIssue.get(id);
      if (list) list.push(mr);
      else byIssue.set(id, [mr]);
    }
  }
  return byIssue;
}
