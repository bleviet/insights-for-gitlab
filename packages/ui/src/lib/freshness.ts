import type { SyncStatus } from "./types";

export type FreshnessTone = "fresh" | "aging" | "stale" | "syncing" | "error" | "unknown";

export interface Freshness {
  tone: FreshnessTone;
  label: string;
  /** The compact form for the top bar: "now", "5m", "3h", "2d", "Syncing…" or an error marker. */
  short: string;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const FRESH_LIMIT_MS = 15 * MINUTE_MS;

export function formatAge(ms: number): string {
  if (ms < MINUTE_MS) return "just now";
  if (ms < HOUR_MS) return `${Math.floor(ms / MINUTE_MS)}m ago`;
  if (ms < DAY_MS) return `${Math.floor(ms / HOUR_MS)}h ago`;
  return `${Math.floor(ms / DAY_MS)}d ago`;
}

/** `formatAge` without the word "ago": "now", "5m", "3h", "2d". */
export function formatAgeShort(ms: number): string {
  if (ms < MINUTE_MS) return "now";
  if (ms < HOUR_MS) return `${Math.floor(ms / MINUTE_MS)}m`;
  if (ms < DAY_MS) return `${Math.floor(ms / HOUR_MS)}h`;
  return `${Math.floor(ms / DAY_MS)}d`;
}

export function freshnessOf(
  sync: SyncStatus | undefined,
  nowMs: number,
  running: boolean,
): Freshness {
  if (running) return { tone: "syncing", label: "Syncing…", short: "Syncing…" };

  const syncedAtMs = sync?.last_sync_at ? Date.parse(sync.last_sync_at) : NaN;
  const ageMs = Number.isNaN(syncedAtMs) ? null : Math.max(0, nowMs - syncedAtMs);

  if (sync?.projects?.some((project) => project.last_error)) {
    return {
      tone: "error",
      label: ageMs === null ? "Sync error" : `Sync error · ${formatAge(ageMs)}`,
      short: "Error",
    };
  }
  if (ageMs === null) {
    const legacy = sync?.last_sync;
    return {
      tone: "unknown",
      label: !legacy || legacy === "Never" ? "Never synced" : `Last sync: ${legacy}`,
      short: !legacy || legacy === "Never" ? "Never" : "Synced",
    };
  }
  const short = formatAgeShort(ageMs);
  if (ageMs < FRESH_LIMIT_MS) return { tone: "fresh", label: `Updated ${formatAge(ageMs)}`, short };
  if (ageMs <= DAY_MS) return { tone: "aging", label: `Updated ${formatAge(ageMs)}`, short };
  return { tone: "stale", label: `Stale · ${formatAge(ageMs)}`, short };
}
