import { buildActivity, labelNoun, type ActivityEntry } from "./activity";
import { parseUploadPath } from "./gitlabHtml";
import type { GitLabUser, IssueDetail, IssueItem, IssueLabel, IssueLink, IssueMergeRequest, IssueNote } from "./types";

export interface IssueExportInput {
  detail: IssueDetail;
  /** Every note, oldest first. */
  notes: IssueNote[];
  issue: IssueItem;
  /** The children found in the synced dataset. */
  children: IssueItem[];
  missingChildren: number;
  /** ISO UTC. */
  exportedAt: string;
  /** Upload key (`attachmentKey`) to the relative path inside the zip. */
  attachments?: Map<string, string>;
}

export interface UploadRef {
  secret: string;
  filename: string;
}

const PROJECT_URL = /^(.*?)\/-\/(?:issues|work_items)\//;
const RELATIVE_UPLOAD = /^\/uploads\/([0-9a-f]{32})\/([^/?#]+)$/;
const LINK_TARGET = /(\]\(\s*<?|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*<?|(?<![\w-])src=["'])([^)\s>"']+)/gm;

export function projectWebUrl(issueWebUrl: string | null): string | null {
  if (!issueWebUrl) return null;
  return PROJECT_URL.exec(issueWebUrl)?.[1] ?? null;
}

export function attachmentKey(secret: string, filename: string): string {
  return `${secret}/${filename}`;
}

function parseUpload(url: string): { secret: string; filename: string } | null {
  const relative = RELATIVE_UPLOAD.exec(url);
  if (!relative) return parseUploadPath(url);
  try {
    return { secret: relative[1] ?? "", filename: decodeURIComponent(relative[2] ?? "") };
  } catch {
    return null;
  }
}

export function findUploads(markdown: string): UploadRef[] {
  const found: UploadRef[] = [];
  for (const link of markdown.matchAll(LINK_TARGET)) {
    const upload = parseUpload(link[2] ?? "");
    if (upload) found.push(upload);
  }
  return found;
}

/** Encodes each path segment so `#`, `?`, `(` and `)` cannot break a Markdown link. */
function encodePath(path: string): string {
  return path
    .split("/")
    .map((part) => encodeURIComponent(part).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29")))
    .join("/");
}

function rewriteUploads(markdown: string, projectUrl: string | null, attachments: Map<string, string> | undefined): string {
  return markdown.replace(LINK_TARGET, (whole, prefix: string, url: string) => {
    const upload = parseUpload(url);
    if (!upload) return whole;
    const attachment = attachments?.get(attachmentKey(upload.secret, upload.filename));
    if (attachment !== undefined) return `${prefix}${encodePath(attachment)}`;
    if (url.startsWith("/uploads/") && projectUrl) return `${prefix}${projectUrl}${url}`;
    return whole;
  });
}

export function exportFileBase(issue: Pick<IssueItem, "iid" | "title">): string {
  const slug = issue.title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 50)
    .replace(/-+$/, "");
  return slug ? `issue-${issue.iid}-${slug}` : `issue-${issue.iid}`;
}

function stateLabel(state: string): string {
  return state === "opened" ? "open" : state;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function mention(user: GitLabUser | null): string {
  return `@${user?.username ?? "unknown"}`;
}

function labelNames(labels: IssueLabel[]): string {
  return `${labels.map((label) => `~${label.name}`).join(" ")} ${labelNoun(labels.length)}`;
}

function historyLine(entry: ActivityEntry): string {
  const when = `- ${entry.created_at}`;
  switch (entry.kind) {
    case "system":
      return `${when} ${mention(entry.note.author)} ${oneLine(entry.note.body)}`;
    case "labels": {
      const parts = [
        entry.added.length > 0 ? `added ${labelNames(entry.added)}` : "",
        entry.removed.length > 0 ? `removed ${labelNames(entry.removed)}` : "",
      ].filter(Boolean);
      return `${when} ${mention(entry.user)} ${parts.join(" and ")}`;
    }
    case "milestone": {
      const title = `%${entry.title ?? "deleted milestone"}`;
      return `${when} ${mention(entry.user)} ${entry.action === "add" ? "changed milestone to" : "removed milestone"} ${title}`;
    }
    case "state":
      return `${when} ${mention(entry.user)} ${entry.state}${entry.source ? ` via ${entry.source}` : ""}`;
    case "comment":
      return "";
  }
}

function frontMatter(input: IssueExportInput, url: string | null): string[] {
  const { detail, issue } = input;
  const q = (value: string): string => JSON.stringify(value);
  const lines = [
    "---",
    "source: gitlab",
    `type: ${q((issue.work_item_type || "issue").toLowerCase())}`,
    `reference: ${q(`#${detail.iid}`)}`,
    `title: ${q(detail.title)}`,
    `state: ${q(stateLabel(detail.state))}`,
  ];
  if (url) lines.push(`url: ${q(url)}`);
  if (detail.author) lines.push(`author: ${q(`@${detail.author.username}`)}`);
  if (detail.assignees.length > 0) {
    lines.push(`assignees: ${JSON.stringify(detail.assignees.map((user) => `@${user.username}`))}`);
  }
  if (detail.labels.length > 0) lines.push(`labels: ${JSON.stringify(detail.labels.map((label) => label.name))}`);
  if (detail.milestone) lines.push(`milestone: ${q(detail.milestone)}`);
  if (detail.milestone_due_date) lines.push(`milestone_due_date: ${q(detail.milestone_due_date)}`);
  lines.push(`created_at: ${q(detail.created_at)}`, `updated_at: ${q(detail.updated_at)}`);
  if (detail.closed_at) lines.push(`closed_at: ${q(detail.closed_at)}`);
  lines.push(`exported_at: ${q(input.exportedAt)}`, "---");
  return lines;
}

function childLine(child: IssueItem): string {
  const details = [
    child.assignee ? `assignee: ${child.assignee}` : "",
    child.labels.length > 0 ? `labels: ${child.labels.join(", ")}` : "",
  ].filter(Boolean);
  return [
    `- #${child.iid} [${stateLabel(child.state)}] ${child.title}`,
    details.join("; "),
    child.web_url ?? "",
  ]
    .filter(Boolean)
    .join(" — ");
}

const LINK_HEADINGS: Record<string, string> = {
  relates_to: "Relates to",
  blocks: "Blocks",
  is_blocked_by: "Is blocked by",
};

function linkedSection(links: IssueLink[]): string[] {
  const groups = new Map<string, IssueLink[]>();
  for (const link of links) groups.set(link.link_type, [...(groups.get(link.link_type) ?? []), link]);
  const lines = ["## Linked items", ""];
  for (const [type, group] of groups) {
    lines.push(`### ${LINK_HEADINGS[type] ?? type}`, "");
    for (const link of group) {
      lines.push(
        [`- ${link.reference} [${stateLabel(link.state)}] ${link.title}`, link.web_url ?? ""].filter(Boolean).join(" — "),
      );
    }
    lines.push("");
  }
  return lines;
}

function mergeRequestLine(mr: IssueMergeRequest): string {
  const flags = [stateLabel(mr.state), mr.draft ? "draft" : ""].filter(Boolean).join(", ");
  const branches =
    mr.source_branch && mr.target_branch ? `source \`${mr.source_branch}\` → target \`${mr.target_branch}\`` : "";
  const pipeline = mr.pipeline_status ? `pipeline: ${mr.pipeline_status}` : "";
  const details = [branches, pipeline].filter(Boolean).join("; ");
  return [`- ${mr.full_reference} [${flags}] ${mr.title}`, details, mr.web_url ?? ""].filter(Boolean).join(" — ");
}

function developmentSection(detail: IssueDetail): string[] {
  const dev = detail.development;
  if (!dev) return [];
  const { closing_merge_requests: closing, related_merge_requests: related, related_branches: branches } = dev;
  if (closing.length + related.length + branches.length === 0) return [];
  const lines = ["## Development", ""];
  if (closing.length > 0) lines.push("### Merge requests that close this issue", "", ...closing.map(mergeRequestLine), "");
  if (related.length > 0) lines.push("### Related merge requests", "", ...related.map(mergeRequestLine), "");
  if (branches.length > 0) {
    lines.push(
      "### Branches",
      "",
      ...branches.map((b) => [`- \`${b.name}\``, b.compare_url ?? ""].filter(Boolean).join(" — ")),
      "",
    );
  }
  return lines;
}

export function buildIssueMarkdown(input: IssueExportInput): string {
  const { detail, notes, issue, children, missingChildren, attachments } = input;
  const url = detail.web_url ?? issue.web_url;
  const projectUrl = projectWebUrl(url);
  const rewrite = (text: string): string => rewriteUploads(text, projectUrl, attachments);

  const lines = [
    ...frontMatter(input, url),
    "",
    `# ${detail.title} (#${detail.iid})`,
    "",
    "This is an export of a GitLab issue, written for reading by an assistant.",
    "",
    "## Description",
    "",
  ];
  if (detail.description === undefined) {
    lines.push("_Description unavailable: the server did not send the raw Markdown._");
  } else {
    lines.push(detail.description.trim() ? rewrite(detail.description.trim()) : "_No description._");
  }
  lines.push("");

  if (issue.child_ids.length > 0) {
    lines.push("## Child items", "", ...children.map(childLine));
    if (missingChildren > 0) lines.push(`- ${missingChildren} more not in the synced dataset`);
    lines.push("");
  }
  if (detail.linked_items && detail.linked_items.length > 0) lines.push(...linkedSection(detail.linked_items));
  lines.push(...developmentSection(detail));

  lines.push("## Comments", "");
  const seen = new Set<string>();
  const comments: string[] = [];
  for (const note of notes) {
    const reply = note.discussion_id !== null && seen.has(note.discussion_id);
    if (note.discussion_id !== null) seen.add(note.discussion_id);
    if (note.system) continue;
    comments.push(`### ${mention(note.author)} — ${note.created_at}${reply ? " (reply)" : ""}`, "", rewrite(note.body.trim()), "");
  }
  lines.push(...(comments.length > 0 ? comments : ["_No comments._", ""]));

  const history = buildActivity(notes, detail.events, { filter: "history", order: "oldest" }).map(historyLine);
  if (history.length > 0) lines.push("## History", "", ...history, "");
  return `${lines.join("\n").trimEnd()}\n`;
}
