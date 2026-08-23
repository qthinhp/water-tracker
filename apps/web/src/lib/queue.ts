// Offline-first scan queue (localStorage). Mirrors the mobile design:
// scans are saved locally FIRST, then synced; each carries a client_event_id
// and the server's unique index makes retries impossible to double-count.

import { supabase } from "./supabase";

import { rememberScan } from "./scanGuard";

const KEY = "scan-queue-v1";

export type QueuedScan = {
  clientEventId: string;
  shortCode: string;
  valueMl: number | null;
  occurredAt: string;
  source: "nfc" | "qr" | "manual";
};

function load(): QueuedScan[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function save(items: QueuedScan[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function enqueueScan(shortCode: string, source: QueuedScan["source"] = "nfc"): string {
  const item: QueuedScan = {
    clientEventId: crypto.randomUUID(),
    shortCode,
    valueMl: null,
    occurredAt: new Date().toISOString(),
    source,
  };
  save([...load(), item]);
  rememberScan(shortCode);
  void flushQueue();
  return item.clientEventId;
}

/** The ¾/½/¼ adjuster — works whether or not the scan has synced yet. */
export async function adjustScan(clientEventId: string, valueMl: number) {
  const items = load();
  const pending = items.find((i) => i.clientEventId === clientEventId);
  if (pending) {
    pending.valueMl = valueMl;
    save(items);
    void flushQueue();
    return;
  }
  await supabase.from("events").update({ value: valueMl }).eq("client_event_id", clientEventId);
}

export async function removeScan(clientEventId: string) {
  save(load().filter((i) => i.clientEventId !== clientEventId));
  await supabase.from("events").delete().eq("client_event_id", clientEventId);
}

let flushing = false;

export async function flushQueue(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    let items = load();
    for (const item of [...items]) {
      const { error } = await supabase.rpc("log_bottle_scan", {
        p_short_code: item.shortCode,
        p_client_event_id: item.clientEventId,
        p_occurred_at: item.occurredAt,
        p_value_ml: item.valueMl,
        p_source: item.source,
      });
      if (error) {
        // 23514 = check violation, P0001 = a raise from one of our RPCs.
        // Both mean the server will never accept this item, so retrying it
        // forever would wedge the queue behind it.
        const permanent =
          error.code === "23514" ||
          error.code === "P0001" ||
          error.message.includes("bottle not linked");
        if (permanent) {
          items = items.filter((i) => i.clientEventId !== item.clientEventId);
          save(items);
        }
        continue; // otherwise assume network/auth: retry on next flush
      }
      items = items.filter((i) => i.clientEventId !== item.clientEventId);
      save(items);
    }
  } finally {
    flushing = false;
  }
}

export function pendingCount(): number {
  return load().length;
}

// Sync whenever connectivity returns or the tab comes back.
window.addEventListener("online", () => void flushQueue());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void flushQueue();
});
