// The pet who lives in your bottle.
//
// One parameterised creature rather than five separate drawings: every species
// shares the same chubby sticker body, face and mood system, and differs only
// in head features (ears / bumps / beak) and tail. Colour is the user's choice;
// the darker shade for stripes and details is derived from it.

export type Species = "cat" | "dog" | "bunny" | "frog" | "duck";
export type Mood = "worried" | "sleepy" | "content" | "happy" | "excited" | "party";

export type Pet = { species: Species; color: string; name: string };

export const DEFAULT_PET: Pet = { species: "cat", color: "#F6C583", name: "Bubbles" };

export const INK = "#2B241E";
const PINK = "#F08AA0";
const AQUA = "#5BD1DB";
const BEAK = "#FFB020";

export const SPECIES_LIST: { id: Species; label: string; emoji: string; suggested: string }[] = [
  { id: "cat", label: "Cat", emoji: "🐱", suggested: "#F6C583" },
  { id: "dog", label: "Dog", emoji: "🐶", suggested: "#D9A473" },
  { id: "bunny", label: "Bunny", emoji: "🐰", suggested: "#F2E4DA" },
  { id: "frog", label: "Frog", emoji: "🐸", suggested: "#8FD07A" },
  { id: "duck", label: "Duck", emoji: "🐤", suggested: "#FFDD75" },
];

export const COLOR_SWATCHES = [
  "#F6C583", "#D9A473", "#F2E4DA", "#C8CDD6",
  "#8FD07A", "#FFDD75", "#9FD3F0", "#F4A7BB",
];

/** Darker companion shade for stripes, inner ears and shading. */
export function darken(hex: string, amount = 0.18): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.max(0, Math.round(c * (1 - amount))),
  );
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

// ---------------------------------------------------------------------------
// Head features, positioned from the head box so every pose can reuse them.
// cx = head centre x, top = top edge y, w = head width.
// ---------------------------------------------------------------------------

function Ears({ species, cx, top, w, color, dark, layer = "back" }: {
  species: Species; cx: number; top: number; w: number; color: string; dark: string;
  layer?: "back" | "front";
}) {
  const sw = Math.max(2, w * 0.05);
  // A frog's eyes live on bumps ON TOP of its head; everything else tucks behind.
  const wantsFront = species === "frog";
  if ((layer === "front") !== wantsFront) return null;
  switch (species) {
    case "cat":
      return (
        <g>
          <path d={`M${cx - 0.387 * w} ${top + 0.16 * w} L${cx - 0.32 * w} ${top - 0.13 * w} L${cx - 0.097 * w} ${top + 0.05 * w} z`}
            fill={color} stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
          <path d={`M${cx + 0.387 * w} ${top + 0.16 * w} L${cx + 0.32 * w} ${top - 0.13 * w} L${cx + 0.097 * w} ${top + 0.05 * w} z`}
            fill={color} stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
        </g>
      );
    case "dog":
      return (
        <g>
          <ellipse cx={cx - 0.45 * w} cy={top + 0.3 * w} rx={0.13 * w} ry={0.26 * w}
            fill={dark} stroke={INK} strokeWidth={sw} transform={`rotate(-12 ${cx - 0.45 * w} ${top + 0.3 * w})`} />
          <ellipse cx={cx + 0.45 * w} cy={top + 0.3 * w} rx={0.13 * w} ry={0.26 * w}
            fill={dark} stroke={INK} strokeWidth={sw} transform={`rotate(12 ${cx + 0.45 * w} ${top + 0.3 * w})`} />
        </g>
      );
    case "bunny":
      return (
        <g>
          {[-1, 1].map((s) => (
            <g key={s}>
              <rect x={cx + s * 0.1 * w - 0.075 * w} y={top - 0.52 * w} width={0.15 * w} height={0.6 * w}
                rx={0.075 * w} fill={color} stroke={INK} strokeWidth={sw}
                transform={`rotate(${s * 8} ${cx + s * 0.1 * w} ${top})`} />
              <rect x={cx + s * 0.1 * w - 0.035 * w} y={top - 0.44 * w} width={0.07 * w} height={0.4 * w}
                rx={0.035 * w} fill={PINK}
                transform={`rotate(${s * 8} ${cx + s * 0.1 * w} ${top})`} />
            </g>
          ))}
        </g>
      );
    case "frog":
      // eye bumps sit on top of the head; the face's eyes land inside them
      return (
        <g>
          <circle cx={cx - 0.22 * w} cy={top + 0.01 * w} r={0.17 * w} fill={color} stroke={INK} strokeWidth={sw} />
          <circle cx={cx + 0.22 * w} cy={top + 0.01 * w} r={0.17 * w} fill={color} stroke={INK} strokeWidth={sw} />
        </g>
      );
    case "duck":
      return (
        <path d={`M${cx - 0.03 * w} ${top + 0.04 * w} q${-0.02 * w} ${-0.22 * w} ${0.12 * w} ${-0.2 * w} q${-0.06 * w} ${0.06 * w} ${-0.02 * w} ${0.2 * w} z`}
          fill={dark} stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
      );
  }
}

function Face({ species, mood, cx, top, w, dark }: {
  species: Species; mood: Mood; cx: number; top: number; w: number; dark: string;
}) {
  const sw = Math.max(1.8, w * 0.045);
  // Frogs look out of the bumps above the head; everyone else from the face.
  const eyeY = species === "frog" ? top + 0.01 * w : top + 0.31 * w;
  const eyeDx = species === "frog" ? 0.22 * w : 0.19 * w;
  const mouthY = top + 0.46 * w;
  const r = species === "frog" ? 0.055 * w : 0.058 * w;

  const eyes = () => {
    switch (mood) {
      case "sleepy":
        return (
          <g>
            <path d={`M${cx - eyeDx - r * 1.6} ${eyeY} Q${cx - eyeDx} ${eyeY + r * 1.8} ${cx - eyeDx + r * 1.6} ${eyeY}`}
              stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />
            <path d={`M${cx + eyeDx - r * 1.6} ${eyeY} Q${cx + eyeDx} ${eyeY + r * 1.8} ${cx + eyeDx + r * 1.6} ${eyeY}`}
              stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />
          </g>
        );
      case "happy":
        return (
          <g>
            <path d={`M${cx - eyeDx - r * 1.6} ${eyeY + r * 0.6} Q${cx - eyeDx} ${eyeY - r * 1.8} ${cx - eyeDx + r * 1.6} ${eyeY + r * 0.6}`}
              stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />
            <path d={`M${cx + eyeDx - r * 1.6} ${eyeY + r * 0.6} Q${cx + eyeDx} ${eyeY - r * 1.8} ${cx + eyeDx + r * 1.6} ${eyeY + r * 0.6}`}
              stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />
          </g>
        );
      case "excited":
        return (
          <g>
            <circle cx={cx - eyeDx} cy={eyeY} r={r * 1.3} fill={INK} />
            <circle cx={cx + eyeDx} cy={eyeY} r={r * 1.3} fill={INK} />
            <circle cx={cx - eyeDx + r * 0.4} cy={eyeY - r * 0.5} r={r * 0.45} fill="#fff" />
            <circle cx={cx + eyeDx + r * 0.4} cy={eyeY - r * 0.5} r={r * 0.45} fill="#fff" />
          </g>
        );
      case "party": {
        const star = (ox: number) =>
          `M${cx + ox} ${eyeY - r * 1.5}l${r * 0.5} ${r}l${r * 1.1} ${r * 0.12}l${-r * 0.85} ${r * 0.78}l${r * 0.25} ${r * 1.1}l${-r} ${-r * 0.58}l${-r} ${r * 0.58}l${r * 0.25} ${-r * 1.1}l${-r * 0.85} ${-r * 0.78}l${r * 1.1} ${-r * 0.12}z`;
        return (
          <g>
            <path d={star(-eyeDx)} fill={BEAK} stroke={INK} strokeWidth={sw * 0.4} />
            <path d={star(eyeDx)} fill={BEAK} stroke={INK} strokeWidth={sw * 0.4} />
          </g>
        );
      }
      default:
        return (
          <g>
            <circle cx={cx - eyeDx} cy={eyeY} r={r} fill={INK} />
            <circle cx={cx + eyeDx} cy={eyeY} r={r} fill={INK} />
          </g>
        );
    }
  };

  const mouth = () => {
    if (species === "duck") {
      return (
        <ellipse cx={cx} cy={mouthY} rx={0.14 * w} ry={0.075 * w} fill={BEAK} stroke={INK} strokeWidth={sw * 0.9} />
      );
    }
    if (species === "frog") {
      return (
        <path d={`M${cx - 0.22 * w} ${mouthY - 0.03 * w} Q${cx} ${mouthY + 0.11 * w} ${cx + 0.22 * w} ${mouthY - 0.03 * w}`}
          stroke={INK} strokeWidth={sw} fill="none" strokeLinecap="round" />
      );
    }
    if (mood === "excited" || mood === "party") {
      return (
        <path d={`M${cx - 0.09 * w} ${mouthY - 0.02 * w} Q${cx} ${mouthY + 0.11 * w} ${cx + 0.09 * w} ${mouthY - 0.02 * w} Q${cx} ${mouthY + 0.04 * w} ${cx - 0.09 * w} ${mouthY - 0.02 * w} z`}
          fill={PINK} stroke={INK} strokeWidth={sw * 0.8} />
      );
    }
    if (mood === "worried") {
      return (
        <path d={`M${cx - 0.08 * w} ${mouthY + 0.02 * w} Q${cx - 0.03 * w} ${mouthY - 0.03 * w} ${cx} ${mouthY + 0.02 * w} Q${cx + 0.03 * w} ${mouthY + 0.06 * w} ${cx + 0.08 * w} ${mouthY + 0.02 * w}`}
          stroke={INK} strokeWidth={sw * 0.9} fill="none" strokeLinecap="round" />
      );
    }
    return (
      <path d={`M${cx - 0.05 * w} ${mouthY} Q${cx} ${mouthY + 0.045 * w} ${cx + 0.05 * w} ${mouthY}`}
        stroke={INK} strokeWidth={sw * 0.9} fill="none" strokeLinecap="round" />
    );
  };

  return (
    <g>
      {/* dog muzzle patch reads as a snout without extra geometry */}
      {species === "dog" && (
        <ellipse cx={cx} cy={mouthY - 0.02 * w} rx={0.17 * w} ry={0.12 * w} fill={dark} opacity={0.55} />
      )}
      {eyes()}
      {mouth()}
    </g>
  );
}

function MoodExtras({ mood, cx, top, w }: { mood: Mood; cx: number; top: number; w: number }) {
  const sw = Math.max(1.5, w * 0.035);
  if (mood === "worried") {
    return (
      <path d={`M${cx + 0.44 * w} ${top + 0.1 * w} q${0.06 * w} ${0.1 * w} 0 ${0.15 * w} q${-0.06 * w} ${-0.05 * w} 0 ${-0.15 * w} z`}
        fill="#8FD3F4" stroke={INK} strokeWidth={sw * 0.8} />
    );
  }
  if (mood === "sleepy") {
    return (
      <path d={`M${cx + 0.4 * w} ${top - 0.02 * w} h${0.13 * w} l${-0.13 * w} ${0.13 * w} h${0.13 * w}`}
        stroke="#8FD3F4" strokeWidth={sw} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    );
  }
  if (mood === "party") {
    return (
      <g>
        <path d={`M${cx - 0.16 * w} ${top - 0.24 * w} L${cx} ${top - 0.52 * w} L${cx + 0.16 * w} ${top - 0.24 * w} Q${cx} ${top - 0.16 * w} ${cx - 0.16 * w} ${top - 0.24 * w} z`}
          fill={AQUA} stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
        <circle cx={cx} cy={top - 0.53 * w} r={0.05 * w} fill={BEAK} stroke={INK} strokeWidth={sw * 0.7} />
      </g>
    );
  }
  if (mood === "excited") {
    return (
      <path d={`M${cx - 0.5 * w} ${top + 0.02 * w}l${0.03 * w} ${0.06 * w}l${0.07 * w} ${0.01 * w}l${-0.05 * w} ${0.05 * w}l${0.015 * w} ${0.07 * w}l${-0.065 * w} ${-0.035 * w}l${-0.065 * w} ${0.035 * w}l${0.015 * w} ${-0.07 * w}l${-0.05 * w} ${-0.05 * w}l${0.07 * w} ${-0.01 * w}z`}
        fill="#FFD66B" />
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// Poses
// ---------------------------------------------------------------------------

/** Full body — mascot cards, empty states, the picker preview. */
export function PetFull({ pet, mood, size = 90 }: { pet: Pet; mood: Mood; size?: number }) {
  const dark = darken(pet.color);
  const cx = 51;
  const top = 26;
  const w = 62;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      {/* tail */}
      {pet.species === "bunny" ? (
        <circle cx={86} cy={74} r={7} fill={pet.color} stroke={INK} strokeWidth={3} />
      ) : pet.species === "duck" || pet.species === "frog" ? null : (
        <>
          <path d="M82 76 Q97 74 94 60 Q93 54 87 55" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" />
          <path d="M82 76 Q97 74 94 60 Q93 54 87 55" fill="none" stroke={pet.color} strokeWidth={5} strokeLinecap="round" />
        </>
      )}

      <Ears species={pet.species} cx={cx} top={top} w={w} color={pet.color} dark={dark} />
      <rect x={20} y={26} width={62} height={64} rx={26} fill={pet.color} stroke={INK} strokeWidth={3.4} />
      {/* cats keep their tabby crown */}
      {pet.species === "cat" && (
        <path d="M45 27 v8 M51 26 v10 M57 27 v8" stroke={dark} strokeWidth={3} strokeLinecap="round" />
      )}
      {pet.species === "frog" && <ellipse cx={51} cy={74} rx={17} ry={9} fill={dark} opacity={0.35} />}

      <Ears species={pet.species} cx={cx} top={top} w={w} color={pet.color} dark={dark} layer="front" />
      <Face species={pet.species} mood={mood} cx={cx} top={top} w={w} dark={dark} />
      <path d="M34 89 q3 5 8 0 M58 89 q3 5 8 0" stroke={INK} strokeWidth={3} fill={pet.color} strokeLinecap="round" />
      <MoodExtras mood={mood} cx={cx} top={top} w={w} />
    </svg>
  );
}

/** Head + paws over the bottle's water line (drawn in bottle coordinates). */
export function PetPeeking({ pet, mood }: { pet: Pet; mood: Mood }) {
  const dark = darken(pet.color);
  const cx = 110;
  const top = -34;
  const w = 60;
  return (
    <g>
      {/* legs dangling under the surface */}
      <path d="M92 26 q0 14 8 16 M128 26 q0 14 -8 16" stroke={INK} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.85} />
      <path d="M92 26 q0 14 8 16 M128 26 q0 14 -8 16" stroke={pet.color} strokeWidth={3.6} strokeLinecap="round" fill="none" opacity={0.85} />

      <Ears species={pet.species} cx={cx} top={top} w={w} color={pet.color} dark={dark} />
      <rect x={80} y={-34} width={60} height={44} rx={20} fill={pet.color} stroke={INK} strokeWidth={3.4} />
      {pet.species === "cat" && (
        <path d={`M104 -33 v7 M110 -34 v9 M116 -33 v7`} stroke={dark} strokeWidth={2.8} strokeLinecap="round" />
      )}

      <Ears species={pet.species} cx={cx} top={top} w={w} color={pet.color} dark={dark} layer="front" />
      <Face species={pet.species} mood={mood} cx={cx} top={top} w={w} dark={dark} />
      <MoodExtras mood={mood} cx={cx} top={top} w={w} />

      {/* paws hooked over the water line */}
      <rect x={83} y={2} width={15} height={9} rx={4.5} fill={pet.color} stroke={INK} strokeWidth={2.6} />
      <rect x={122} y={2} width={15} height={9} rx={4.5} fill={pet.color} stroke={INK} strokeWidth={2.6} />
    </g>
  );
}

/** Mid-glug with a little bottle — the scan confirmation hero. */
export function PetDrinking({ pet, size = 130 }: { pet: Pet; size?: number }) {
  const dark = darken(pet.color);
  const cx = 44;
  const top = 24;
  const w = 60;
  return (
    <svg width={size} height={size * 0.9} viewBox="0 0 110 100" aria-hidden="true">
      <path d="M62 46 Q72 30 84 26" stroke={INK} strokeWidth={9} strokeLinecap="round" />
      <path d="M62 46 Q72 30 84 26" stroke={pet.color} strokeWidth={5} strokeLinecap="round" />
      <g transform="rotate(32 76 26)">
        <rect x={62} y={18} width={30} height={15} rx={5} fill="#7FC8F5" stroke={INK} strokeWidth={3} />
        <rect x={88} y={17.4} width={8} height={16.4} rx={3} fill="#fff" stroke={INK} strokeWidth={3} />
        <path d="M67 23 l5 -2 M67 28 l5 -2" stroke="#fff" strokeWidth={2} strokeLinecap="round" />
      </g>
      <path d="M60 34 Q56 40 53 45" stroke="#7FC8F5" strokeWidth={6} strokeLinecap="round" />

      <Ears species={pet.species} cx={cx} top={top} w={w} color={pet.color} dark={dark} />
      <rect x={14} y={24} width={60} height={66} rx={26} fill={pet.color} stroke={INK} strokeWidth={3.4} />
      {pet.species === "cat" && (
        <path d="M38 25 l1 8 M45 23.5 l1.5 9 M52 23.5 l1 8" stroke={dark} strokeWidth={3} strokeLinecap="round" />
      )}
      <Ears species={pet.species} cx={cx} top={top} w={w} color={pet.color} dark={dark} layer="front" />
      {/* eyes shut in bliss, mouth open for the stream */}
      <circle cx={30} cy={46} r={3.2} fill={INK} />
      <ellipse cx={51} cy={47} rx={5.5} ry={6.5} fill={INK} />
      <ellipse cx={51} cy={49} rx={3} ry={3.4} fill={PINK} />
      <path d="M28 90 q3 5 8 0 M50 92 q3 5 8 0" stroke={INK} strokeWidth={3} fill={pet.color} strokeLinecap="round" />
    </svg>
  );
}
