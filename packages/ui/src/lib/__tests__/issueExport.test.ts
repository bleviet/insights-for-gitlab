import { describe, expect, it } from "vitest";
import { buildIssueMarkdown, exportFileBase, findUploads, projectWebUrl, type IssueExportInput } from "../issueExport";
import type { IssueDetail, IssueItem, IssueNote } from "../types";

const SECRET = "0123456789abcdef0123456789abcdef";
const URL_BASE = "https://gitlab.example.com/g/p";

const issue = {
  iid: 7,
  project_id: 3,
  title: "Login fails on Safari",
  state: "opened",
  work_item_type: "ISSUE",
  child_ids: [],
  web_url: `${URL_BASE}/-/issues/7`,
  assignee: "",
  labels: [],
} as unknown as IssueItem;

function note(id: number, overrides: Partial<IssueNote> = {}): IssueNote {
  return {
    id: `n${id}`,
    note_id: id,
    discussion_id: `d${id}`,
    author: { name: "Bo", username: "bo", avatar_url: null, web_url: null },
    body: `body ${id}`,
    body_html: "",
    system: false,
    created_at: `2026-01-0${id}T00:00:00Z`,
    can_edit: false,
    ...overrides,
  };
}

function detail(overrides: Partial<IssueDetail> = {}): IssueDetail {
  return {
    project_id: 3,
    iid: 7,
    title: issue.title,
    state: "opened",
    web_url: issue.web_url,
    description: "Steps",
    description_html: "<p>Steps</p>",
    author: { name: "Ada", username: "ada", avatar_url: null, web_url: null },
    assignees: [{ name: "Cy", username: "cy", avatar_url: null, web_url: null }],
    labels: [{ name: "bug", color: "#f00", text_color: "#fff" }],
    milestone: "M1",
    milestone_due_date: "2026-03-01",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    closed_at: null,
    linked_items: null,
    events: null,
    development: null,
    participants: null,
    notes: [],
    notes_truncated: false,
    notes_cursor: null,
    ...overrides,
  };
}

function build(overrides: Partial<IssueExportInput> = {}): string {
  return buildIssueMarkdown({
    detail: detail(),
    notes: [],
    issue,
    children: [],
    missingChildren: 0,
    exportedAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  });
}

describe("projectWebUrl", () => {
  it("cuts the issue path", () => {
    expect(projectWebUrl(`${URL_BASE}/-/issues/7`)).toBe(URL_BASE);
    expect(projectWebUrl(`${URL_BASE}/-/work_items/7`)).toBe(URL_BASE);
    expect(projectWebUrl(null)).toBeNull();
    expect(projectWebUrl("https://x/y")).toBeNull();
  });
});

describe("findUploads", () => {
  it("finds relative and absolute uploads in images and links, decoding the file name", () => {
    const md = `![a](/uploads/${SECRET}/my%20pic.png) and [doc](${URL_BASE}/uploads/${SECRET}/doc.pdf) [x](https://e.com/y)`;
    expect(findUploads(md)).toEqual([
      { secret: SECRET, filename: "my pic.png" },
      { secret: SECRET, filename: "doc.pdf" },
    ]);
  });
});

describe("upload rewriting", () => {
  it("finds and rewrites reference-style definitions and HTML image sources", () => {
    const md = [
      `[ref]: /uploads/${SECRET}/r.png`,
      `<img src="/uploads/${SECRET}/h.png" width="10"> <img src='/uploads/${SECRET}/s.png'>`,
    ].join("\n");
    expect(findUploads(md).map((u) => u.filename)).toEqual(["r.png", "h.png", "s.png"]);

    const attachments = new Map([[`${SECRET}/h.png`, "attachments/01234567-h.png"]]);
    const out = build({ detail: detail({ description: md }), attachments });
    expect(out).toContain(`[ref]: ${URL_BASE}/uploads/${SECRET}/r.png`);
    expect(out).toContain('<img src="attachments/01234567-h.png" width="10">');
    expect(out).toContain(`<img src='${URL_BASE}/uploads/${SECRET}/s.png'>`);
  });
});

describe("exportFileBase", () => {
  it("slugs the title and caps it at 50 characters", () => {
    expect(exportFileBase({ iid: 7, title: "Login fails on Safari!" })).toBe("issue-7-login-fails-on-safari");
    expect(exportFileBase({ iid: 7, title: "x".repeat(80) })).toBe(`issue-7-${"x".repeat(50)}`);
  });
});

describe("buildIssueMarkdown", () => {
  it("writes the front matter and omits empty optional keys", () => {
    const md = build();
    expect(md).toContain('type: "issue"');
    expect(md).toContain('reference: "#7"');
    expect(md).toContain('title: "Login fails on Safari"');
    expect(md).toContain('author: "@ada"');
    expect(md).toContain('assignees: ["@cy"]');
    expect(md).toContain('labels: ["bug"]');
    expect(md).toContain('milestone_due_date: "2026-03-01"');
    expect(md).toContain('exported_at: "2026-02-01T00:00:00.000Z"');
    expect(md).not.toContain("closed_at");
    expect(md).not.toContain("null");
    expect(md).toContain("# Login fails on Safari (#7)");
  });

  it("rewrites uploads to absolute links or attachment paths, also in comments", () => {
    const body = `![s](/uploads/${SECRET}/a.png) ![t](/uploads/${"f".repeat(32)}/b.png)`;
    const notes = [note(1, { body: `see ![s](/uploads/${SECRET}/a.png)` })];
    const attachments = new Map([[`${SECRET}/a.png`, "attachments/01234567-a.png"]]);

    const plain = build({ detail: detail({ description: body }), notes });
    expect(plain).toContain(`![s](${URL_BASE}/uploads/${SECRET}/a.png)`);
    expect(plain).toContain(`see ![s](${URL_BASE}/uploads/${SECRET}/a.png)`);

    const zipped = build({ detail: detail({ description: body }), notes, attachments });
    expect(zipped).toContain("![s](attachments/01234567-a.png)");
    expect(zipped).toContain(`![t](${URL_BASE}/uploads/${"f".repeat(32)}/b.png)`);
    expect(zipped).toContain("see ![s](attachments/01234567-a.png)");
  });

  it("encodes attachment paths so parentheses and hashes keep the link intact", () => {
    const body = `![a](/uploads/${SECRET}/shot%20%281%29.png) [l](/uploads/${SECRET}/log%232.txt)`;
    const attachments = new Map([
      [`${SECRET}/shot (1).png`, "attachments/01234567-shot (1).png"],
      [`${SECRET}/log#2.txt`, "attachments/01234567-log#2.txt"],
    ]);
    const md = build({ detail: detail({ description: body }), attachments });
    expect(md).toContain("![a](attachments/01234567-shot%20%281%29.png)");
    expect(md).toContain("[l](attachments/01234567-log%232.txt)");
  });

  it("says so when there is no description or comment, and notes a missing raw description", () => {
    const md = build({ detail: detail({ description: "" }) });
    expect(md).toContain("_No description._");
    expect(md).toContain("_No comments._");
    expect(build({ detail: detail({ description: undefined }) })).toContain("Description unavailable");
  });

  it("lists comments with reply markers and system notes under History", () => {
    const md = build({
      notes: [
        note(1, { discussion_id: "d" }),
        note(2, { discussion_id: "d", body: "reply text" }),
        note(3, { system: true, body: "added ~bug\nlabel", discussion_id: "s" }),
      ],
    });
    expect(md).toContain("### @bo — 2026-01-01T00:00:00Z\n\nbody 1");
    expect(md).toContain("### @bo — 2026-01-02T00:00:00Z (reply)\n\nreply text");
    expect(md).toContain("## History\n\n- 2026-01-03T00:00:00Z @bo added ~bug label");
    expect(md.indexOf("## Comments")).toBeLessThan(md.indexOf("## History"));
    expect(build()).not.toContain("## History");
  });

  it("shows the state as open and merges resource events into History in time order", () => {
    const user = { name: "Bo", username: "bo", avatar_url: null, web_url: null };
    const md = build({
      detail: detail({
        events: [
          { id: 1, kind: "label", action: "add", label: { name: "bug", color: "", text_color: "" }, user, created_at: "2026-01-02T00:00:00Z" },
          { id: 2, kind: "milestone", action: "add", milestone: { title: "M2" }, user, created_at: "2026-01-04T00:00:00Z" },
          { id: 3, kind: "state", state: "closed", source: null, user, created_at: "2026-01-05T00:00:00Z" },
        ],
      }),
      notes: [note(3, { system: true, body: "changed title", discussion_id: "s" })],
    });
    expect(md).toContain('state: "open"');
    expect(md).toContain(
      [
        "## History",
        "",
        "- 2026-01-02T00:00:00Z @bo added ~bug label",
        "- 2026-01-03T00:00:00Z @bo changed title",
        "- 2026-01-04T00:00:00Z @bo changed milestone to %M2",
        "- 2026-01-05T00:00:00Z @bo closed",
      ].join("\n"),
    );
  });

  it("lists child items and the number missing from the dataset", () => {
    const child = {
      iid: 9,
      title: "Fix cookie",
      state: "closed",
      assignee: "Ada",
      labels: ["a", "b"],
      web_url: `${URL_BASE}/-/issues/9`,
    } as unknown as IssueItem;
    const md = build({
      issue: { ...issue, child_ids: [9, 10, 11] },
      children: [child],
      missingChildren: 2,
    });
    expect(md).toContain(`- #9 [closed] Fix cookie — assignee: Ada; labels: a, b — ${URL_BASE}/-/issues/9`);
    expect(md).toContain("- 2 more not in the synced dataset");
    expect(build()).not.toContain("## Child items");
  });

  it("groups linked items by type", () => {
    const link = (iid: number, link_type: string) => ({
      issue_link_id: iid,
      project_id: 3,
      iid,
      title: `L${iid}`,
      state: "opened",
      web_url: `${URL_BASE}/-/issues/${iid}`,
      reference: `#${iid}`,
      link_type,
    });
    const md = build({ detail: detail({ linked_items: [link(1, "relates_to"), link(2, "is_blocked_by"), link(3, "relates_to")] }) });
    expect(md).toContain(`### Relates to\n\n- #1 [open] L1 — ${URL_BASE}/-/issues/1\n- #3 [open] L3`);
    expect(md).toContain("### Is blocked by\n\n- #2 [open] L2");
    expect(build({ detail: detail({ linked_items: [] }) })).not.toContain("## Linked items");
  });

  it("writes the development section and omits it when empty", () => {
    const mr = {
      iid: 4,
      title: "Fix it",
      state: "opened" as const,
      draft: true,
      web_url: `${URL_BASE}/-/merge_requests/4`,
      reference: "!4",
      full_reference: "g/p!4",
      source_branch: "fix",
      target_branch: "main",
      pipeline_status: "success",
    };
    const md = build({
      detail: detail({
        development: {
          closing_merge_requests: [mr],
          related_merge_requests: [],
          related_branches: [{ name: "fix", compare_url: `${URL_BASE}/-/compare/main...fix` }],
        },
      }),
    });
    expect(md).toContain("### Merge requests that close this issue");
    expect(md).toContain(
      `- g/p!4 [open, draft] Fix it — source \`fix\` → target \`main\`; pipeline: success — ${URL_BASE}/-/merge_requests/4`,
    );
    expect(md).not.toContain("### Related merge requests");
    expect(md).toContain(`### Branches\n\n- \`fix\` — ${URL_BASE}/-/compare/main...fix`);
    const empty = { closing_merge_requests: [], related_merge_requests: [], related_branches: [] };
    expect(build({ detail: detail({ development: empty }) })).not.toContain("## Development");
  });
});
