import { ApiError, type Client, type Entry, type InstalledSizeReport } from "@quiverlauncher/api";

const KEY = "quiver.installedSizeReported";
const MIN_BYTES = 1024;
const MAX_KEPT = 200;

function reported(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(kept) ? kept.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/**
 * After installing a catalog app: sends its clean unpacked byte size to quiverlauncher.com
 * once per (app, os, version). Never blocks or throws in the way of installing.
 */
export async function reportInstalledSize(
  entry: Pick<Entry, "id" | "slug" | "catalogId">,
  report: InstalledSizeReport,
  send: Client["installedSize"],
): Promise<boolean> {
  if (!entry.slug || !report.version.trim() || !Number.isSafeInteger(report.bytes) || report.bytes < MIN_BYTES) {
    return false;
  }
  const key = `${entry.id}@${report.os}@${report.version}`;
  if (reported().includes(key)) return false;
  try {
    await send(entry, report);
  } catch (error) {
    // Retry next time unless the site explicitly rejected the payload itself.
    if (!(error instanceof ApiError) || error.status !== 400) return false;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify([...reported().slice(-(MAX_KEPT - 1)), key]));
  } catch {
    // Not persisted: may report again on a future reinstall.
  }
  return true;
}
