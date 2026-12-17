import { beforeEach, describe, expect, it } from "vitest";

import * as vscode from "vscode";
import { saveFolderWithDialog, saveTextFileWithDialog } from "../src/files";
import { dialog } from "./vscodeMock";

beforeEach(() => {
  dialog.chosen = undefined;
  dialog.options = undefined;
  dialog.written = [];
  dialog.folder = undefined;
  dialog.openOptions = undefined;
  dialog.created = [];
});

describe("saveTextFileWithDialog", () => {
  it("writes the text where the user chose and offers the workspace folder first", async () => {
    dialog.folder = { path: "/work/repo" };
    dialog.chosen = { path: "/work/repo/rules/default.yaml" };

    expect(await saveTextFileWithDialog("default.yaml", "team: x\n")).toBe(true);

    expect(dialog.options?.defaultUri?.path).toBe("/work/repo/default.yaml");
    expect(dialog.options?.filters).toEqual({ YAML: ["yaml"], "All files": ["*"] });
    expect(dialog.written).toEqual([{ path: "/work/repo/rules/default.yaml", text: "team: x\n" }]);
  });

  it("writes nothing when the dialog is cancelled", async () => {
    expect(await saveTextFileWithDialog("default.yaml", "x")).toBe(false);
    expect(dialog.written).toEqual([]);
  });

  it("reduces the suggested name to its last path segment", async () => {
    dialog.folder = { path: "/work/repo" };
    await saveTextFileWithDialog("../../etc/passwd", "x");
    await saveTextFileWithDialog("..\\\\evil.yaml", "x");
    expect(dialog.options?.defaultUri?.path).toBe("/work/repo/evil.yaml");
  });
});

describe("saveFolderWithDialog", () => {
  const files = [
    { path: "issue.md", base64: Buffer.from("# hi").toString("base64") },
    { path: "attachments/ab12-a.pdf", base64: Buffer.from("pdf").toString("base64") },
  ];

  it("creates the folder in the chosen parent and writes the files, also the nested ones", async () => {
    dialog.folder = { path: "/work/repo" };
    dialog.chosen = { path: "/work/out" };

    expect(await saveFolderWithDialog("issue-7", files)).toBe(true);

    expect(dialog.openOptions).toMatchObject({ canSelectFolders: true, canSelectFiles: false, openLabel: "Save here" });
    expect(dialog.openOptions?.defaultUri?.path).toBe("/work/repo");
    expect(dialog.created).toEqual(["/work/out/issue-7", "/work/out/issue-7/attachments"]);
    expect(dialog.written).toEqual([
      { path: "/work/out/issue-7/issue.md", text: "# hi" },
      { path: "/work/out/issue-7/attachments/ab12-a.pdf", text: "pdf" },
    ]);
  });

  it("writes each file to a temp name first and renames it into place", async () => {
    dialog.chosen = { path: "/work/out" };
    const renames: string[] = [];
    const fs = vscode.workspace.fs;
    const original = fs.rename;
    fs.rename = async (from, to, options) => {
      renames.push(`${from.path} -> ${to.path}`);
      return original(from, to, options);
    };
    try {
      await saveFolderWithDialog("issue-7", files);
    } finally {
      fs.rename = original;
    }
    expect(renames).toEqual([
      "/work/out/issue-7/issue.md.tmp -> /work/out/issue-7/issue.md",
      "/work/out/issue-7/attachments/ab12-a.pdf.tmp -> /work/out/issue-7/attachments/ab12-a.pdf",
    ]);
  });

  it("writes nothing when the dialog is cancelled", async () => {
    expect(await saveFolderWithDialog("issue-7", files)).toBe(false);
    expect(dialog.created).toEqual([]);
    expect(dialog.written).toEqual([]);
  });
});
