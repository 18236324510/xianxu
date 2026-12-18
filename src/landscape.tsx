// Reproducible silhouettes keep the cover self-contained, including file:// builds.
const noise = (i: number) => Math.sin(37 * i + 3) * 0.5 + 0.5;
function trees(
  n: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  size: number,
) {
  return Array.from({ length: n }, (_, i) => (
    <use
      key={i}
      href="#pine"
      transform={`translate(${x + i * dx} ${y + i * dy + noise(i) * 4}) scale(${size * (0.4 + noise(i + 5))})`}
    />
  ));
}
export function Landscape() {
  return (
    <svg
      className="landscape"
      aria-hidden="true"
      viewBox="0 0 630 154"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#dce7d9" />
          <stop offset=".6" stopColor="#fff1d1" />
          <stop offset="1" stopColor="#c4d6c6" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#fbfbf6" />
          <stop offset="1" stopColor="#fbfbf6" stopOpacity="0" />
        </linearGradient>
        <path
          id="pine"
          d="M-.6 0 L-1 -7 -9 -6 -5 -11 -8 -10 -3 -16 -7 -15 -3 -20 -5 -19 -2 -24 -4 -23 0 -36 3 -24 2 -25 5 -18 3 -19 6 -15 3 -16 8 -10 5 -11 10 -6 1 -7 1 0Z"
        />
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".56"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <path fill="url(#sky)" d="M0 0h630v154H0z" />
      <circle cx="396" cy="60" r="30" fill="#f1af61" />
      <g stroke="#fff5dc" strokeWidth="1.3" opacity=".85">
        <path d="M228 42h85m-28 -3h19m47 8h32m36 -23h90m-60 3h45m-142 32h56" />
      </g>
      <path
        fill="#c5d3bf"
        d="M0 96L120 70 202 77 250 63 274 65 314 52 325 55 332 54 370 68 395 70 455 44 468 48 492 39 508 40 550 29 630 42V98Z"
      />
      <path
        fill="#a1bba8"
        d="M0 94L74 58 140 64 223 43 246 52 260 51 305 69 387 87 419 75 483 65 540 42 562 45 618 22V100Z"
      />
      <path
        fill="#7b9e8d"
        d="M0 100L126 33 177 47 194 46 218 57 238 58 310 83 363 96 331 98 372 104 0 107ZM406 94L444 82 462 81 508 60 569 44 630 36V102Z"
      />
      <path fill="#dae1c8" d="M0 96H630V154H0Z" />
      <path
        fill="#ffe2a3"
        d="M384 96h24l8 3-13 2 18 2-20 1 20 3-16 2 10 5-20 2 28 3-53 3 14-5-9-3 16-3-20-2 18-4-9-1 9-3-14-2z"
      />
      <g stroke="#faf2d6" opacity=".95">
        {Array.from({ length: 30 }, (_, i) => (
          <path
            key={i}
            d={`M${220 + noise(i) * 262} ${97 + i * 1.75}h${noise(i - 3) * 60 + 5}`}
          />
        ))}
      </g>
      <g fill="#567f71">
        <path d="M127 72L200 72 282 93 306 98 318 99 246 101 281 106 97 111zM420 100L630 49V110L484 103Z" />
        {trees(50, 440, 100, 4, -0.79, 0.55)}
        {trees(40, 140, 75, 4, 0.6, 0.42)}
      </g>
      <g fill="#395f54">
        <path d="M0 75L168 85 207 105 238 108 256 115 0 140ZM457 112L523 99 630 83V141Z" />
        {trees(54, 80, 69, 3, 0.84, 0.78)}
        {trees(32, 538, 106, 3, -0.78, 1.18)}
      </g>
      <g fill="#1f463d">
        <path d="M286 154L334 148 365 147 405 136 425 137 449 126 479 125 489 120 526 122 573 111 630 90V154Z" />
        {trees(25, 546, 127, 4, -0.56, 1.45)}
        <use href="#pine" transform="translate(596 117) scale(2.94)" />
        <use href="#pine" transform="translate(568 124) scale(1.95)" />
        <use href="#pine" transform="translate(622 110) scale(3.54)" />
        <g transform="translate(499 119)">
          <circle r="4.5" cy="-29" />
          <path d="M-3 -26l-6 7 -1 10 -13 2 -7 13 4 1 7-10 14 3 12-1 -1-17 -3-7z" />
          <path d="M-1-2l-11 3-6 10h-4l5-14 12-5z" />
          <path
            d="M-10-8q-9 0-7-7 1-3 5-3l-16-5 1-2 18 5q10-4 9 6t-10 6"
            fill="#e3a05b"
          />
          <path d="M-5-21l-9 7-11-6 1-2 10 4 8-6z" />
        </g>
      </g>
      <path
        stroke="#3c6053"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
        d="M308 31q4-2 9 2 3-6 9-6m16 12q4-1 6 2 2-4 6-4m-22-19q3-1 5 2 2-4 6-5"
      />
      <path filter="url(#grain)" opacity=".105" d="M0 0H630V154H0Z" />
      <path fill="url(#fade)" d="M0 0H352V154H0Z" />
    </svg>
  );
}
