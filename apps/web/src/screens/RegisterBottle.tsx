import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { usePet } from "../lib/pet";

const SIZES = [350, 500, 750, 1000];

// Web NFC (Chrome on Android) can write the sticker right from the browser.
// Elsewhere (iPhone/desktop) we show the URL to write with any NFC app.
const canWebNfc = "NDEFReader" in window;

export default function RegisterBottle() {
  const { pet } = usePet();
  const [nickname, setNickname] = useState("My bottle");
  const [capacity, setCapacity] = useState(500);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<{ shortCode: string } | null>(null);
  const [nfcMsg, setNfcMsg] = useState<string | null>(null);

  const tagUrl = created ? `${location.origin}/t/${created.shortCode}` : "";

  const register = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.rpc("register_bottle", {
      p_nickname: nickname.trim(),
      p_capacity_ml: capacity,
    });
    setBusy(false);
    if (error) return setErr(error.message);
    setCreated({ shortCode: data.short_code as string });
  };

  const writeTag = async () => {
    setNfcMsg("Hold your phone flat on the sticker… 📡");
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ndef = new (window as any).NDEFReader();
      await ndef.write({ records: [{ recordType: "url", data: tagUrl }] });
      setNfcMsg("Written! 🎉 Now lock it with the NFC Tools app (Other → Lock tag) so nobody can rewrite it.");
    } catch (e) {
      setNfcMsg(e instanceof Error ? `NFC: ${e.message}` : "NFC write failed — try again.");
    }
  };

  return (
    <div className="shell" style={{ justifyContent: "center" }}>
      <header className="topbar">
        <span className="brand">✨ New sticker</span>
        <nav><Link className="iconbtn" to="/" aria-label="Back to today">💧</Link></nav>
      </header>

      {!created ? (
        <form className="sticker stack" onSubmit={register}>
          <p className="hint" style={{ marginTop: 0 }}>
            One sticker per bottle. Tap it after every refill and {pet.name} does the rest.
          </p>
          <div className="field">
            <span className="label">Bottle name</span>
            <input value={nickname} maxLength={40} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Desk Bottle" required />
          </div>
          <span className="label">How much fits inside?</span>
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
            {busy ? "Creating…" : "Create my bottle"}
          </button>
        </form>
      ) : (
        <div className="sticker stack">
          <h2 className="center">Bottle created! 🎉</h2>
          <span className="label">Its magic link</span>
          <code className="tagurl">{tagUrl}</code>
          <button className="btn small secondary" onClick={() => navigator.clipboard.writeText(tagUrl)}>
            Copy link
          </button>
          {canWebNfc ? (
            <>
              <button className="btn aqua" onClick={writeTag}>📡 Write to sticker now</button>
              {nfcMsg && <p className="hint">{nfcMsg}</p>}
            </>
          ) : (
            <p className="hint">
              To put this on the physical sticker: open the free <strong>NFC Tools</strong> app,
              Write → Add a record → URL → paste this link → Write, then use
              Other → <strong>Lock tag</strong> so it can't be changed. (On Android you can
              write straight from this page in Chrome.)
            </p>
          )}
          <p className="hint">
            No sticker yet? No problem — bookmark the link or tap it to log from anywhere.
          </p>
          <Link className="btn secondary" to="/">Back to Today</Link>
        </div>
      )}
    </div>
  );
}
