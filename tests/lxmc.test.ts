import { describe, it, expect, beforeEach, vi } from "vitest";
import { createLxmc, formatOf } from "../src/lib/lxmc";

const sent: string[] = [];
beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal("navigator", { sendBeacon: (_u: string, b: Blob) => { (b as any).text().then((t: string) => sent.push(t)); return true; } });
  vi.stubGlobal("crypto", { randomUUID: () => "00000000-0000-4000-8000-000000000000" });
});
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("LXMC pilot instrumentation", () => {
  it("sends only app, type, idem, format and time", async () => {
    const l = createLxmc({ app: "willulikeit", endpoint: "https://x/api/lxmc" });
    expect(l.completed({ idem: "batch_abc12345" })).toBe(true);
    l.exported("json");
    await flush();
    const a = JSON.parse(sent[0]), b = JSON.parse(sent[1]);
    expect(Object.keys(a).sort()).toEqual(["app", "at", "idem", "type"]);
    expect(a).toMatchObject({ app: "willulikeit", type: "tool_operation_completed", idem: "batch_abc12345" });
    expect(Object.keys(b).sort()).toEqual(["app", "at", "format", "idem", "type"]);
    expect(b).toMatchObject({ type: "file_exported", format: "json" });
    expect(b.idem).toMatch(/^e-/);
  });
  it("sends nothing under Global Privacy Control, Do Not Track, or when disabled", async () => {
    vi.stubGlobal("navigator", { globalPrivacyControl: true, sendBeacon: () => { sent.push("x"); return true; } });
    expect(createLxmc({ app: "willulikeit" }).completed()).toBe(false);
    vi.stubGlobal("navigator", { doNotTrack: "1", sendBeacon: () => { sent.push("x"); return true; } });
    expect(createLxmc({ app: "willulikeit" }).completed()).toBe(false);
    vi.stubGlobal("navigator", { sendBeacon: () => { sent.push("x"); return true; } });
    expect(createLxmc({ app: "willulikeit", disabled: true }).completed()).toBe(false);
    expect(sent.length).toBe(0);
  });
  it("never throws when the transport fails", () => {
    vi.stubGlobal("navigator", { sendBeacon: () => { throw new Error("boom"); } });
    expect(createLxmc({ app: "willulikeit" }).exported("txt")).toBe(false);
  });
  it("maps download types to format categories", () => {
    expect(formatOf("application/json")).toBe("json");
    expect(formatOf("application/x-ndjson")).toBe("json");
    expect(formatOf("text/markdown")).toBe("txt");
  });
});
