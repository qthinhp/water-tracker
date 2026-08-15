// A gentle, dismissible nudge to put Bubbles on the home screen — that's what
// turns the site into a one-tap app for non-technical friends.

import { useEffect, useState } from "react";
import { KawaiiCat } from "../art/KawaiiCat";
import {
  canPromptInstall, isIos, isStandalone, onInstallAvailabilityChange, promptInstall,
} from "../lib/install";

const DISMISS_KEY = "install-card-dismissed";

export default function InstallCard() {
  const [, force] = useState(0);
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === "1");

  useEffect(() => onInstallAvailabilityChange(() => force((n) => n + 1)), []);

  if (dismissed || isStandalone()) return null;

  const androidReady = canPromptInstall();
  const ios = isIos();
  if (!androidReady && !ios) return null; // desktop / unsupported: stay quiet

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <div className="sticker stack" style={{ gap: 10 }}>
      <div className="row">
        <KawaiiCat mood="happy" size={48} />
        <p style={{ margin: 0, flex: 1 }}>
          {androidReady
            ? "Put Bubbles on your home screen — opens instantly, works offline."
            : "Add to your home screen: tap Share ⬆️ then “Add to Home Screen”."}
        </p>
      </div>
      <div className="row">
        {androidReady && (
          <button className="btn small" onClick={() => void promptInstall()}>
            Add to home screen
          </button>
        )}
        <button className="linkish" onClick={dismiss}>No thanks</button>
      </div>
    </div>
  );
}
