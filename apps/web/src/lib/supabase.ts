import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
);

export type EventRow = {
  id: string;
  value: number;
  occurred_at: string;
  source: string;
  client_event_id: string;
};

export type DayRow = { day: string; total: number; goal: number | null };

/**
 * Keep the profile's timezone matching the device.
 * "Today" is computed in the user's timezone server-side, so a stale value
 * (the column defaults to UTC) silently buckets sips into the wrong day.
 */
export async function syncTimezone(): Promise<void> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!tz) return;
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data } = await supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle();
  if (data && data.timezone !== tz) {
    await supabase.from("profiles").update({ timezone: tz }).eq("id", user.id);
  }
}

/** The rescue story, keyed to progress percent and your pet's name. */
export function mood(pct: number, name = "Bubbles"): {
  cat: import("../art/Pet").Mood;
  face: string;
  line: string;
} {
  if (pct <= 0)  return { cat: "worried", face: "🆘", line: `${name} is stuck at the bottom! Drink up to float them out 🥺` };
  if (pct < 25)  return { cat: "worried", face: "😟", line: `The water's rising… keep sipping, ${name} believes in you!` };
  if (pct < 50)  return { cat: "content", face: "🙂", line: `${name} is floating! Every sip lifts them higher.` };
  if (pct < 75)  return { cat: "happy",   face: "😄", line: `Past halfway — ${name} can see the bottle cap from here!` };
  if (pct < 100) return { cat: "excited", face: "🤩", line: `SO close! One more bottle and ${name} is free!` };
  if (pct < 130) return { cat: "party",   face: "🏆", line: `YOU SAVED ${name.toUpperCase()}! 🎉 Hydration hero of the day.` };
  return         { cat: "party",   face: "🐳", line: "Saved AND then some. Legendary hydration." };
}
