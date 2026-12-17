import { homedir } from "node:os";
import { posix } from "node:path";

import * as vscode from "vscode";

/**
 * Saves `text` where the user chooses: a webview cannot download files, so the
 * dashboard's rule export goes through the host. The file name is reduced to
 * its last path segment. Returns false when the user cancels the dialog.
 */
export async function saveTextFileWithDialog(fileName: string, text: string): Promise<boolean> {
  const name = posix.basename(fileName.replace(/\\/g, "/")) || "export.txt";
  const extension = posix.extname(name).slice(1);
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
  const target = await vscode.window.showSaveDialog({
    defaultUri: folder ? vscode.Uri.joinPath(folder, name) : vscode.Uri.file(posix.join(homedir().replace(/\\/g, "/"), name)),
    ...(extension ? { filters: { [extension.toUpperCase()]: [extension], "All files": ["*"] } } : {}),
    saveLabel: "Save",
  });
  if (target === undefined) return false;
  await vscode.workspace.fs.writeFile(target, new TextEncoder().encode(text));
  return true;
}

/**
 * Asks for a parent folder (the workspace folder first), creates `folderName`
 * in it and writes `files` (relative `/` paths, validated by the caller). An
 * existing folder of that name is kept and its files of the same names are
 * overwritten. Returns false when the user cancels the dialog.
 */
export async function saveFolderWithDialog(
  folderName: string,
  files: { path: string; base64: string }[],
): Promise<boolean> {
  const picked = await vscode.window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    canSelectMany: false,
    openLabel: "Save here",
    defaultUri: vscode.workspace.workspaceFolders?.[0]?.uri,
  });
  const parent = picked?.[0];
  if (parent === undefined) return false;
  const root = vscode.Uri.joinPath(parent, folderName);
  await vscode.workspace.fs.createDirectory(root);
  for (const file of files) {
    const segments = file.path.split("/");
    if (segments.length > 1) await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(root, ...segments.slice(0, -1)));
    const target = vscode.Uri.joinPath(root, ...segments);
    const temp = vscode.Uri.joinPath(root, ...segments.slice(0, -1), `${segments[segments.length - 1]}.tmp`);
    await vscode.workspace.fs.writeFile(temp, Buffer.from(file.base64, "base64"));
    await vscode.workspace.fs.rename(temp, target, { overwrite: true });
  }
  return true;
}
