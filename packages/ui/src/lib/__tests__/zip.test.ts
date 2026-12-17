import { describe, expect, it } from "vitest";
import { createZip, crc32 } from "../zip";

describe("crc32", () => {
  it("matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("createZip", () => {
  const entries = [
    { name: "a.md", data: new TextEncoder().encode("hello") },
    { name: "attachments/é.png", data: new Uint8Array([1, 2, 3, 4]) },
  ];
  const zip = createZip(entries);
  const view = new DataView(zip.buffer);

  it("ends with a record that counts the entries", () => {
    const end = zip.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 8, true)).toBe(2);
    expect(view.getUint16(end + 10, true)).toBe(2);
  });

  it("lists the entries in the central directory with UTF-8 names", () => {
    const end = zip.length - 22;
    let pos = view.getUint32(end + 16, true);
    const decoder = new TextDecoder();
    const names: string[] = [];
    for (let i = 0; i < 2; i++) {
      expect(view.getUint32(pos, true)).toBe(0x02014b50);
      expect(view.getUint16(pos + 8, true) & 0x0800).toBe(0x0800);
      const nameLength = view.getUint16(pos + 28, true);
      names.push(decoder.decode(zip.subarray(pos + 46, pos + 46 + nameLength)));
      pos += 46 + nameLength;
    }
    expect(names).toEqual(["a.md", "attachments/é.png"]);
  });

  it("stores the data at the local header offset of each entry", () => {
    const end = zip.length - 22;
    const central = view.getUint32(end + 16, true);
    const offset = view.getUint32(central + 42, true);
    expect(view.getUint32(offset, true)).toBe(0x04034b50);
    expect(view.getUint16(offset + 8, true)).toBe(0);
    expect(view.getUint32(offset + 14, true)).toBe(crc32(entries[0]?.data ?? new Uint8Array()));
    const size = view.getUint32(offset + 18, true);
    const start = offset + 30 + view.getUint16(offset + 26, true);
    expect(new TextDecoder().decode(zip.subarray(start, start + size))).toBe("hello");
  });
});
