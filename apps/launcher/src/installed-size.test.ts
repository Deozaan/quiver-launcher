import { beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "@quiverlauncher/api";
import { reportInstalledSize } from "./installed-size";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  });
});

test("reports unpacked install size once per app, os and version", async () => {
  const send = vi.fn(async () => {});
  const entry = { id: "e1", slug: "sample-port", catalogId: "qcat_1" };
  const report = { os: "windows" as const, arch: "x64" as const, version: "v0.5.3", bytes: 163_000_000 };

  expect(await reportInstalledSize(entry, report, send)).toBe(true);
  expect(await reportInstalledSize(entry, report, send)).toBe(false);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(entry, report);

  // A new version reports again.
  expect(await reportInstalledSize(entry, { ...report, version: "v0.5.4" }, send)).toBe(true);
  expect(send).toHaveBeenCalledTimes(2);
});

test("skips invalid sizes or missing slugs without calling the API", async () => {
  const send = vi.fn(async () => {});
  expect(await reportInstalledSize({ id: "e1", slug: "" }, { os: "windows", version: "v1", bytes: 100_000 }, send)).toBe(false);
  expect(await reportInstalledSize({ id: "e1", slug: "game" }, { os: "windows", version: "v1", bytes: 500 }, send)).toBe(false);
  expect(send).not.toHaveBeenCalled();
});

test("retries after transient errors, but stops retrying after a 400 refusal", async () => {
  const entry = { id: "e1", slug: "sample-port" };
  const report = { os: "linux" as const, version: "v1.0", bytes: 50_000_000 };

  const transient = vi.fn(async () => {
    throw new ApiError(503, "Busy");
  });
  expect(await reportInstalledSize(entry, report, transient)).toBe(false);
  expect(await reportInstalledSize(entry, report, transient)).toBe(false);
  expect(transient).toHaveBeenCalledTimes(2);

  const refused = vi.fn(async () => {
    throw new ApiError(400, "Invalid");
  });
  expect(await reportInstalledSize(entry, report, refused)).toBe(true);
  expect(await reportInstalledSize(entry, report, refused)).toBe(false);
  expect(refused).toHaveBeenCalledTimes(1);
});
