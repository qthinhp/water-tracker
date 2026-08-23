// My bottles: see every sticker linked to this account, fix a wrong fill
// amount, rename, or unlink. Without this, a mistyped capacity would quietly
// skew every future scan.

import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PetFull } from "../art/Pet";
import { usePet } from "../lib/pet";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";

type Row = {
  bottle_id: string;
  nickname: string;
  capacity_ml: number;
  short_code: string;
};

const SIZES = [350, 500, 750, 1000];

export default function Bottles() {
  const { pet } = usePet();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftCap, setDraftCap] = useState(500);
  const [copied, setCopied] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      await loadInner();
    } catch (e) {
      setRows([]);
      setProblem(friendlyError(e as { message?: string }));
    }
  }, []);

  const loadInner = useCallback(async () => {
    const { data, error } = await supabase
      .from("user_bottles")
      .select("bottle_id, nickname, capacity_ml, bottles!inner(short_code)")
      .eq("is_active", true)
      .order("created_at", { ascending: true });
    setProblem(friendlyError(error));
    setRows(
      ((data ?? []) as unknown as {
        bottle_id: string; nickname: string; capacity_ml: number; bottles: { short_code: string };
      }[]).map((r) => ({
        bottle_id: r.bottle_id,
        nickname: r.nickname,
        capacity_ml: r.capacity_ml,
        short_code: r.bottles.short_code,
      })),
    );
  }, []);

  useEffect(() => { void load(); }, [load]);

  const startEdit = (r: Row) => {
    setEditing(r.bottle_id);
    setDraftName(r.nickname);
    setDraftCap(r.capacity_ml);
  };

  const saveEdit = async (bottleId: string) => {
    const { error } = await supabase
      .from("user_bottles")
      .update({ nickname: draftName.trim(), capacity_ml: draftCap })
      .eq("bottle_id", bottleId);
    if (error) { setProblem(friendlyError(error)); return; }
    setEditing(null);
    void load();
  };

  const unlink = async (r: Row) => {
    if (!confirm(`Unlink "${r.nickname}"? Your logged sips stay — the sticker just stops being yours.`)) return;
    await supabase.from("user_bottles").update({ is_active: false }).eq("bottle_id", r.bottle_id);
    void load();
  };

  const copy = (code: string) => {
    void navigator.clipboard.writeText(`${location.origin}/t/${code}`);
    setCopied(code);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">🍶 My bottles</span>
        <nav><Link className="iconbtn" to="/" aria-label="Back to today">💧</Link></nav>
      </header>

      {problem && <div className="note-error">{problem}</div>}

      {rows === null ? (
        <p className="hint center">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="sticker stack center" style={{ alignItems: "center" }}>
          <PetFull pet={pet} mood="content" size={90} />
          <p className="hint" style={{ margin: 0 }}>No bottles yet. Set up your first sticker!</p>
          <Link className="btn" to="/bottles/new">✨ New sticker</Link>
        </div>
      ) : (
        <>
          {rows.map((r) => (
            <section className="sticker stack" key={r.bottle_id}>
              {editing === r.bottle_id ? (
                <>
                  <div className="field">
                    <span className="label">Name</span>
                    <input value={draftName} maxLength={40} onChange={(e) => setDraftName(e.target.value)} />
                  </div>
                  <span className="label">How much you fill it to</span>
                  <div className="chips">
                    {SIZES.map((ml) => (
                      <button key={ml} className={`chip ${draftCap === ml ? "on" : ""}`} onClick={() => setDraftCap(ml)}>
                        {ml}ml
                      </button>
                    ))}
                    <button type="button" className={`chip ${!SIZES.includes(draftCap) ? "on" : ""}`}
                      onClick={() => setDraftCap(draftCap === 600 ? 620 : 600)}>
                      Custom…
                    </button>
                  </div>
                  {!SIZES.includes(draftCap) && (
                    <div className="field">
                      <span className="label">Custom size (ml)</span>
                      <input type="number" min={50} max={5000} inputMode="numeric" value={draftCap}
                        onChange={(e) => setDraftCap(Math.max(0, Math.min(5000, Number(e.target.value))))} />
                    </div>
                  )}
                  <div className="row">
                    <button className="btn small" onClick={() => saveEdit(r.bottle_id)}
                      disabled={!draftName.trim() || draftCap < 50 || draftCap > 5000}>
                      Save
                    </button>
                    <button className="linkish" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </>
              ) : (
                <>
                  <div className="row">
                    <div className="grow">
                      <div className="display" style={{ fontSize: 19 }}>{r.nickname}</div>
                      <div className="hint nums">{r.capacity_ml}ml per fill · code {r.short_code}</div>
                    </div>
                    <button className="chip" onClick={() => startEdit(r)}>Edit</button>
                  </div>
                  <div className="row">
                    <button className="btn small secondary" onClick={() => copy(r.short_code)}>
                      {copied === r.short_code ? "Copied! ✓" : "Copy tag link"}
                    </button>
                    <Link className="btn small secondary" to={`/t/${r.short_code}`}>Log a sip</Link>
                    <button className="linkish danger" onClick={() => unlink(r)}>Unlink</button>
                  </div>
                </>
              )}
            </section>
          ))}
          <Link className="btn secondary" to="/bottles/new">✨ Add another sticker</Link>
        </>
      )}
    </div>
  );
}
