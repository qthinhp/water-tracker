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

/** The rescue story, keyed to progress percent. */
export function mood(pct: number): {
  cat: import("../art/KawaiiCat").CatMood;
  face: string;
  line: string;
} {
  if (pct <= 0)  return { cat: "worried", face: "🆘", line: "Bubbles is stuck at the bottom! Drink up to float her out 🥺" };
  if (pct < 25)  return { cat: "worried", face: "😟", line: "The water's rising… keep sipping, she believes in you!" };
  if (pct < 50)  return { cat: "content", face: "🙂", line: "She's floating! Every sip lifts her higher." };
  if (pct < 75)  return { cat: "happy",   face: "😄", line: "Past halfway — Bubbles can see the bottle cap from here!" };
  if (pct < 100) return { cat: "excited", face: "🤩", line: "SO close! One more bottle and she's free!" };
  if (pct < 130) return { cat: "party",   face: "🏆", line: "YOU SAVED BUBBLES! 🎉 Hydration hero of the day." };
  return         { cat: "party",   face: "🐳", line: "Saved AND then some. Legendary hydration." };
}
