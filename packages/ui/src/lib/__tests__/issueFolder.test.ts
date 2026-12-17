import { afterEach, describe, expect, it, vi } from "vitest";
import { setHost } from "../host";
import type { InsightsHost } from "../host";
import { attachmentPath, openFolderSink } from "../issueFolder";

afterEach(() => {
  setHost(null);
  Reflect.deleteProperty(window, "showDirectoryPicker");
});

describe("attachmentPath", () => {
  it("prefixes the first eight characters of the secret and keeps the name", () => {
    expect(attachmentPath("0123456789abcdef0123456789abcdef", "my shot.png")).toBe("attachments/01234567-my shot.png");
  });

  it("replaces characters that are not allowed in a file name", () => {
    expect(attachmentPath("0123456789abcdef0123456789abcdef", 'a:b*c?"d<e>|f\u0001.txt')).toBe(
      "attachments/01234567-a_b_c__d_e__f_.txt",
    );
  });
});

describe("attachmentPath limits", () => {
  const secret = "0123456789abcdef0123456789abcdef";
  const bytes = (text: string): number => new TextEncoder().encode(text).length;

  it("shortens a long ASCII name and keeps the extension", () => {
    const path = attachmentPath(secret, `${"a".repeat(400)}.png`);
    expect(path.endsWith(".png")).toBe(true);
    expect(bytes(path.slice("attachments/".length))).toBe(200);
  });

  it("shortens a long CJK name by bytes without splitting a character", () => {
    const path = attachmentPath(secret, `${"日".repeat(200)}.pdf`);
    const name = path.slice("attachments/".length);
    expect(bytes(name)).toBeLessThanOrEqual(200);
    expect(name).not.toContain("\uFFFD");
    expect(name.endsWith(".pdf")).toBe(true);
  });

  it("replaces trailing dots and spaces and C1 control characters", () => {
    expect(attachmentPath(secret, "a. . ")).toBe("attachments/01234567-a____");
    expect(attachmentPath(secret, "x.. ")).toBe("attachments/01234567-x___");
    expect(attachmentPath(secret, "a\u007fb\u0085c")).toBe("attachments/01234567-a_b_c");
  });
});

describe("openFolderSink", () => {
  const data = new Uint8Array([1, 2, 3]);

  it("encodes a large file for the host without overflowing the call stack", async () => {
    const saveFolder = vi.fn(async () => true);
    setHost({ kind: "vscode", capabilities: { saveFolder } } as unknown as InsightsHost);
    const big = new Uint8Array(300_000).fill(65);

    const sink = await openFolderSink();
    await sink?.("base", [{ path: "attachments/big.bin", data: big }]);

    const files = (saveFolder.mock.calls[0] as unknown as [string, { path: string; base64: string }[]])[1];
    expect(atob(files[0]?.base64 ?? "").length).toBe(300_000);
  });

  it("creates the folder and the nested directory with the picker", async () => {
    const created: string[] = [];
    const root = {
      getDirectoryHandle: async (name: string) => {
        created.push(name);
        return root;
      },
      getFileHandle: async () => ({ createWritable: async () => ({ write: async () => {}, close: async () => {} }) }),
    };
    Object.defineProperty(window, "showDirectoryPicker", { value: async () => root, configurable: true });

    const sink = await openFolderSink();
    await sink?.("base", [
      { path: "base.md", data },
      { path: "attachments/a.bin", data },
    ]);

    expect(created).toEqual(["base", "attachments"]);
  });

  it("passes other picker errors on", async () => {
    Object.defineProperty(window, "showDirectoryPicker", {
      value: async () => {
        throw new DOMException("no gesture", "SecurityError");
      },
      configurable: true,
    });
    await expect(openFolderSink()).rejects.toThrow("no gesture");
  });
});
