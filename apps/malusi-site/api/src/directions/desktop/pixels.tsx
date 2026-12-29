import s from "./desktop.module.css";

/** Icons drawn on a 14 × 14 grid: k outline, w paper, y yellow, h hot, c cool, g grey. */
const art = {
  companies: [
    "..............",
    "....kkkkkk....",
    "....kyyyyk....",
    "....kykkyk....",
    "kkkkkyyyyk....",
    "kccckykkykkkkk",
    "kckckyyyykhhhk",
    "kccckykkykhkhk",
    "kckckyyyykhhhk",
    "kccckykkykhkhk",
    "kckckyyyykhhhk",
    "kccckykkykhkhk",
    "kccckykkykhhhk",
    "kkkkkkkkkkkkkk",
  ],
  films: [
    "...........kk.",
    ".......kkkkwk.",
    "...kkkkwwkkkk.",
    ".kkwwkkkkwwk..",
    ".kkkkwwkkkk...",
    ".kkkkkkkkkkkk.",
    ".kwkkwwkkwwkk.",
    ".kkkkkkkkkkkk.",
    ".khhhhhhhhhhk.",
    ".khhhhyhhhhhk.",
    ".khhhhyyhhhhk.",
    ".khhhhyhhhhhk.",
    ".khhhhhhhhhhk.",
    ".kkkkkkkkkkkk.",
  ],
  photography: [
    "..............",
    "..............",
    "....kkkkkk....",
    "...kggggggk...",
    "kkkkkkkkkkkkkk",
    "kyykggkkkggkhk",
    "kyykgkccckgkkk",
    "kgggkcwccckggk",
    "kgggkccccckggk",
    "kgggkcccccgggk",
    "kggggkccckgggk",
    "kgggggkkkggggk",
    "kkkkkkkkkkkkkk",
    "..............",
  ],
  music: [
    ".....kkkkkkkk.",
    ".....kyyyyyyk.",
    ".....kyyyyyyk.",
    ".....kkkkkkkk.",
    ".....kk....kk.",
    ".....kk....kk.",
    ".....kk....kk.",
    ".....kk....kk.",
    "..kkkkk.kkkkk.",
    ".khhhkkkhhhkk.",
    ".khhhhkkhhhhk.",
    ".khhhhkkhhhhk.",
    "..kkkk..kkkk..",
    "..............",
  ],
  hobbies: [
    "....kkkkkk....",
    "..kkhhhhhhkk..",
    ".khhhwwhhhhhk.",
    ".khhwwhhhhhhk.",
    "khhhwhhhhhhhhk",
    "khhhhhhhhhhhhk",
    "khhhhhhhhhhhhk",
    ".khhhhhhhhhhk.",
    "..khhhhhhhhk..",
    "...kkhhhhkk...",
    ".....kkkk.....",
    "......kk......",
    ".....k........",
    "......kk......",
  ],
  folder: [
    "..............",
    "..............",
    ".kkkkk........",
    "kyyyyyk.......",
    "kyyyyyykkkkkk.",
    "kyyyyyyyyyyyyk",
    "kkkkkkkkkkkkkk",
    "kyyyyyyyyyyyyk",
    "kyyyyyyyyyyyyk",
    "kyyyyyyyyyyyyk",
    "kyyyyyyyyyyyyk",
    "kyyyyyyyyyyyyk",
    "kkkkkkkkkkkkkk",
    "..............",
  ],
  about: [
    "..............",
    "....kkkkkk....",
    "...kkkkkkkk...",
    "...kyyyyyyk...",
    "..kyykyykyyk..",
    "..kyyyyyyyyk..",
    "..kyykyykyyk..",
    "...kyykkyyk...",
    "....kyyyyk....",
    "..kkkkyykkkk..",
    ".kccccyycccck.",
    "kccccccccccck.",
    "kcccccccccccck",
    "kkkkkkkkkkkkkk",
  ],
  featured: [
    "......kk......",
    "......kk......",
    ".....kyyk.....",
    ".....kyyk.....",
    "kkkkkyyyykkkkk",
    "kyyyyyyyyyyyyk",
    ".kyyyyyyyyyyk.",
    "..kyyyyyyyyk..",
    "..kyyyyyyyyk..",
    ".kyyyyyyyyyyk.",
    ".kyyyykkyyyyk.",
    "kyyykk..kkyyyk",
    "kykk......kkyk",
    "kk..........kk",
  ],
  contact: [
    "..............",
    "..............",
    "kkkkkkkkkkkkkk",
    "kkwwwwwwwwwwkk",
    "kwkwwwwwwwwkwk",
    "kwwkwwwwwwkwwk",
    "kwwwkwwwwkwwwk",
    "kwwwwkwwkwwwwk",
    "kwwwkwkkwkwwwk",
    "kwwkwwwwwwkwwk",
    "kwkwwwwwwwwkwk",
    "kkwwwwwwwwwwkk",
    "kkkkkkkkkkkkkk",
    "..............",
  ],
} as const;

export type PixelName = keyof typeof art;

/** One path per colour, one square per pixel. */
export function Pixels({ name }: { name: PixelName }) {
  const paths = new Map<string, string>();
  for (const [y, row] of art[name].entries()) {
    for (const [x, colour] of [...row].entries()) {
      if (colour !== ".") paths.set(colour, `${paths.get(colour) ?? ""}M${x} ${y}h1v1h-1z`);
    }
  }
  return (
    <svg viewBox="0 0 14 14" className={s.pixels} shapeRendering="crispEdges" aria-hidden>
      {[...paths].map(([colour, d]) => (
        <path key={colour} d={d} data-ink={colour} />
      ))}
    </svg>
  );
}

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LEVELS = 12;

/** A two-colour gradient made the way old screens did it: ordered dots, denser lower down. */
export function Wallpaper() {
  return (
    <svg className={s.wallpaper} aria-hidden shapeRendering="crispEdges">
      <defs>
        {Array.from({ length: LEVELS }, (_, level) => (
          <pattern
            key={level}
            id={`dither-${level}`}
            width="16"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <path
              d={bayer
                .map((threshold, cell) =>
                  threshold < level ? `M${(cell % 4) * 4} ${Math.floor(cell / 4) * 4}h4v4h-4z` : "",
                )
                .join("")}
            />
          </pattern>
        ))}
      </defs>
      {Array.from({ length: LEVELS }, (_, level) => (
        <rect
          key={level}
          width="100%"
          y={`${(level / LEVELS) * 100}%`}
          height={`${100 / LEVELS + 0.5}%`}
          fill={`url(#dither-${level})`}
        />
      ))}
    </svg>
  );
}
