// Double-scan guard. Pure localStorage logic, no dependencies — a phone can
// fire two reads from one physical tap, and people re-tap "to be sure".

const LAST_SCAN_KEY = "last-scan-v1";

/** Re-taps inside this window ask before logging a second bottle. */
export const DOUBLE_SCAN_SECONDS = 90;

function lastScans(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(LAST_SCAN_KEY) ?? "{}");
  } catch {
    return {};
  }
}

/** Seconds since this bottle was last logged on this device, or null. */
export function secondsSinceLastScan(shortCode: string): number | null {
  const at = lastScans()[shortCode];
  return at ? Math.max(0, Math.round((Date.now() - at) / 1000)) : null;
}

export function rememberScan(shortCode: string): void {
  const map = lastScans();
  map[shortCode] = Date.now();
  // keep only the handful of bottles used recently
  const fresh = Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 20);
  localStorage.setItem(LAST_SCAN_KEY, JSON.stringify(Object.fromEntries(fresh)));
}

/** Forget the last scan — used when an accidental log is undone. */
export function forgetLastScan(shortCode: string): void {
  const map = lastScans();
  delete map[shortCode];
  localStorage.setItem(LAST_SCAN_KEY, JSON.stringify(map));
}
