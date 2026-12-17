/**
 * A hand-written stand-in for the `vscode` module, aliased in `vitest.config.ts`.
 * It implements only what the tested modules touch.
 */

export enum TreeItemCollapsibleState {
  None = 0,
  Collapsed = 1,
  Expanded = 2,
}

export enum ColorThemeKind {
  Light = 1,
  Dark = 2,
  HighContrast = 3,
  HighContrastLight = 4,
}

export class TreeItem {
  id?: string;
  description?: string;
  tooltip?: string;
  command?: { command: string; title: string; arguments?: unknown[] };

  constructor(
    public label: string,
    public collapsibleState: TreeItemCollapsibleState = TreeItemCollapsibleState.None,
  ) {}
}

export class EventEmitter<T> {
  private readonly listeners = new Set<(value: T) => void>();

  readonly event = (listener: (value: T) => void): { dispose(): void } => {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  };

  fire(value: T): void {
    for (const listener of this.listeners) listener(value);
  }

  dispose(): void {
    this.listeners.clear();
  }
}

interface FakeExtension {
  isActive: boolean;
  exports: unknown;
  activate(): Promise<unknown>;
}

let gitExtension: FakeExtension | undefined;

/** Test hook: the extension `vscode.extensions.getExtension("vscode.git")` returns. */
export function setGitExtension(extension: FakeExtension | undefined): void {
  gitExtension = extension;
}

export const extensions = {
  getExtension: (id: string): FakeExtension | undefined =>
    id === "vscode.git" ? gitExtension : undefined,
};

export const Uri = {
  parse: (value: string) => ({ fsPath: value, path: value, toString: () => value }),
  file: (path: string) => ({ fsPath: path, path, toString: () => `file://${path}` }),
  joinPath: (base: { path: string }, ...parts: string[]) => {
    const path = [base.path, ...parts].join("/");
    return { fsPath: path, path, toString: () => `file://${path}` };
  },
};

export interface SaveDialogOptions {
  defaultUri?: { path: string };
  filters?: Record<string, string[]>;
  saveLabel?: string;
}

export interface OpenDialogOptions {
  canSelectFolders?: boolean;
  canSelectFiles?: boolean;
  openLabel?: string;
  defaultUri?: { path: string };
}

/** Test hooks for the save dialog and the file system. */
export const dialog = {
  chosen: undefined as { path: string } | undefined,
  options: undefined as SaveDialogOptions | undefined,
  openOptions: undefined as OpenDialogOptions | undefined,
  created: [] as string[],
  written: [] as { path: string; text: string }[],
  folder: undefined as { path: string } | undefined,
};

export const window = {
  showOpenDialog: async (options: OpenDialogOptions) => {
    dialog.openOptions = options;
    return dialog.chosen ? [dialog.chosen] : undefined;
  },
  showSaveDialog: async (options: SaveDialogOptions) => {
    dialog.options = options;
    return dialog.chosen;
  },
};

export const workspace = {
  get workspaceFolders() {
    return dialog.folder ? [{ uri: dialog.folder }] : undefined;
  },
  fs: {
    createDirectory: async (uri: { path: string }) => {
      dialog.created.push(uri.path);
    },
    writeFile: async (uri: { path: string }, bytes: Uint8Array) => {
      dialog.written.push({ path: uri.path, text: new TextDecoder().decode(bytes) });
    },
    rename: async (from: { path: string }, to: { path: string }, options?: { overwrite?: boolean }) => {
      const entry = dialog.written.find((file) => file.path === from.path);
      if (!entry) throw new Error(`rename: ${from.path} was not written`);
      if (options?.overwrite !== true) throw new Error("rename: overwrite is required");
      entry.path = to.path;
    },
  },
};

export class McpHttpServerDefinition {
  constructor(
    public readonly label: string,
    public readonly uri: { toString(): string },
    public readonly headers: Record<string, string> = {},
  ) {}
}

/** Test hook: the providers `lm.registerMcpServerDefinitionProvider` received, by id. */
export const mcpProviders = new Map<string, unknown>();

export const lm = {
  registerMcpServerDefinitionProvider: (id: string, provider: unknown) => {
    mcpProviders.set(id, provider);
    return { dispose: () => mcpProviders.delete(id) };
  },
};
