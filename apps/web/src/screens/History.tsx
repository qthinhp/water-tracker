import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PetFull } from "../art/Pet";
import { usePet } from "../lib/pet";
import { DayRow, supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";

export function computeStreak(rows: DayRow[]): number {
  const desc = [...rows].sort((a, b) => (a.day < b.day ? 1 : -1));
  let streak = 0;
  for (let i = 0; i < desc.length; i++) {
    const met = desc[i].goal !== null && desc[i].total >= (desc[i].goal as number);
    if (met) streak++;
    else if (i === 0) continue; // today is still in progress
    else break;
  }
  return streak;
}

export default function History() {
  const { pet } = usePet();
  const [rows, setRows] = useState<DayRow[]>([]);
  const [sel, setSel] = useState(6);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
      const { data, error } = await supabase.rpc("daily_history", { p_days: 30 });
      if (error) setProblem(friendlyError(error));
      if (data) {
        setRows(
          (data as { day: string; total: string; goal: string | null }[]).map((r) => ({
            day: r.day,
            total: Number(r.total),
            goal: r.goal !== null ? Number(r.goal) : null,
          })),
        );
      }
      } catch (e) {
        setProblem(friendlyError(e as { message?: string }));
      }
    })();
  }, []);

  if (rows.length === 0) {
    return (
      <div className="shell" style={{ justifyContent: "center", alignItems: "center" }}>
        <PetFull pet={pet} mood="sleepy" size={100} />
        {problem
          ? <div className="note-error">{problem}</div>
          : <p className="hint">Fetching your rescue history…</p>}
        <Link className="btn secondary" to="/">Back to Today</Link>
      </div>
    );
  }

  const week = rows.slice(-7);
  const streak = computeStreak(rows);
  const saved = week.filter((d) => d.goal !== null && d.total >= (d.goal as number)).length;
  const weekTotal = week.reduce((s, d) => s + d.total, 0);
  const goal = week.find((d) => d.goal !== null)?.goal ?? null;
  const max = Math.max(goal ?? 0, ...week.map((d) => d.total), 1) * 1.15;
  const bestIdx = week.reduce((bi, d, i) => (d.total > week[bi].total ? i : bi), 0);
  const s = week[Math.min(sel, week.length - 1)];
  const sMet = s.goal !== null && s.total >= (s.goal as number);

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">📊 Rescue log</span>
        <nav><Link className="iconbtn" to="/" aria-label="Back to today">💧</Link></nav>
      </header>

      <div className="statgrid">
        <div className="sticker stat"><div className="n nums">🔥 {streak}</div><div className="l">day streak</div></div>
        <div className="sticker stat"><div className="n nums">🏆 {saved}/7</div><div className="l">rescues this week</div></div>
        <div className="sticker stat"><div className="n nums">{(weekTotal / 1000).toFixed(1)}L</div><div className="l">this week</div></div>
      </div>

      <section className="sticker stack">
        <span className="label">Last 7 days · litres · ⭐ = {pet.name} saved</span>
        <div className="bars">
          {goal !== null && <div className="goalline" style={{ bottom: `${(goal / max) * 100}%` }} />}
          {week.map((d, i) => {
            const met = d.goal !== null && d.total >= (d.goal as number);
            return (
              <button
                key={d.day}
                className="bcol"
                style={{ background: "none", border: "none", padding: 0 }}
                onClick={() => setSel(i)}
                aria-label={`${d.day}: ${(d.total / 1000).toFixed(2)} litres`}
              >
                {met && <span className="bstar">⭐</span>}
                {(i === week.length - 1 || i === bestIdx) && d.total > 0 && (
                  <span className="bval nums">{(d.total / 1000).toFixed(1)}</span>
                )}
                <div
                  className={`bar ${d.total === 0 ? "empty" : ""}`}
                  style={{ height: `${Math.max(d.total > 0 ? 5 : 2, (d.total / max) * 100)}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="bdays">
          {week.map((d, i) => (
            <span key={d.day} className={i === sel ? "sel" : ""}>
              {"SMTWTFS"[new Date(d.day + "T12:00:00").getDay()]}
            </span>
          ))}
        </div>
        <p className="hint center nums" style={{ margin: 0 }}>
          {new Date(s.day + "T12:00:00").toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" })}
          {": "}
          <strong>{(s.total / 1000).toFixed(2)}L</strong>
          {s.goal ? ` of ${((s.goal as number) / 1000).toFixed(1)}L` : ""}
          {sMet ? ` · ${pet.name} saved! 🏆` : ""}
        </p>
      </section>

      <div className="sticker row">
        <PetFull pet={pet} mood={streak >= 3 ? "party" : saved > 0 ? "happy" : "content"} size={56} />
        <p style={{ margin: 0, flex: 1 }}>
          {streak >= 3
            ? `${streak} days in a row — ${pet.name} feels very safe with you! 🎉`
            : saved > 0
              ? `You saved ${pet.name} ${saved} time${saved > 1 ? "s" : ""} this week. Keep it up!`
              : "No rescues yet this week — today's a great day to start."}
        </p>
      </div>
    </div>
  );
}
