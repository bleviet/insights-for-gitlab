import { getHost } from "./host";
import { saveBlob } from "./ruleFile";
import { createZip } from "./zip";

/** A file of the exported issue folder; `path` is relative to the folder. */
export interface ExportFile {
  path: string;
  data: Uint8Array<ArrayBuffer>;
}

/** Saves the files as the folder `base`. */
export type FolderSink = (base: string, files: ExportFile[]) => Promise<void>;

interface WritableLike {
  write(data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
}

interface DirectoryHandleLike {
  getDirectoryHandle(name: string, options: { create: boolean }): Promise<DirectoryHandleLike>;
  getFileHandle(name: string, options: { create: boolean }): Promise<{ createWritable(): Promise<WritableLike> }>;
}

type PickerWindow = Window & {
  showDirectoryPicker?: (options: { mode: "readwrite" }) => Promise<DirectoryHandleLike>;
};

/** The path of an upload inside the folder: the file name stays recognisable and is safe on every OS. */
export function attachmentPath(secret: string, filename: string): string {
  const prefix = `${secret.slice(0, 8)}-`;
  const name = shortenName(filename.replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f]/g, "_"), MAX_NAME_BYTES - prefix.length);
  return `attachments/${prefix}${name.replace(/[. ]+$/, (trailing) => "_".repeat(trailing.length))}`;
}

const MAX_NAME_BYTES = 200;
const MAX_EXTENSION_BYTES = 50;
const encoder = new TextEncoder();

function cutBytes(text: string, limit: number): string {
  let bytes = 0;
  let out = "";
  for (const char of text) {
    bytes += encoder.encode(char).length;
    if (bytes > limit) break;
    out += char;
  }
  return out;
}

/** Cuts the stem of `name` so the whole name fits in `limit` UTF-8 bytes; the extension stays. */
function shortenName(name: string, limit: number): string {
  if (encoder.encode(name).length <= limit) return name;
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 && encoder.encode(name.slice(dot)).length <= MAX_EXTENSION_BYTES ? name.slice(dot) : "";
  return cutBytes(name.slice(0, name.length - extension.length), limit - encoder.encode(extension).length) + extension;
}

function toBase64(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function writeFile(root: DirectoryHandleLike, file: ExportFile): Promise<void> {
  const segments = file.path.split("/");
  const name = segments.pop() ?? file.path;
  let directory = root;
  for (const segment of segments) directory = await directory.getDirectoryHandle(segment, { create: true });
  const writable = await (await directory.getFileHandle(name, { create: true })).createWritable();
  await writable.write(file.data);
  await writable.close();
}

/**
 * Decides where the folder goes: the host's folder dialog (VS Code, desktop),
 * else the browser's directory picker (asked now, because it needs the click
 * that is still active and the attachments take a while to download), else a
 * zip with the folder inside. Resolves null when the user cancels the picker.
 */
export async function openFolderSink(): Promise<FolderSink | null> {
  const saveFolder = getHost()?.capabilities.saveFolder;
  if (saveFolder) {
    return async (base, files) => {
      await saveFolder(base, files.map((file) => ({ path: file.path, base64: toBase64(file.data) })));
    };
  }
  const { showDirectoryPicker } = window as PickerWindow;
  if (showDirectoryPicker) {
    let parent: DirectoryHandleLike;
    try {
      parent = await showDirectoryPicker.call(window, { mode: "readwrite" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return null;
      throw error;
    }
    return async (base, files) => {
      const root = await parent.getDirectoryHandle(base, { create: true });
      for (const file of files) await writeFile(root, file);
    };
  }
  return async (base, files) => {
    const zip = createZip(files.map((file) => ({ name: `${base}/${file.path}`, data: file.data })));
    saveBlob(`${base}.zip`, new Blob([zip], { type: "application/zip" }));
  };
}
