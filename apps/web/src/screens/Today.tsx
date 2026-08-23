import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BottleScene } from "../art/BottleScene";
import { PetFull } from "../art/Pet";
import { usePet } from "../lib/pet";
import { confetti } from "../lib/confetti";
import { flushQueue, pendingCount } from "../lib/queue";
import { EventRow, mood, supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import InstallCard from "./InstallCard";

export default function Today() {
  const { pet } = usePet();
  const [total, setTotal] = useState(0);
  const [goal, setGoal] = useState<number | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [pending, setPending] = useState(0);
  const [bottleCount, setBottleCount] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const prevTotal = useRef<number | null>(null);
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    try {
      await refreshInner();
    } catch (e) {
      // Network failures reject rather than returning an error object; without
      // this the screen just sits at 0.00L with no explanation.
      setProblem(friendlyError(e as { message?: string }));
    }
  }, []);

  const refreshInner = useCallback(async () => {
    await flushQueue();
    const [{ data: summary, error: sumErr }, { data: rows, error: rowErr }, { count }] = await Promise.all([
      supabase.rpc("today_summary"),
      supabase
        .from("events")
        .select("id, value, occurred_at, source, client_event_id")
        .gte("occurred_at", new Date(Date.now() - 36 * 3600e3).toISOString())
        .order("occurred_at", { ascending: false })
        .limit(30),
      supabase.from("user_bottles").select("*", { count: "exact", head: true }).eq("is_active", true),
    ]);
    setBottleCount(count ?? 0);
    setProblem(friendlyError(sumErr ?? rowErr));
    if (summary?.[0]) {
      const newTotal = Number(summary[0].total);
      const newGoal = summary[0].goal !== null ? Number(summary[0].goal) : null;
      if (newGoal && prevTotal.current !== null && prevTotal.current < newGoal && newTotal >= newGoal) {
        confetti();
      }
      prevTotal.current = newTotal;
      setTotal(newTotal);
      setGoal(newGoal);
    }
    setEvents((rows as EventRow[]) ?? []);
    setPending(pendingCount());
  }, []);


  useEffect(() => {
    void refresh();
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const manualAdd = async (ml: number) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from("events").insert({
      user_id: user.id,
      metric_type_id: 1, // water (seeded first)
      value: ml,
      source: "manual",
      client_event_id: crypto.randomUUID(),
    });
    if (error) setProblem(friendlyError(error));
    void refresh();
  };

  const deleteSip = async (id: string) => {
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) setProblem(friendlyError(error));
    void refresh();
  };

  const pct = goal ? Math.round((total / goal) * 100) : 0;
  const m = mood(goal ? pct : total > 0 ? 30 : 0, pet.name);

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">💧 Today</span>
        <nav>
          <Link className="iconbtn" to="/history" aria-label="History">📊</Link>
          <Link className="iconbtn" to="/bottles" aria-label="My bottles">🍶</Link>
          <Link className="iconbtn" to="/buddies" aria-label="Buddies">🤝</Link>
          <Link className="iconbtn" to="/pet" aria-label="My buddy">🎨</Link>
          <Link className="iconbtn" to="/settings" aria-label="Settings">⚙️</Link>
        </nav>
      </header>

      {problem && (
        <div className="note-error">
          {problem}
          <button onClick={() => { setProblem(null); void refresh(); }}>Try again</button>
        </div>
      )}

      <BottleScene totalMl={total} goalMl={goal} mood={m.cat} pet={pet} />

      <div className="center">
        <div className="bignum nums">{(total / 1000).toFixed(2)}L</div>
        <p className="hint">
          {goal
            ? pct >= 100
              ? `goal reached — ${pet.name} is saved! 🎉`
              : `${pct}% of the way to saving ${pet.name}`
            : <>no goal yet — <Link to="/settings">set one</Link> to start the rescue</>}
        </p>
      </div>

      <div className="sticker row">
        <PetFull pet={pet} mood={m.cat} size={56} />
        <p style={{ margin: 0, flex: 1 }}>{m.line}</p>
      </div>

      {/* First run: don't leave a new arrival staring at an empty screen. */}
      {(!goal || bottleCount === 0) && (
        <div className="sticker stack">
          <span className="label">Finish setting up</span>
          {!goal && (
            <Link className="btn" to="/settings">1 · Pick your daily goal 🎯</Link>
          )}
          {bottleCount === 0 && (
            <Link className={`btn ${goal ? "" : "secondary"}`} to="/bottles/new">
              {goal ? "Set up your bottle sticker ✨" : "2 · Set up your bottle sticker ✨"}
            </Link>
          )}
          <p className="hint" style={{ margin: 0 }}>
            No sticker yet? You can still log sips with the buttons above.
          </p>
        </div>
      )}

      {pending > 0 && (
        <p className="hint center">📶 {pending} sip{pending > 1 ? "s" : ""} saved — will sync when you're online</p>
      )}

      <div className="chips">
        <button className="chip" onClick={() => manualAdd(250)}>+ Glass 250</button>
        <button className="chip" onClick={() => manualAdd(500)}>+ Bottle 500</button>
        <button className="chip" onClick={() => manualAdd(750)}>+ Big 750</button>
      </div>

      {import.meta.env.DEV && (
        <button className="btn secondary" onClick={() => navigate("/t/mock01")}>
          🧪 Pretend I tapped a sticker
        </button>
      )}

      <InstallCard />

      <section className="sticker">
        <span className="label">Today's sips</span>
        {events.length === 0 ? (
          <p className="hint center" style={{ padding: "10px 0" }}>
            No sips yet — {pet.name} is counting on you 🥺
          </p>
        ) : (
          events.map((e) => (
            <div className="siprow" key={e.id}>
              <span className="nums">{e.source === "manual" ? "✍️" : "📡"} {e.value}ml</span>
              <span className="row" style={{ gap: 8 }}>
                <time>{new Date(e.occurred_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                <button
                  className="linkish danger"
                  style={{ textDecoration: "none", fontSize: 17, padding: "2px 6px" }}
                  aria-label={`Delete ${e.value}ml sip`}
                  onClick={() => deleteSip(e.id)}
                >
                  ×
                </button>
              </span>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
