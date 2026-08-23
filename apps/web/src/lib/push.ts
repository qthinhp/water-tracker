// Web Push opt-in. The browser hands us an endpoint + keys; we store them so
// the nightly job can reach this device. iOS only allows this once the site is
// installed to the home screen, which is why the install card matters.

import { supabase } from "./supabase";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? "";

// Returns Uint8Array<ArrayBuffer> (not ArrayBufferLike) so it satisfies
// BufferSource for applicationServerKey.
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function keyToBase64(key: ArrayBuffer | null): string {
  if (!key) return "";
  return btoa(String.fromCharCode(...new Uint8Array(key)));
}

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function pushConfigured(): boolean {
  return VAPID_PUBLIC_KEY.length > 0;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/** Ask permission, subscribe, and store the subscription. Returns an error string or null. */
export async function enablePush(): Promise<string | null> {
  if (!pushSupported()) return "This browser can't do notifications yet.";
  if (!pushConfigured()) return "Notifications aren't configured on the server yet.";

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied"
      ? "Notifications are blocked — enable them for this site in your browser settings."
      : "Notifications weren't allowed.";
  }

  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Please sign in first.";

  // Via RPC: endpoints are globally unique, so when a second person signs in
  // on the same browser their subscription must replace the first one's.
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: keyToBase64(sub.getKey("p256dh")),
    p_auth: keyToBase64(sub.getKey("auth")),
    p_user_agent: navigator.userAgent.slice(0, 200),
  });
  return error ? error.message : null;
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Fires a notification straight from the service worker — proves the plumbing
 *  works on this device without waiting for the evening job. */
export async function sendTestNotification(): Promise<string | null> {
  if (!pushSupported()) return "This browser can't do notifications yet.";
  if (Notification.permission !== "granted") {
    const p = await Notification.requestPermission();
    if (p !== "granted") return "Notifications weren't allowed.";
  }
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification("Water Tracker", {
    body: "🐱 Test complete — Bubbles will check in on you tonight!",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: "test",
  });
  return null;
}
