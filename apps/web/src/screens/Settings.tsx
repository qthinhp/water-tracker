import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import {
  currentSubscription, disablePush, enablePush, pushConfigured, pushSupported,
  sendTestNotification,
} from "../lib/push";
import { isIos, isStandalone } from "../lib/install";

const GOALS = [1500, 2000, 2500, 3000];

function NotificationsCard() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void currentSubscription().then((s) => setOn(!!s));
  }, []);

  if (!pushSupported()) return null;

  // iOS only exposes push to sites installed on the home screen.
  const iosNeedsInstall = isIos() && !isStandalone();

  const toggle = async () => {
    setBusy(true);
    setMsg(null);
    if (on) {
      await disablePush();
      setOn(false);
      setMsg("Evening check-ins turned off.");
    } else {
      const err = await enablePush();
      if (err) setMsg(err);
      else {
        setOn(true);
        setMsg("Done! Your buddy will check in each evening. 🐱");
      }
    }
    setBusy(false);
  };

  return (
    <section className="sticker stack">
      <span className="label">Evening check-in</span>
      <p className="hint" style={{ margin: 0 }}>
        A gentle nudge at your chosen time telling you whether your buddy made it out today.
      </p>

      {iosNeedsInstall ? (
        <p className="hint" style={{ margin: 0 }}>
          On iPhone, add this site to your home screen first (Share ⬆️ → Add to Home Screen),
          then come back here to switch it on.
        </p>
      ) : !pushConfigured() ? (
        <p className="hint" style={{ margin: 0 }}>
          Not switched on for this site yet — the owner needs to add a notification key.
        </p>
      ) : (
        <button className={`btn ${on ? "secondary" : ""}`} onClick={toggle} disabled={busy}>
          {busy ? "…" : on ? "Turn off check-ins" : "Turn on evening check-ins 🔔"}
        </button>
      )}

      <button
        className="btn small secondary"
        onClick={async () => setMsg((await sendTestNotification()) ?? "Sent! Check your notifications.")}
      >
        Send a test notification
      </button>
      {msg && <p className="hint" style={{ margin: 0 }}>{msg}</p>}
    </section>
  );
}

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
    if (!user) { setSavedMsg("Couldn't read your sign-in — please sign in again."); return; }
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

      <NotificationsCard />

      <div className="grow" />
      <button className="btn danger" onClick={() => void supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
