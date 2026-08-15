// Bubbles the cat — original chubby tan tabby, drawn as inline SVG with the
// same linework as the rest of the sticker sheet. Ported from the mobile app.

export type CatMood = "worried" | "sleepy" | "content" | "happy" | "excited" | "party";

export const INK = "#2B241E";
export const TAN = "#F6C583";
export const TAN_DARK = "#DBA55E";
export const PINK = "#F08AA0";
export const AQUA = "#5BD1DB";

function Eyes({ mood }: { mood: CatMood }) {
  switch (mood) {
    case "sleepy":
      return (
        <g>
          <path d="M35 51 Q40 55 45 51" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
          <path d="M57 51 Q62 55 67 51" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
        </g>
      );
    case "happy":
      return (
        <g>
          <path d="M35 52 Q40 46 45 52" stroke={INK} strokeWidth={2.8} fill="none" strokeLinecap="round" />
          <path d="M57 52 Q62 46 67 52" stroke={INK} strokeWidth={2.8} fill="none" strokeLinecap="round" />
        </g>
      );
    case "excited":
      return (
        <g>
          <circle cx={40} cy={50} r={4.4} fill={INK} />
          <circle cx={62} cy={50} r={4.4} fill={INK} />
          <circle cx={41.6} cy={48.4} r={1.5} fill="#fff" />
          <circle cx={63.6} cy={48.4} r={1.5} fill="#fff" />
        </g>
      );
    case "party":
      return (
        <g>
          <path d="M40 45l1.6 3.4 3.6.4-2.7 2.5.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.7-2.5 3.6-.4z" fill="#FFB020" stroke={INK} strokeWidth={1} />
          <path d="M62 45l1.6 3.4 3.6.4-2.7 2.5.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.7-2.5 3.6-.4z" fill="#FFB020" stroke={INK} strokeWidth={1} />
        </g>
      );
    default:
      return (
        <g>
          <circle cx={40} cy={50.5} r={3.4} fill={INK} />
          <circle cx={62} cy={50.5} r={3.4} fill={INK} />
        </g>
      );
  }
}

function Mouth({ mood }: { mood: CatMood }) {
  if (mood === "excited" || mood === "party") {
    return <path d="M46 58 Q51 65 56 58 Q51 61 46 58z" fill={PINK} stroke={INK} strokeWidth={1.8} />;
  }
  if (mood === "worried") {
    return <path d="M46 60 Q49 57.5 51 60 Q53 62.5 56 60" stroke={INK} strokeWidth={2.4} fill="none" strokeLinecap="round" />;
  }
  return <path d="M48 59 Q51 61.5 54 59" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />;
}

function Extras({ mood }: { mood: CatMood }) {
  if (mood === "worried") {
    return <path d="M72 40 Q76 46 72 49 Q68 46 72 40z" fill="#8FD3F4" stroke={INK} strokeWidth={1.6} />;
  }
  if (mood === "sleepy") {
    return <path d="M74 34 h8 l-8 8 h8" stroke="#8FD3F4" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
  }
  if (mood === "party") {
    return (
      <g>
        <path d="M42 20 L51 4 L60 20 Q51 25 42 20z" fill={AQUA} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={51} cy={5} r={3} fill="#FFB020" stroke={INK} strokeWidth={1.4} />
      </g>
    );
  }
  if (mood === "excited") {
    return <path d="M24 32l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.5-2.5 1.5.6-2.8-2.1-1.9 2.8-.3z" fill="#FFD66B" />;
  }
  return null;
}

/** Full-body Bubbles. */
export function KawaiiCat({ mood, size = 90 }: { mood: CatMood; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M82 76 Q97 74 94 60 Q93 54 87 55" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M82 76 Q97 74 94 60 Q93 54 87 55" fill="none" stroke={TAN} strokeWidth={5} strokeLinecap="round" />
      <path d="M92 70 l5 -1 M93 63 l5 -1.5" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      <path d="M27 36 L31 18 L45 29z" fill={TAN} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <path d="M75 36 L71 18 L57 29z" fill={TAN} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <rect x={20} y={26} width={62} height={64} rx={26} fill={TAN} stroke={INK} strokeWidth={3.4} />
      <path d="M45 27 v8 M51 26 v10 M57 27 v8" stroke={TAN_DARK} strokeWidth={3} strokeLinecap="round" />
      <path d="M22 56 l7 2 M22 63 l7 1" stroke={TAN_DARK} strokeWidth={2.6} strokeLinecap="round" />
      <Eyes mood={mood} />
      <Mouth mood={mood} />
      <path d="M34 89 q3 5 8 0 M58 89 q3 5 8 0" stroke={INK} strokeWidth={3} fill={TAN} strokeLinecap="round" />
      <Extras mood={mood} />
    </svg>
  );
}

/** Bubbles chugging her little bottle — the scan-confirmation pose. */
export function DrinkingCat({ size = 130 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.9} viewBox="0 0 110 100" aria-hidden="true">
      <path d="M62 46 Q72 30 84 26" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M62 46 Q72 30 84 26" stroke={TAN} strokeWidth={5} strokeLinecap="round" />
      <g transform="rotate(32 76 26)">
        <rect x={62} y={18} width={30} height={15} rx={5} fill="#7FC8F5" stroke={INK} strokeWidth={3} />
        <rect x={88} y={17.4} width={8} height={16.4} rx={3} fill="#fff" stroke={INK} strokeWidth={3} />
        <path d="M67 23 l5 -2 M67 28 l5 -2" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      </g>
      <path d="M60 34 Q56 40 53 45" stroke="#7FC8F5" strokeWidth={6} strokeLinecap="round" />
      <path d="M22 34 L26 16 L40 27z" fill={TAN} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <path d="M66 30 L64 14 L50 24z" fill={TAN} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <rect x={14} y={24} width={60} height={66} rx={26} fill={TAN} stroke={INK} strokeWidth={3.4} transform="rotate(-8 44 57)" />
      <path d="M38 24 l1 8 M45 22.5 l1.5 9 M52 22.5 l1 8" stroke={TAN_DARK} strokeWidth={3} strokeLinecap="round" />
      <circle cx={30} cy={46} r={3.2} fill={INK} />
      <ellipse cx={51} cy={47} rx={5.5} ry={6.5} fill={INK} />
      <ellipse cx={51} cy={49} rx={3} ry={3.4} fill={PINK} />
      <path d="M16 60 l7 2 M16 67 l7 1" stroke={TAN_DARK} strokeWidth={2.6} strokeLinecap="round" />
      <path d="M28 90 q3 5 8 0 M50 92 q3 5 8 0" stroke={INK} strokeWidth={3} fill={TAN} strokeLinecap="round" />
    </svg>
  );
}

/** Cat head + paws peeking over the bottle's water line (y=0 = surface). */
export function PeekingCat({ mood }: { mood: CatMood }) {
  const happy = mood === "happy" || mood === "excited" || mood === "party";
  return (
    <g>
      <path d="M92 26 q0 14 8 16 M128 26 q0 14 -8 16" stroke={INK} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.85} />
      <path d="M92 26 q0 14 8 16 M128 26 q0 14 -8 16" stroke={TAN} strokeWidth={3.6} strokeLinecap="round" fill="none" opacity={0.85} />
      <path d="M85 -26 L88 -44 L102 -32z" fill={TAN} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <path d="M135 -26 L132 -44 L118 -32z" fill={TAN} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <rect x={80} y={-34} width={60} height={44} rx={20} fill={TAN} stroke={INK} strokeWidth={3.4} />
      <path d="M104 -33 v7 M110 -34 v9 M116 -33 v7" stroke={TAN_DARK} strokeWidth={2.8} strokeLinecap="round" />
      {happy ? (
        <>
          <path d="M92 -14 Q96.5 -19 101 -14" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
          <path d="M119 -14 Q123.5 -19 128 -14" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx={96.5} cy={-15} r={3} fill={INK} />
          <circle cx={123.5} cy={-15} r={3} fill={INK} />
        </>
      )}
      {mood === "party" || mood === "excited" ? (
        <ellipse cx={110} cy={-5.5} rx={3.4} ry={4} fill={PINK} stroke={INK} strokeWidth={1.6} />
      ) : mood === "worried" || mood === "sleepy" ? (
        <path d="M105 -6 Q108 -8.5 110 -6 Q112 -3.5 115 -6" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      ) : (
        <path d="M107 -6 Q110 -4 113 -6" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      )}
      {mood === "worried" && (
        <path d="M136 -22 Q140 -16 136 -13 Q132 -16 136 -22z" fill="#8FD3F4" stroke={INK} strokeWidth={1.5} />
      )}
      {mood === "party" && (
        <>
          <path d="M100 -42 L110 -58 L120 -42 Q110 -37 100 -42z" fill={AQUA} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={110} cy={-57} r={3} fill="#FFB020" stroke={INK} strokeWidth={1.4} />
        </>
      )}
      <rect x={83} y={2} width={15} height={9} rx={4.5} fill={TAN} stroke={INK} strokeWidth={2.6} />
      <rect x={122} y={2} width={15} height={9} rx={4.5} fill={TAN} stroke={INK} strokeWidth={2.6} />
    </g>
  );
}
