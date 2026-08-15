// Choose your bottle buddy: species, colour and name, with a live preview.

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { COLOR_SWATCHES, PetFull, SPECIES_LIST, Species } from "../art/Pet";
import { usePet } from "../lib/pet";

export default function PetPicker() {
  const { pet, savePet } = usePet();
  const navigate = useNavigate();
  const [species, setSpecies] = useState<Species>(pet.species);
  const [color, setColor] = useState(pet.color);
  const [name, setName] = useState(pet.name);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const preview = { species, color, name };

  const pickSpecies = (s: Species) => {
    setSpecies(s);
    // Only nudge the colour if the current one is still another species'
    // default — never overwrite a colour the user chose on purpose.
    const wasSuggested = SPECIES_LIST.some((x) => x.suggested === color);
    if (wasSuggested) setColor(SPECIES_LIST.find((x) => x.id === s)!.suggested);
  };

  const save = async () => {
    setBusy(true);
    setErr(null);
    const problem = await savePet(preview);
    setBusy(false);
    if (problem) setErr(problem);
    else navigate("/");
  };

  return (
    <div className="shell">
      <header className="topbar">
        <span className="brand">🎨 My buddy</span>
        <nav><Link className="iconbtn" to="/" aria-label="Back to today">💧</Link></nav>
      </header>

      <div className="sticker stack" style={{ alignItems: "center" }}>
        <PetFull pet={preview} mood="happy" size={150} />
        <div className="display" style={{ fontSize: 22 }}>{name.trim() || "…"}</div>
        <p className="hint center" style={{ margin: 0 }}>
          Lives in your bottle and floats up as you drink.
        </p>
      </div>

      <section className="sticker stack">
        <span className="label">Who's in there?</span>
        <div className="chips">
          {SPECIES_LIST.map((s) => (
            <button key={s.id} className={`chip ${species === s.id ? "on" : ""}`} onClick={() => pickSpecies(s.id)}>
              {s.emoji} {s.label}
            </button>
          ))}
        </div>

        <span className="label">Colour</span>
        <div className="chips" style={{ justifyContent: "flex-start" }}>
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              aria-label={`Colour ${c}`}
              onClick={() => setColor(c)}
              style={{
                width: 42, height: 42, borderRadius: "50%", cursor: "pointer",
                background: c,
                border: `3px solid ${color === c ? "#2B241E" : "rgba(43,36,30,.25)"}`,
                boxShadow: color === c ? "0 3px 0 #2B241E" : "none",
              }}
            />
          ))}
          <label
            className="chip"
            style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}
          >
            Custom
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              style={{ width: 28, height: 28, border: "none", background: "none", padding: 0 }}
            />
          </label>
        </div>

        <div className="field">
          <span className="label">Name</span>
          <input
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            placeholder="Bubbles"
          />
        </div>

        {err && <p className="hint" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn" onClick={save} disabled={busy || !name.trim()}>
          {busy ? "Saving…" : `Save ${name.trim() || "my buddy"} 💛`}
        </button>
      </section>
    </div>
  );
}
