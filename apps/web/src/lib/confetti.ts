// Emoji burst + a happy vibration for the goal moment.

const EMOJI = ["💧", "🎉", "✨", "🐾", "🌊", "⭐", "🐟", "🎊", "💦", "🏆", "🐾", "💧"];

export function confetti() {
  if (navigator.vibrate) navigator.vibrate([40, 60, 40]);
  EMOJI.forEach((e, i) => {
    const s = document.createElement("span");
    s.className = "burst";
    s.textContent = e;
    const a = (i / EMOJI.length) * Math.PI * 2 + 0.4;
    const d = 130 + (i % 3) * 80;
    s.style.setProperty("--dx", `${Math.cos(a) * d}px`);
    s.style.setProperty("--dy", `${Math.sin(a) * d + 100}px`);
    s.style.setProperty("--rot", `${(i % 2 ? 1 : -1) * 180}deg`);
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 1500);
  });
}
