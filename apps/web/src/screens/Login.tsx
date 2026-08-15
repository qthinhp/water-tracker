import { FormEvent, useState } from "react";
import { DEFAULT_PET, PetFull } from "../art/Pet";
import { supabase } from "../lib/supabase";

// Email magic-code sign-in: nothing to remember, easy for everyone.
export default function Login() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    if (!sent) {
      // Works with BOTH default Supabase emails: a tapped link comes back to
      // this origin (supabase-js reads the session out of the URL), or the
      // user types the 6-digit code if the template includes {{ .Token }}.
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) setErr(error.message);
      else setSent(true);
    } else {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: "email",
      });
      if (error) setErr("That code didn't work — double-check your inbox and try again!");
    }
    setBusy(false);
  };

  return (
    <div className="shell" style={{ justifyContent: "center" }}>
      <div className="center stack" style={{ alignItems: "center" }}>
        <PetFull pet={DEFAULT_PET} mood="happy" size={130} />
        <h1>Water Tracker</h1>
        <p className="hint">
          Tap your bottle. Fill it up. Save your bottle buddy. <br />
          That's the whole game. 🐱💧
        </p>
      </div>

      <form className="sticker stack" onSubmit={submit}>
        <div className="field">
          <span className="label">Your email</span>
          <input
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={sent}
            autoComplete="email"
            required
          />
        </div>
        {sent && (
          <>
            <p className="hint center" style={{ margin: 0 }}>
              Check your email ✉️ — <strong>tap the link</strong> and you're in.
              Got a 6-digit code instead? Type it here:
            </p>
            <div className="field">
              <span className="label">6-digit code</span>
              <input
                inputMode="numeric"
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoComplete="one-time-code"
              />
            </div>
          </>
        )}
        {err && <p className="hint" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn" disabled={busy || !email.includes("@") || (sent && code.length < 6)}>
          {busy ? "One sec…" : sent ? "Let me in ✨" : "Send me a magic code"}
        </button>
        {sent && (
          <button type="button" className="linkish" onClick={() => void supabase.auth.signInWithOtp({ email: email.trim() })}>
            Didn't get it? Send another
          </button>
        )}
      </form>
    </div>
  );
}
