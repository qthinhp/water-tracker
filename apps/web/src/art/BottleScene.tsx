// The hero bottle: Bubbles floats on the water line inside; the level (and
// the cat) springs up with every sip. Same geometry as the app icon.

import { INK, Mood, Pet, PetPeeking } from "./Pet";

const BOTTLE = `M82 48 L82 62 C82 74 74 80 63 88 C40 104 34 120 34 142
  L34 200 C34 210 39 214 39 222 C39 230 34 234 34 244
  L34 272 C34 294 48 304 68 306 L152 306 C172 304 186 294 186 272
  L186 244 C186 234 181 230 181 222 C181 214 186 210 186 200
  L186 142 C186 120 180 104 157 88 C146 80 138 74 138 62 L138 48 Z`;

const SURFACE_EMPTY = 282;
const SURFACE_FULL = 122;

export function BottleScene({ totalMl, goalMl, mood, pet }: {
  totalMl: number;
  goalMl: number | null;
  mood: Mood;
  pet: Pet;
}) {
  const goal = goalMl ?? 2500;
  const level = Math.min(1, totalMl / goal);
  const shift = (SURFACE_EMPTY - level * (SURFACE_EMPTY - SURFACE_FULL)) - SURFACE_FULL;

  return (
    <div className="bottle-stage">
      <svg width={210} height={325} viewBox="0 0 220 340" role="img"
        aria-label={`Bottle ${Math.round(level * 100)}% full`}>
        <defs>
          <clipPath id="bclip"><path d={BOTTLE} /></clipPath>
        </defs>
        <path d={BOTTLE} fill="#fff" />
        <g clipPath="url(#bclip)">
          <g id="waterG" style={{ transform: `translateY(${shift}px)` }}>
            <rect x={0} y={SURFACE_FULL} width={220} height={400} fill="#55A8F2" />
            <circle cx={62} cy={168} r={4} fill="#fff" opacity={0.4} />
            <circle cx={150} cy={200} r={5} fill="#fff" opacity={0.35} />
            <circle cx={84} cy={232} r={3.4} fill="#fff" opacity={0.3} />
            <circle cx={140} cy={262} r={4.4} fill="#fff" opacity={0.28} />
          </g>
          <g id="surfaceG" style={{ transform: `translateY(${shift}px)` }}>
            <ellipse cx={110} cy={SURFACE_FULL} rx={80} ry={11} fill="#8FCBF8" stroke={INK} strokeWidth={3} />
          </g>
          <g id="catG" style={{ transform: `translateY(${shift}px)` }}>
            <g className="cat-bob">
              <g transform={`translate(0, ${SURFACE_FULL})`}>
                <PetPeeking pet={pet} mood={mood} />
              </g>
            </g>
          </g>
        </g>
        <path d={BOTTLE} fill="none" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
        <rect x={74} y={38} width={72} height={11} rx={5.5} fill="#fff" stroke={INK} strokeWidth={5} />
        <rect x={68} y={6} width={84} height={34} rx={10} fill="#5BD1DB" stroke={INK} strokeWidth={6} />
        <path d="M84 13 v20 M97 13 v20 M110 13 v20 M123 13 v20 M136 13 v20"
          stroke={INK} strokeWidth={4} strokeLinecap="round" opacity={0.85} />
      </svg>
    </div>
  );
}
