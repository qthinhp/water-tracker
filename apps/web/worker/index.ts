// Cloudflare Worker for Water Tracker.
//
//  fetch     — serves the built site (static assets + SPA fallback)
//  scheduled — every 15 minutes, sends the evening check-in to anyone whose
//              local notify time has just passed (Supabase decides who is due;
//              see due_daily_summaries in migration 0004)
//
// Secrets (Worker Settings → Variables and Secrets):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT

import { sendPush, type PushSubscription } from "./webpush";

type Env = {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
};

type DueRow = { user_id: string; local_date: string; total: number; goal: number | null };

const WINDOW_MINUTES = 15;

function api(env: Env, path: string, init: RequestInit = {}) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

function summaryText(total: number, goal: number | null): { title: string; body: string } {
  const l = (n: number) => `${(n / 1000).toFixed(1)}L`;
  if (!goal) {
    return {
      title: "Today's water",
      body: `You logged ${l(total)} today. Set a daily goal to start rescuing Bubbles!`,
    };
  }
  if (total >= goal) {
    return {
      title: "You saved Bubbles! 🏆",
      body: `${l(total)} of ${l(goal)} — she's safe and dry tonight. 🐱`,
    };
  }
  return {
    title: "Bubbles is still waiting 🥺",
    body: `${l(total)} of ${l(goal)} today. One more bottle before bed?`,
  };
}

async function runDailySummaries(env: Env): Promise<{ sent: number; dropped: number }> {
  const vapid = {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
    subject: env.VAPID_SUBJECT || "mailto:hello@example.com",
  };

  const dueRes = await api(env, "rpc/due_daily_summaries", {
    method: "POST",
    body: JSON.stringify({ p_window_minutes: WINDOW_MINUTES }),
  });
  if (!dueRes.ok) throw new Error(`due_daily_summaries failed: ${dueRes.status} ${await dueRes.text()}`);
  const due = (await dueRes.json()) as DueRow[];

  let sent = 0;
  let dropped = 0;

  for (const row of due) {
    const subsRes = await api(
      env,
      `push_subscriptions?user_id=eq.${row.user_id}&select=endpoint,p256dh,auth`,
    );
    if (!subsRes.ok) continue;
    const subs = (await subsRes.json()) as PushSubscription[];
    if (subs.length === 0) continue;

    const { title, body } = summaryText(Number(row.total), row.goal === null ? null : Number(row.goal));
    const payload = JSON.stringify({ title, body, tag: "daily-summary", url: "/" });

    let anyDelivered = false;
    for (const sub of subs) {
      try {
        const status = await sendPush(sub, payload, vapid);
        if (status === 404 || status === 410) {
          // Subscription is dead (browser data cleared, app uninstalled).
          await api(env, `push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, {
            method: "DELETE",
          });
          dropped++;
        } else if (status >= 200 && status < 300) {
          anyDelivered = true;
          sent++;
        }
      } catch {
        // One bad endpoint must never stop the rest of the run.
      }
    }

    // Mark the day done even if every endpoint was stale, so a dead
    // subscription can't make us retry the same user every 15 minutes.
    if (anyDelivered || subs.length > 0) {
      await api(env, `profiles?id=eq.${row.user_id}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ last_summary_date: row.local_date }),
      });
    }
  }

  return { sent, dropped };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return env.ASSETS.fetch(request);
  },

  async scheduled(_event: unknown, env: Env, ctx: { waitUntil: (p: Promise<unknown>) => void }) {
    ctx.waitUntil(
      runDailySummaries(env).then(
        (r) => console.log(`daily-summary: sent ${r.sent}, dropped ${r.dropped}`),
        (e) => console.error("daily-summary failed:", e instanceof Error ? e.message : e),
      ),
    );
  },
};
