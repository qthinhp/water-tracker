// Hydration buddies: everyone on the bottles you share, cheering each other on.
// Sharing is opt-in and reciprocal — see the note in migration 0007.

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PetFull, Species } from "../art/Pet";
import { usePet } from "../lib/pet";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";

type BuddyRow = {
  bottle_id: string;
  bottle_nickname: string;
  is_me: boolean;
  pet_name: string;
  pet_species: Species;
  pet_color: string;
  percent: number;
  goal_met: boolean;
};

export default function Buddies() {
  const { pet } = usePet();
  const [rows, setRows] = useState<BuddyRow[] | null>(null);
  const [sharing, setSharing] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      await loadInner();
    } catch (e) {
      setRows([]);
      setErr(friendlyError(e as { message?: string }));
    }
  }, []);

  const loadInner = useCallback(async () => {
    // Never leave the screen on a spinner: if the session can't be read
    // (offline, expired token) say so instead of hanging.
    const { data: { user }, error: userErr } = await supabase.auth.getUser();
    if (!user) {
      setRows([]);
      setErr(friendlyError(userErr) ?? "Couldn't read your sign-in — please sign in again.");
      return;
    }
    const [{ data: profile }, { data, error }] = await Promise.all([
      supabase.from("profiles").select("share_progress").eq("id", user.id).maybeSingle(),
      supabase.rpc("my_buddies"),
    ]);
    setSharing(profile?.share_progress ?? false);
    setErr(friendlyError(error));
    setRows((data as BuddyRow[]) ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggleSharing = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setBusy(true);
    const next = !sharing;
    const { error } = await supabase
      .from("profiles").update({ share_progress: next }).eq("id", user.id);
    setBusy(false);
    if (error) return setErr(friendlyError(error));
    setSharing(next);
    void load();
  };

  // group by bottle, keeping the server's leaderboard order
  const byBottle = new Map<string, BuddyRow[]>();
  for (const r of rows ?? []) {
    const list = byBottle.get(r.bottle_id) ?? [];
    list.push(r);
    byBottle.set(r.bottle_id, list);
  }
  const shared = [...byBottle.values()].filter((list) => list.length > 1);

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">🤝 Buddies</span>
        <nav><Link className="iconbtn" to="/" aria-label="Back to today">💧</Link></nav>
      </header>

      {err && <p className="hint" style={{ color: "var(--danger)" }}>{err}</p>}

      {rows === null ? (
        <p className="hint center">Loading…</p>
      ) : !sharing ? (
        <div className="sticker stack center" style={{ alignItems: "center" }}>
          <PetFull pet={pet} mood="content" size={90} />
          <h2>Cheer each other on</h2>
          <p className="hint" style={{ margin: 0 }}>
            Share a bottle with friends and you can see how everyone's doing today —
            just their pet and their progress, never your sip history or email.
            You'll only see buddies while you're sharing too. 🤝
          </p>
          <button className="btn" onClick={toggleSharing} disabled={busy}>
            {busy ? "…" : "Turn on sharing"}
          </button>
        </div>
      ) : shared.length === 0 ? (
        <div className="sticker stack center" style={{ alignItems: "center" }}>
          <PetFull pet={pet} mood="sleepy" size={90} />
          <p className="hint" style={{ margin: 0 }}>
            No buddies yet! Send a friend one of your bottle links — when they tap it
            and set up their own fill amount, you'll both show up here.
          </p>
          <Link className="btn secondary" to="/bottles">🍶 Copy a bottle link</Link>
          <button className="linkish" onClick={toggleSharing} disabled={busy}>
            Turn sharing off
          </button>
        </div>
      ) : (
        <>
          {shared.map((list) => (
            <section className="sticker stack" key={list[0].bottle_id}>
              <span className="label">{list[0].bottle_nickname}</span>
              {list.map((b, i) => (
                <div className="buddy" key={`${b.bottle_id}-${b.pet_name}-${i}`}>
                  <PetFull
                    pet={{ species: b.pet_species, color: b.pet_color, name: b.pet_name }}
                    mood={b.goal_met ? "party" : b.percent >= 50 ? "happy" : "content"}
                    size={44}
                  />
                  <div className="grow">
                    <div className="buddy-name">
                      {b.pet_name}
                      {b.is_me && <span className="you">you</span>}
                      {b.goal_met && <span title="Goal reached"> ⭐</span>}
                    </div>
                    <div className="buddy-track">
                      <div
                        className="buddy-fill"
                        style={{ width: `${Math.min(100, b.percent)}%` }}
                      />
                    </div>
                  </div>
                  <div className="buddy-pct nums">{b.percent}%</div>
                </div>
              ))}
            </section>
          ))}
          <button className="linkish" onClick={toggleSharing} disabled={busy}>
            Turn sharing off
          </button>
        </>
      )}
    </div>
  );
}
