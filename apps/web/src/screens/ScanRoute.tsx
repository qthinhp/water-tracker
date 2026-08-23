// /t/:code — the sticker's front door. A tap on the physical bottle opens
// this URL. Linked bottle -> instant log + glug screen with the adjuster.
// Unknown bottle -> friendly link-it flow (this is how sharing works).

import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PetDrinking, PetFull } from "../art/Pet";
import { usePet } from "../lib/pet";
import { adjustScan, enqueueScan, removeScan } from "../lib/queue";
import { DOUBLE_SCAN_SECONDS, forgetLastScan, secondsSinceLastScan } from "../lib/scanGuard";
import { supabase } from "../lib/supabase";

const FRACTIONS = [
  { label: "Full bottle", f: 1 },
  { label: "¾", f: 0.75 },
  { label: "½", f: 0.5 },
  { label: "¼", f: 0.25 },
] as const;

const SIZES = [350, 500, 750, 1000];

type Bottle = { nickname: string; capacityMl: number };

type Phase =
  | { kind: "loading" }
  | { kind: "confirm"; clientEventId: string; nickname: string; capacityMl: number }
  | { kind: "duplicate"; secondsAgo: number; bottle: Bottle }
  | { kind: "link" };

export default function ScanRoute() {
  const { pet } = usePet();
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [frac, setFrac] = useState(1);

  useEffect(() => {
    (async () => {
      const shortCode = code.toLowerCase();
      const { data: link } = await supabase
        .from("user_bottles")
        .select("nickname, capacity_ml, bottles!inner(short_code)")
        .eq("bottles.short_code", shortCode)
        .eq("is_active", true)
        .maybeSingle();

      if (!link) {
        setPhase({ kind: "link" });
        return;
      }
      const bottle: Bottle = {
        nickname: link.nickname as string,
        capacityMl: link.capacity_ml as number,
      };

      // One physical tap can produce two reads, and people re-tap "to be
      // sure" — ask instead of silently logging a second bottle.
      const since = secondsSinceLastScan(shortCode);
      if (since !== null && since < DOUBLE_SCAN_SECONDS) {
        setPhase({ kind: "duplicate", secondsAgo: since, bottle });
        return;
      }
      logScan(shortCode, bottle);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const logScan = (shortCode: string, bottle: Bottle) => {
    if (navigator.vibrate) navigator.vibrate(30);
    const clientEventId = enqueueScan(shortCode, "nfc");
    setFrac(1);
    setPhase({
      kind: "confirm",
      clientEventId,
      nickname: bottle.nickname,
      capacityMl: bottle.capacityMl,
    });
  };

  if (phase.kind === "loading") {
    return (
      <div className="shell" style={{ justifyContent: "center", alignItems: "center" }}>
        <PetFull pet={pet} mood="content" size={110} />
        <p className="hint">Reading your bottle…</p>
      </div>
    );
  }

  if (phase.kind === "link") return <LinkBottle code={code.toLowerCase()} onLinked={() => navigate(0)} />;

  if (phase.kind === "duplicate") {
    const ago = phase.secondsAgo < 60
      ? `${phase.secondsAgo} second${phase.secondsAgo === 1 ? "" : "s"} ago`
      : "a minute ago";
    return (
      <div className="moment">
        <PetFull pet={pet} mood="content" size={120} />
        <h1>Already counted!</h1>
        <p className="hint">
          You logged {phase.bottle.nickname} {ago}. {pet.name} is still floating —
          no need to tap twice. 🐱
        </p>
        <button className="btn" style={{ maxWidth: 260 }} onClick={() => navigate("/")}>
          Got it
        </button>
        <button
          className="linkish"
          onClick={() => logScan(code.toLowerCase(), phase.bottle)}
        >
          I really did drink another one — log it
        </button>
      </div>
    );
  }

  const { clientEventId, nickname, capacityMl } = phase;
  const pick = async (f: number) => {
    setFrac(f);
    await adjustScan(clientEventId, Math.round(capacityMl * f));
  };
  const undo = async () => {
    await removeScan(clientEventId);
    // Undone means it never happened — don't let the guard block a real re-tap.
    forgetLastScan(code.toLowerCase());
    navigate("/");
  };

  return (
    <div className="moment">
      <div className="bounce-in"><PetDrinking pet={pet} size={150} /></div>
      <div className="glug">glug glug glug…</div>
      <div className="bignum nums">+{Math.round(capacityMl * frac)}ml</div>
      <p className="hint">from {nickname} — {pet.name} floats a little higher! 🎉</p>

      <span className="label" style={{ marginTop: 8 }}>Drank less than a full bottle?</span>
      <div className="chips">
        {FRACTIONS.map(({ label, f }) => (
          <button key={label} className={`chip ${frac === f ? "on" : ""}`} onClick={() => pick(f)}>
            {label}
          </button>
        ))}
      </div>

      <button className="btn" style={{ maxWidth: 260 }} onClick={() => navigate("/")}>Done ✓</button>
      <button className="linkish danger" onClick={undo}>Oops, accidental tap — undo</button>
    </div>
  );
}

function LinkBottle({ code, onLinked }: { code: string; onLinked: () => void }) {
  const [nickname, setNickname] = useState("My bottle");
  const [capacity, setCapacity] = useState(500);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const link = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc("link_bottle", {
      p_short_code: code,
      p_nickname: nickname.trim(),
      p_capacity_ml: capacity,
    });
    setBusy(false);
    if (error) {
      setErr(error.message.includes("unknown bottle")
        ? "Hmm, this sticker isn't registered yet. Ask the bottle's owner, or register it from the ✨ menu."
        : error.message);
      return;
    }
    onLinked();
  };

  return (
    <div className="shell" style={{ justifyContent: "center" }}>
      <div className="center stack" style={{ alignItems: "center" }}>
        <span style={{ fontSize: 52 }}>🫧</span>
        <h1>Ooh, a new bottle!</h1>
        <p className="hint">
          Let's make it yours. Even if a friend uses this same sticker,
          your sips stay on your account and theirs on theirs. ✌️
        </p>
      </div>
      <form className="sticker stack" onSubmit={link}>
        <div className="field">
          <span className="label">Give it a name</span>
          <input value={nickname} maxLength={40} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Big Blue" required />
        </div>
        <span className="label">How much do you fill it to?</span>
        <div className="chips">
          {SIZES.map((ml) => (
            <button type="button" key={ml} className={`chip ${capacity === ml ? "on" : ""}`} onClick={() => setCapacity(ml)}>
              {ml}ml
            </button>
          ))}
          <button type="button" className={`chip ${!SIZES.includes(capacity) ? "on" : ""}`}
            onClick={() => setCapacity(capacity === 600 ? 620 : 600)}>
            Custom…
          </button>
        </div>
        {!SIZES.includes(capacity) && (
          <div className="field">
            <span className="label">Custom size (ml)</span>
            <input
              type="number" min={50} max={5000} inputMode="numeric"
              value={capacity}
              onChange={(e) => setCapacity(Math.max(0, Math.min(5000, Number(e.target.value))))}
            />
          </div>
        )}
        {err && <p className="hint" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn" disabled={busy || !nickname.trim() || capacity < 50 || capacity > 5000}>
          {busy ? "Linking…" : "Link it & log my first sip 💧"}
        </button>
      </form>
    </div>
  );
}
