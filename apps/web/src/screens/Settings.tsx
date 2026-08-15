import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";

const GOALS = [1500, 2000, 2500, 3000];

export default function Settings() {
  const [goalMl, setGoalMl] = useState(2500);
  const [notifyAt, setNotifyAt] = useState("21:00");
  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const [{ data: profile }, { data: goal }] = await Promise.all([
        supabase.from("profiles").select("notify_at").eq("id", user.id).single(),
        supabase.from("goals").select("target_value")
          .order("effective_from", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (profile?.notify_at) setNotifyAt((profile.notify_at as string).slice(0, 5));
      if (goal?.target_value) setGoalMl(Math.round(Number(goal.target_value)));
    })();
  }, []);

  const save = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setBusy(true);
    setSavedMsg(null);
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
    const [p, g] = await Promise.all([
      supabase.from("profiles").update({ notify_at: notifyAt, timezone }).eq("id", user.id),
      supabase.from("goals").upsert({
        user_id: user.id,
        metric_type_id: 1, // water
        target_value: goalMl,
        effective_from: new Date().toISOString().slice(0, 10),
      }),
    ]);
    setBusy(false);
    setSavedMsg(p.error || g.error
      ? `Hmm: ${(p.error ?? g.error)!.message}`
      : `Saved! Goal ${(goalMl / 1000).toFixed(1)}L · check-in at ${notifyAt} 💾`);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">⚙️ Settings</span>
        <nav><Link className="iconbtn" to="/" aria-label="Back to today">💧</Link></nav>
      </header>

      <section className="sticker stack">
        <span className="label">Daily water goal</span>
        <div className="chips">
          {GOALS.map((ml) => (
            <button key={ml} className={`chip ${goalMl === ml ? "on" : ""}`} onClick={() => setGoalMl(ml)}>
              {(ml / 1000).toFixed(1)}L
            </button>
          ))}
        </div>
        <div className="field">
          <span className="label">Evening check-in time</span>
          <input type="time" value={notifyAt} onChange={(e) => setNotifyAt(e.target.value)} />
        </div>
        {savedMsg && <p className="hint">{savedMsg}</p>}
        <button className="btn" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      </section>

      <div className="grow" />
      <button className="btn danger" onClick={() => void supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
