import { useEffect, useRef, useState } from "react";
import { Check, Download, Sparkles } from "lucide-react";
import { fetchIssueNotesBefore, fetchIssueUpload } from "../lib/api";
import { getHost } from "../lib/host";
import { attachmentKey, buildIssueMarkdown, exportFileBase, findUploads } from "../lib/issueExport";
import { prependNotes } from "../lib/activity";
import { downloadTextFile, saveBlob } from "../lib/ruleFile";
import type { IssueDetail, IssueItem, IssueNote } from "../lib/types";
import { createZip, type ZipEntry } from "../lib/zip";

interface IssueExportActionsProps {
  detail: IssueDetail;
  issue: IssueItem;
  issues: IssueItem[];
}

async function allNotes(detail: IssueDetail): Promise<IssueNote[]> {
  let current = detail;
  while (current.notes_truncated && current.notes_cursor) {
    current = prependNotes(current, await fetchIssueNotesBefore(detail.project_id, detail.iid, current.notes_cursor));
  }
  return current.notes;
}

export function IssueExportActions({ detail, issue, issues }: IssueExportActionsProps) {
  const [busy, setBusy] = useState<"copy" | "download" | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copiedTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  const build = (notes: IssueNote[], attachments?: Map<string, string>) => {
    const children = issues.filter((i) => i.project_id === issue.project_id && issue.child_ids.includes(i.iid));
    return buildIssueMarkdown({
      detail,
      notes,
      issue,
      children,
      missingChildren: issue.child_ids.length - children.length,
      exportedAt: new Date().toISOString(),
      attachments,
    });
  };

  const run = async (kind: "copy" | "download", action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export the issue");
    } finally {
      setBusy(null);
    }
  };

  const copy = () =>
    run("copy", async () => {
      if (!navigator.clipboard) throw new Error("Copying is not available here.");
      // Safari and Firefox accept the write only when it starts inside the click, so it gets a promise.
      const markdown = allNotes(detail).then((notes) => build(notes));
      if (typeof ClipboardItem === "undefined") {
        await navigator.clipboard.writeText(await markdown);
      } else {
        const blob = markdown.then((text) => new Blob([text], { type: "text/plain" }));
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      }
      setCopied(true);
      window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(false), 2000);
    });

  const download = () =>
    run("download", async () => {
      const base = exportFileBase(issue);
      const notes = await allNotes(detail);
      const attachments = new Map<string, string>();
      const files: ZipEntry[] = [];
      if (!getHost()) {
        const text = [detail.description ?? "", ...notes.map((n) => n.body)].join("\n");
        for (const upload of findUploads(text)) {
          const key = attachmentKey(upload.secret, upload.filename);
          if (attachments.has(key)) continue;
          try {
            const blob = await fetchIssueUpload(detail.project_id, upload.secret, upload.filename);
            const path = `attachments/${upload.secret.slice(0, 8)}-${upload.filename}`;
            files.push({ name: path, data: new Uint8Array(await blob.arrayBuffer()) });
            attachments.set(key, path);
          } catch {
            continue;
          }
        }
      }
      const markdown = build(notes, attachments);
      if (files.length === 0) {
        await downloadTextFile(`${base}.md`, markdown, "text/markdown");
        return;
      }
      const zip = createZip([{ name: `${base}.md`, data: new TextEncoder().encode(markdown) }, ...files]);
      saveBlob(`${base}.zip`, new Blob([zip], { type: "application/zip" }));
    });

  return (
    <div className="issue-host-actions">
      <button
        type="button"
        className="insights-btn-secondary settings-btn-small"
        disabled={busy !== null}
        onClick={() => void copy()}
      >
        {copied ? <Check size={12} aria-hidden="true" /> : <Sparkles size={12} aria-hidden="true" />}
        <span>{busy === "copy" ? "Copying…" : copied ? "Copied" : "Copy for AI"}</span>
      </button>
      <button
        type="button"
        className="insights-btn-secondary settings-btn-small"
        disabled={busy !== null}
        onClick={() => void download()}
      >
        <Download size={12} aria-hidden="true" />
        <span>{busy === "download" ? "Preparing…" : "Download for AI"}</span>
      </button>
      {error && (
        <span className="settings-error-text" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
