import React, { useEffect, useMemo, useState } from 'react';

const mulberry32 = (seed: number) => {
  let t = seed;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
};

interface MeteorStreak {
  left: number;
  top: number;
  width: string;
  delay: number;
  travel: number;
}

interface MeteorPhase {
  angle: number;
  dx: string;
  dy: string;
  streaks: MeteorStreak[];
}

/** Each phase lasts longer than its last streak, so the sky is empty when the direction flips. */
const METEOR_PHASE_MS = 7000;

/**
 * Shooting-star showers alternate direction phase by phase: every streak in a phase travels the
 * same way, and the next direction only begins after the whole shower has finished.
 */
const METEOR_PHASES: MeteorPhase[] = [
  {
    angle: 158,
    dx: '-48vw',
    dy: '19.4vw',
    streaks: [
      { left: 60, top: 3, width: 'clamp(210px, 28vw, 420px)', delay: 0, travel: 1.9 },
      { left: 49, top: 10, width: 'clamp(160px, 22vw, 320px)', delay: 1.6, travel: 1.55 },
      { left: 68, top: 15, width: 'clamp(190px, 25vw, 370px)', delay: 3.2, travel: 1.75 },
      { left: 52, top: 23, width: 'clamp(140px, 19vw, 270px)', delay: 4.8, travel: 1.4 },
    ],
  },
  {
    angle: 22,
    dx: '48vw',
    dy: '19.4vw',
    streaks: [
      { left: 5, top: 4, width: 'clamp(210px, 28vw, 420px)', delay: 0, travel: 1.9 },
      { left: 18, top: 11, width: 'clamp(160px, 22vw, 320px)', delay: 1.6, travel: 1.55 },
      { left: 4, top: 17, width: 'clamp(190px, 25vw, 370px)', delay: 3.2, travel: 1.75 },
      { left: 22, top: 24, width: 'clamp(140px, 19vw, 270px)', delay: 4.8, travel: 1.4 },
    ],
  },
];

interface PineProps {
  x: number;
  y: number;
  height: number;
  color: string;
  snow?: number;
  snowColor?: string;
  opacity?: number;
}

const Pine: React.FC<PineProps> = ({ x, y, height, color, snow = 0.35, snowColor = '#dfe8f5', opacity = 1 }) => {
  const scale = height / 120;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} opacity={opacity}>
      {/* trunk */}
      <rect x="-3.2" y="-12" width="6.4" height="20" rx="1.5" fill="#08131f" />
      {/* layered silhouette */}
      <path
        d="M 0 -120
           L -22 -78 L -11 -78
           L -34 -42 L -17 -42
           L -44 -4 L -26 -4
           L -54 26 L 54 26
           L 26 -4 L 44 -4
           L 17 -42 L 34 -42
           L 11 -78 L 22 -78 Z"
        fill={color}
      />
      {/* left side cool light */}
      <path
        d="M 0 -120 L -22 -78 L -11 -78 L -34 -42 L -17 -42 L -44 -4 L -26 -4 L -54 26 L -18 26 L -20 2 L -8 -24 L -12 -46 L -4 -68 L -3 -98 Z"
        fill="#2d5f74"
        opacity="0.2"
      />
      {/* snow resting on the upper edges of each branch tier */}
      <g fill={snowColor} opacity={snow}>
        <path d="M 0 -120 L -14 -92 Q -6 -87 -2 -93 Q 2 -88 6 -92 Q 11 -88 14 -93 Z" />
        <path d="M -10 -80 L -22 -58 Q -15 -53 -9 -59 Q -4 -54 1 -59 Q 7 -54 12 -59 L 5 -78 Z" />
        <path d="M -17 -44 L -30 -22 Q -23 -17 -16 -23 Q -10 -17 -4 -23 Q 3 -17 9 -23 Q 15 -18 20 -23 L 12 -42 Z" />
        <path d="M -26 -8 L -40 12 Q -32 17 -25 11 Q -18 17 -11 11 Q -4 17 2 12 L -2 -6 Z" />
      </g>
    </g>
  );
};

interface CottageProps {
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
  wall?: string;
  roof?: string;
  smoke?: boolean;
}

const Cottage: React.FC<CottageProps> = ({
  x,
  y,
  scale = 1,
  flip = false,
  wall = '#332531',
  roof = '#1d1a28',
  smoke = true,
}) => (
  <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
    {/* warm light spill */}
    <ellipse cx="0" cy="2" rx="70" ry="26" fill="#ffb765" opacity="0.16" filter="url(#bdBlur16)" />
    {/* body */}
    <rect x="-36" y="-34" width="72" height="38" rx="2" fill={wall} />
    <rect x="-36" y="-34" width="72" height="38" rx="2" fill="url(#bdWallShade)" opacity="0.65" />
    {/* roof + snow cap */}
    <path d="M -48 -32 L 0 -68 L 48 -32 Z" fill={roof} />
    <path d="M -50 -31 L 0 -69 L 50 -31 L 41 -31 L 0 -60 L -41 -31 Z" fill="#e9e4df" />
    <path d="M -50 -31 L -41 -31 L 0 -60 L 5 -57 Z" fill="#fff8ef" opacity="0.65" />
    {/* snow on ridge */}
    <path d="M -11 -65 Q 0 -75 12 -64 Q 6 -65 3 -61 Q -1 -66 -4 -62 Q -7 -66 -11 -65 Z" fill="#fff8f0" />
    {/* chimney */}
    <rect x="17" y="-72" width="10" height="26" rx="2" fill="#2a1d29" />
    <rect x="15.5" y="-75" width="13" height="4" rx="1.5" fill="#efe8e1" />
    {smoke && (
      <g filter="url(#bdBlur4)">
        <path
          className="bd-smoke"
          d="M 22 -78 C 13 -91 31 -98 23 -112 C 38 -104 33 -94 30 -82 Z"
          fill="#d9d4e6"
          opacity="0.26"
        />
        <path
          className="bd-smoke"
          style={{ animationDelay: '-4s', animationDuration: '13s' }}
          d="M 25 -80 C 35 -96 22 -104 36 -124 C 28 -112 42 -98 30 -82 Z"
          fill="#e6dfea"
          opacity="0.14"
        />
      </g>
    )}
    {/* glowing windows */}
    <circle cx="-17" cy="-17" r="19" fill="#ffb45e" opacity="0.25" filter="url(#bdBlur8)" />
    <circle cx="12" cy="-17" r="19" fill="#ffb45e" opacity="0.22" filter="url(#bdBlur8)" />
    <rect x="-25" y="-25" width="16" height="18" rx="1.5" fill="#ffd485" />
    <rect x="5" y="-25" width="16" height="18" rx="1.5" fill="#ffc670" />
    <path d="M -17 -25 V -7 M 13 -25 V -7 M -25 -16 H -9 M 5 -16 H 21" stroke="#3a2530" strokeWidth="1.6" />
    {/* door + step */}
    <rect x="-4" y="-24" width="11" height="28" rx="1.5" fill="#1f1621" />
    <circle cx="4.5" cy="-10" r="1.3" fill="#ffd485" />
    <rect x="-7" y="3" width="17" height="3" rx="1" fill="#e7e0da" opacity="0.75" />
  </g>
);

const Chapel: React.FC<{ x: number; y: number; scale?: number }> = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cx="0" cy="2" rx="88" ry="30" fill="#ffb765" opacity="0.16" filter="url(#bdBlur16)" />
    {/* nave */}
    <rect x="-40" y="-36" width="80" height="42" rx="2" fill="#2e2534" />
    <rect x="-40" y="-36" width="80" height="42" rx="2" fill="url(#bdWallShade)" opacity="0.6" />
    <path d="M -50 -34 L 0 -66 L 50 -34 Z" fill="#1d1a28" />
    <path d="M -52 -33 L 0 -68 L 52 -33 L 43 -33 L 0 -59 L -43 -33 Z" fill="#e9e4df" />
    {/* steeple */}
    <rect x="-11" y="-106" width="22" height="54" rx="1.5" fill="#2e2534" />
    <rect x="-11" y="-106" width="22" height="54" rx="1.5" fill="url(#bdWallShade)" opacity="0.5" />
    <path d="M -16 -104 L 0 -138 L 16 -104 Z" fill="#1d1a28" />
    <path d="M -18 -103 L 0 -140 L 18 -103 L 12 -103 L 0 -130 L -12 -103 Z" fill="#f0ebe4" />
    <line x1="0" y1="-139" x2="0" y2="-158" stroke="#e3b965" strokeWidth="2" />
    <line x1="-5.5" y1="-151" x2="5.5" y2="-151" stroke="#e3b965" strokeWidth="2" />
    {/* tower window */}
    <path d="M -5 -92 Q 0 -100 5 -92 V -82 H -5 Z" fill="#ffd485" />
    <circle cx="0" cy="-88" r="17" fill="#ffb45e" opacity="0.25" filter="url(#bdBlur8)" />
    {/* nave windows */}
    <path d="M -27 -28 Q -21 -35 -15 -28 V -14 H -27 Z" fill="#ffd485" />
    <path d="M 15 -28 Q 21 -35 27 -28 V -14 H 15 Z" fill="#ffc670" />
    <circle cx="-21" cy="-21" r="18" fill="#ffb45e" opacity="0.22" filter="url(#bdBlur8)" />
    <circle cx="21" cy="-21" r="18" fill="#ffb45e" opacity="0.2" filter="url(#bdBlur8)" />
    <rect x="-6" y="-24" width="12" height="30" rx="1.5" fill="#1f1621" />
    <rect x="-9" y="3" width="18" height="3" rx="1" fill="#e7e0da" opacity="0.75" />
  </g>
);

export const WinterBackdrop: React.FC = () => {
  const [meteorPhase, setMeteorPhase] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setMeteorPhase((phase) => phase + 1), METEOR_PHASE_MS);
    return () => window.clearInterval(timer);
  }, []);

  const activePhase = METEOR_PHASES[meteorPhase % METEOR_PHASES.length];

  const { stars, bigStars } = useMemo(() => {
    const random = mulberry32(122526);
    const all = Array.from({ length: 118 }, () => {
      const x = random() * 1600;
      const y = 18 + Math.pow(random(), 0.82) * 520;
      // Keep the moonlit area a little calmer.
      const nearMoon = Math.hypot(x - 1170, y - 178) < 105;
      return {
        x,
        y,
        r: 0.55 + random() * 1.55,
        duration: 3 + random() * 5,
        delay: random() * 6,
        opacity: 0.3 + random() * 0.65,
        visible: !nearMoon,
      };
    }).filter((star) => star.visible);

    return {
      stars: all.slice(0, 104),
      bigStars: all.slice(104, 116).map((star, index) => ({
        ...star,
        size: 5 + (index % 4) * 1.8,
      })),
    };
  }, []);

  return (
    <div className="winter-backdrop" aria-hidden="true">
      <svg
        className="winter-backdrop__art"
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        role="presentation"
      >
        <defs>
          <linearGradient id="bdSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#050817" />
            <stop offset="0.18" stopColor="#091630" />
            <stop offset="0.36" stopColor="#142b4c" />
            <stop offset="0.52" stopColor="#293b5d" />
            <stop offset="0.64" stopColor="#57486a" />
            <stop offset="0.73" stopColor="#a3635c" />
            <stop offset="0.8" stopColor="#d99261" />
            <stop offset="0.87" stopColor="#93625f" />
            <stop offset="0.94" stopColor="#3b3650" />
            <stop offset="1" stopColor="#17243c" />
          </linearGradient>

          <radialGradient id="bdHorizonHaze" cx="50%" cy="74%" r="58%">
            <stop offset="0" stopColor="#ffd28e" stopOpacity="0.62" />
            <stop offset="0.34" stopColor="#f4a264" stopOpacity="0.3" />
            <stop offset="0.68" stopColor="#c56a60" stopOpacity="0.08" />
            <stop offset="1" stopColor="#c56a60" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="bdMoonHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#fff1cf" stopOpacity="0.62" />
            <stop offset="0.3" stopColor="#ffdca0" stopOpacity="0.26" />
            <stop offset="0.68" stopColor="#f3b06c" stopOpacity="0.07" />
            <stop offset="1" stopColor="#f3b06c" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="bdMoon" cx="38%" cy="34%" r="74%">
            <stop offset="0" stopColor="#fffaf0" />
            <stop offset="0.55" stopColor="#ffe8bd" />
            <stop offset="1" stopColor="#efc080" />
          </radialGradient>

          <linearGradient id="bdAuroraTeal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#3f7fb0" stopOpacity="0" />
            <stop offset="0.25" stopColor="#5aa7b6" stopOpacity="0.8" />
            <stop offset="0.55" stopColor="#88c9bd" stopOpacity="0.95" />
            <stop offset="0.82" stopColor="#5b95b8" stopOpacity="0.6" />
            <stop offset="1" stopColor="#5b95b8" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="bdAuroraWarm" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#e9a460" stopOpacity="0" />
            <stop offset="0.3" stopColor="#f3b878" stopOpacity="0.55" />
            <stop offset="0.6" stopColor="#ffd49a" stopOpacity="0.7" />
            <stop offset="1" stopColor="#e9a460" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="bdFarMountain" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#52658e" />
            <stop offset="0.5" stopColor="#2f4268" />
            <stop offset="1" stopColor="#1b2a47" />
          </linearGradient>

          <linearGradient id="bdMidHill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#263b58" />
            <stop offset="1" stopColor="#122238" />
          </linearGradient>

          <linearGradient id="bdSnowFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b9c7e2" />
            <stop offset="0.35" stopColor="#d7dcec" />
            <stop offset="0.8" stopColor="#eadde0" />
            <stop offset="1" stopColor="#d8b9b5" />
          </linearGradient>

          <linearGradient id="bdSnowNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#d9e2f2" />
            <stop offset="0.34" stopColor="#eee8e8" />
            <stop offset="0.7" stopColor="#f6e3d2" />
            <stop offset="1" stopColor="#e6c6b0" />
          </linearGradient>

          <linearGradient id="bdWallShade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="0.45" stopColor="#000000" stopOpacity="0" />
            <stop offset="1" stopColor="#000000" stopOpacity="0.45" />
          </linearGradient>

          <filter id="bdBlur2" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2" />
          </filter>
          <filter id="bdBlur4" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
          <filter id="bdBlur8" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          <filter id="bdBlur16" x="-70%" y="-80%" width="240%" height="260%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <filter id="bdBlur26" x="-50%" y="-80%" width="200%" height="260%">
            <feGaussianBlur stdDeviation="26" />
          </filter>
          <filter id="bdBlur40" x="-50%" y="-100%" width="200%" height="300%">
            <feGaussianBlur stdDeviation="40" />
          </filter>
        </defs>

        {/* Sky */}
        <rect width="1600" height="1000" fill="url(#bdSky)" />
        <rect width="1600" height="1000" fill="url(#bdHorizonHaze)" />

        {/* Stars */}
        <g>
          {stars.map((star, index) => (
            <circle
              key={`star-${index}`}
              className="bd-star"
              cx={star.x}
              cy={star.y}
              r={star.r}
              fill="#fff4dc"
              style={
                {
                  '--dur': `${star.duration}s`,
                  '--delay': `${-star.delay}s`,
                  opacity: star.opacity,
                } as React.CSSProperties
              }
            />
          ))}
          {bigStars.map((star, index) => (
            <path
              key={`big-star-${index}`}
              className="bd-star"
              d={`M ${star.x} ${star.y - star.size}
                  Q ${star.x + star.size * 0.2} ${star.y - star.size * 0.2} ${star.x + star.size} ${star.y}
                  Q ${star.x + star.size * 0.2} ${star.y + star.size * 0.2} ${star.x} ${star.y + star.size}
                  Q ${star.x - star.size * 0.2} ${star.y + star.size * 0.2} ${star.x - star.size} ${star.y}
                  Q ${star.x - star.size * 0.2} ${star.y - star.size * 0.2} ${star.x} ${star.y - star.size} Z`}
              fill="#fff1d3"
              style={
                {
                  '--dur': `${star.duration + 1.5}s`,
                  '--delay': `${-star.delay}s`,
                  opacity: Math.min(0.95, star.opacity + 0.15),
                } as React.CSSProperties
              }
            />
          ))}
        </g>

        {/* Aurora-like nebula ribbons */}
        <g style={{ mixBlendMode: 'screen' }}>
          <path
            d="M -120 322 C 190 128 520 322 830 186 S 1350 156 1720 108"
            fill="none"
            stroke="url(#bdAuroraTeal)"
            strokeWidth="92"
            strokeLinecap="round"
            opacity="0.34"
            filter="url(#bdBlur40)"
          />
          <path
            d="M -150 388 C 240 252 520 356 850 282 S 1380 262 1720 236"
            fill="none"
            stroke="url(#bdAuroraWarm)"
            strokeWidth="42"
            strokeLinecap="round"
            opacity="0.36"
            filter="url(#bdBlur26)"
          />
          <path
            d="M -100 300 C 240 110 500 300 830 170 S 1340 148 1700 92"
            fill="none"
            stroke="url(#bdAuroraTeal)"
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.18"
            filter="url(#bdBlur8)"
          />
        </g>

        {/* Soft clouds */}
        <g filter="url(#bdBlur26)">
          <ellipse cx="310" cy="270" rx="320" ry="34" fill="#13284c" opacity="0.55" />
          <ellipse cx="560" cy="336" rx="230" ry="24" fill="#1c3157" opacity="0.44" />
          <ellipse cx="1320" cy="248" rx="290" ry="32" fill="#15294d" opacity="0.5" />
          <ellipse cx="1010" cy="340" rx="210" ry="22" fill="#263b60" opacity="0.36" />
        </g>
        <g filter="url(#bdBlur26)">
          <ellipse cx="250" cy="646" rx="360" ry="46" fill="#f19a6d" opacity="0.34" />
          <ellipse cx="1360" cy="630" rx="390" ry="52" fill="#f3a170" opacity="0.3" />
          <ellipse cx="800" cy="698" rx="520" ry="58" fill="#ffc27c" opacity="0.24" />
        </g>

        {/* Moon */}
        <circle cx="1170" cy="178" r="222" fill="url(#bdMoonHalo)" />
        <circle cx="1170" cy="178" r="52" fill="url(#bdMoon)" />
        <g fill="#d9a96a" opacity="0.16">
          <circle cx="1152" cy="162" r="10" />
          <circle cx="1186" cy="190" r="13" />
          <circle cx="1164" cy="200" r="6" />
          <circle cx="1192" cy="160" r="5" />
        </g>
        <g filter="url(#bdBlur8)">
          <ellipse cx="1094" cy="214" rx="112" ry="8" fill="#24365b" opacity="0.36" />
          <ellipse cx="1238" cy="140" rx="74" ry="5" fill="#2a3d63" opacity="0.2" />
        </g>
        {/* Soft moon bloom on top of the wisps keeps the disc luminous */}
        <circle cx="1170" cy="178" r="52" fill="url(#bdMoon)" opacity="0.28" style={{ mixBlendMode: 'screen' }} />

        {/* Distant snow-capped mountains */}
        <path
          d="M -30 652 L 84 566 L 168 598 L 292 488 L 396 574 L 512 512 L 618 602 L 706 568 L 800 620
             L 1268 620 L 1368 566 L 1458 602 L 1562 524 L 1640 588 L 1640 1010 L -30 1010 Z"
          fill="url(#bdFarMountain)"
          opacity="0.93"
        />
        <g fill="#dbe4f6" opacity="0.72" filter="url(#bdBlur2)">
          <path d="M 292 488 L 262 525 L 278 518 L 288 533 L 301 515 L 316 532 L 326 520 Z" />
          <path d="M 512 512 L 488 538 L 500 535 L 510 548 L 520 534 L 534 546 L 540 536 Z" />
          <path d="M 1562 524 L 1535 556 L 1550 549 L 1561 564 L 1573 548 L 1590 560 L 1598 546 Z" />
          <path d="M 84 566 L 64 588 L 78 582 L 86 594 L 96 582 L 108 592 L 114 580 Z" opacity="0.7" />
          <path d="M 1368 566 L 1345 590 L 1358 584 L 1368 596 L 1380 585 L 1393 592 Z" opacity="0.65" />
        </g>

        {/* Mid hills */}
        <path
          d="M -40 696 C 180 646 372 698 568 684 C 760 670 926 714 1124 694 C 1320 676 1484 654 1640 680 L 1640 1010 L -40 1010 Z"
          fill="url(#bdMidHill)"
        />
        <path
          d="M -40 748 C 200 720 424 744 662 736 C 904 728 1178 746 1420 728 C 1514 720 1584 724 1640 736 L 1640 1010 L -40 1010 Z"
          fill="#14263e"
          opacity="0.88"
        />

        {/* Far snow ridge */}
        <path
          d="M -30 778 C 190 748 400 770 620 762 C 860 754 1070 730 1300 748 C 1440 758 1544 768 1640 756 L 1640 1010 L -30 1010 Z"
          fill="url(#bdSnowFar)"
        />

        {/* Distant pine silhouettes behind the village */}
        <Pine x={52} y={758} height={112} color="#0c2130" snow={0.3} opacity={0.85} />
        <Pine x={112} y={744} height={84} color="#0e2634" snow={0.26} opacity={0.78} />
        <Pine x={372} y={758} height={98} color="#0c2231" snow={0.28} opacity={0.86} />
        <Pine x={438} y={766} height={68} color="#0d2634" snow={0.25} opacity={0.75} />
        <Pine x={1120} y={760} height={82} color="#0d2533" snow={0.25} opacity={0.8} />
        <Pine x={1188} y={748} height={104} color="#0c2130" snow={0.3} opacity={0.86} />
        <Pine x={1552} y={748} height={118} color="#0b2030" snow={0.3} opacity={0.9} />
        <Pine x={1606} y={764} height={86} color="#0d2533" snow={0.25} opacity={0.8} />

        {/* Left cluster of cozy cottages */}
        <Cottage x={186} y={748} scale={1.06} wall="#34242f" />
        <Cottage x={292} y={756} scale={0.78} flip wall="#2c2333" roof="#201b2b" />
        <Pine x={104} y={770} height={96} color="#0a1c2a" snow={0.32} />
        <Pine x={348} y={774} height={88} color="#0a1d2b" snow={0.3} />

        {/* Right cluster: chapel + cottages */}
        <Chapel x={1282} y={748} scale={1.03} />
        <Cottage x={1396} y={756} scale={0.88} wall="#30232f" smoke={false} />
        <Cottage x={1512} y={750} scale={1.04} flip wall="#352530" />
        <Pine x={1196} y={780} height={92} color="#0a1d2b" snow={0.3} />
        <Pine x={1600} y={776} height={100} color="#091b29" snow={0.28} />

        {/* Mid-ground pines framing the scene */}
        <Pine x={34} y={806} height={168} color="#0a1d2b" snow={0.34} />
        <Pine x={142} y={812} height={128} color="#0b2130" snow={0.32} />
        <Pine x={238} y={816} height={142} color="#0c2432" snow={0.3} />
        <Pine x={326} y={806} height={102} color="#0b202e" snow={0.28} />
        <Pine x={424} y={800} height={72} color="#0c2230" snow={0.24} opacity={0.92} />
        <Pine x={510} y={792} height={54} color="#0d2432" snow={0.2} opacity={0.85} />

        <Pine x={1086} y={792} height={52} color="#0d2432" snow={0.2} opacity={0.85} />
        <Pine x={1176} y={802} height={78} color="#0b202e" snow={0.26} opacity={0.92} />
        <Pine x={1274} y={812} height={112} color="#0b2130" snow={0.3} />
        <Pine x={1392} y={814} height={136} color="#0c2432" snow={0.32} />
        <Pine x={1502} y={812} height={166} color="#0a1d2b" snow={0.34} />
        <Pine x={1588} y={820} height={172} color="#091b29" snow={0.32} />

        {/* Foreground snow field */}
        <path
          d="M -40 798 C 180 774 356 794 528 812 C 724 834 902 818 1080 798 C 1270 778 1472 782 1640 800
             L 1640 1020 L -40 1020 Z"
          fill="url(#bdSnowNear)"
        />

        {/* Warm pool of light on the snow + cool shadows at the edges */}
        <g style={{ mixBlendMode: 'screen' }}>
          <ellipse cx="800" cy="886" rx="360" ry="74" fill="#ffc877" opacity="0.42" filter="url(#bdBlur40)" />
          <ellipse cx="250" cy="868" rx="250" ry="42" fill="#ffb36d" opacity="0.22" filter="url(#bdBlur40)" />
          <ellipse cx="1370" cy="862" rx="260" ry="44" fill="#ffb36d" opacity="0.22" filter="url(#bdBlur40)" />
        </g>
        <g filter="url(#bdBlur26)" opacity="0.34">
          <ellipse cx="86" cy="924" rx="240" ry="52" fill="#6f83b3" />
          <ellipse cx="1544" cy="916" rx="230" ry="48" fill="#6f83b3" />
        </g>

        {/* Snow drifts and glints */}
        <g filter="url(#bdBlur4)">
          <path d="M 86 866 C 260 842 436 850 586 884 C 420 866 250 872 86 890 Z" fill="#ffffff" opacity="0.34" />
          <path d="M 1010 884 C 1170 846 1364 840 1524 866 C 1360 856 1180 870 1010 898 Z" fill="#ffffff" opacity="0.3" />
          <path d="M 566 922 C 690 902 838 904 962 926 C 842 916 704 918 566 938 Z" fill="#fff7ec" opacity="0.36" />
          <path d="M 604 838 C 710 826 836 828 926 840" fill="none" stroke="#fff5e6" strokeWidth="3" opacity="0.3" />
        </g>
        <g fill="#fff8eb">
          {[
            [410, 852, 1.8, 0.7],
            [470, 882, 1.3, 0.55],
            [622, 862, 2.1, 0.7],
            [702, 914, 1.4, 0.5],
            [892, 892, 1.7, 0.6],
            [986, 856, 1.4, 0.55],
            [1092, 902, 2.0, 0.65],
            [1222, 862, 1.5, 0.55],
            [530, 938, 1.2, 0.45],
            [1286, 930, 1.3, 0.45],
            [810, 952, 1.2, 0.4],
          ].map(([cx, cy, r, opacity], index) => (
            <circle key={`glint-${index}`} cx={cx} cy={cy} r={r} opacity={opacity} />
          ))}
        </g>

        {/* Foreground framing pines */}
        <g filter="url(#bdBlur2)">
          <Pine x={22} y={936} height={300} color="#071521" snow={0.26} opacity={0.96} />
          <Pine x={132} y={932} height={186} color="#081927" snow={0.24} opacity={0.94} />
          <Pine x={44} y={1010} height={154} color="#06111c" snow={0.18} opacity={0.96} />
          <Pine x={1574} y={938} height={286} color="#071521" snow={0.26} opacity={0.96} />
          <Pine x={1464} y={934} height={178} color="#081927" snow={0.24} opacity={0.94} />
          <Pine x={1556} y={1014} height={152} color="#06111c" snow={0.18} opacity={0.96} />
        </g>

        {/* Little glowing lanterns near the village paths */}
        <g>
          {[
            { x: 508, y: 790 },
            { x: 1092, y: 792 },
          ].map((lantern, index) => (
            <g key={`lantern-${index}`} transform={`translate(${lantern.x} ${lantern.y})`}>
              <circle cx="0" cy="-16" r="26" fill="#ffbe6a" opacity="0.3" filter="url(#bdBlur8)" />
              <rect x="-1" y="-12" width="2" height="18" fill="#1a1b28" />
              <rect x="-4.5" y="-24" width="9" height="12" rx="2" fill="#ffd88f" />
              <path d="M -6 -24 L 0 -30 L 6 -24 Z" fill="#1f1e2c" />
            </g>
          ))}
        </g>

        {/* Bokeh lights floating near the horizon */}
        <g filter="url(#bdBlur8)" style={{ mixBlendMode: 'screen' }}>
          {[
            { x: 388, y: 690, r: 9, o: 0.3, dur: 9, delay: -2 },
            { x: 456, y: 728, r: 6, o: 0.26, dur: 11, delay: -5 },
            { x: 560, y: 676, r: 12, o: 0.17, dur: 12, delay: -1 },
            { x: 1044, y: 682, r: 11, o: 0.18, dur: 10, delay: -3 },
            { x: 1142, y: 726, r: 6.5, o: 0.28, dur: 9, delay: -6 },
            { x: 1214, y: 690, r: 8.5, o: 0.26, dur: 12, delay: -4 },
            { x: 690, y: 654, r: 5, o: 0.2, dur: 8, delay: -1 },
            { x: 912, y: 664, r: 6, o: 0.2, dur: 10, delay: -7 },
          ].map((bokeh, index) => (
            <circle
              key={`bokeh-${index}`}
              className="bd-bokeh"
              cx={bokeh.x}
              cy={bokeh.y}
              r={bokeh.r}
              fill="#ffd48c"
              opacity={bokeh.o}
              style={
                {
                  '--dur': `${bokeh.dur}s`,
                  '--delay': `${bokeh.delay}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </g>
      </svg>

      {/* Shooting stars: one direction per phase, remounted so every streak restarts cleanly */}
      <div className="winter-meteors">
        {activePhase.streaks.map((streak, index) => (
          <span
            key={`meteor-${meteorPhase}-${index}`}
            className="bd-meteor"
            style={
              {
                left: `${streak.left}%`,
                top: `${streak.top}%`,
                width: streak.width,
                '--meteor-angle': `${activePhase.angle}deg`,
                '--meteor-dx': activePhase.dx,
                '--meteor-dy': activePhase.dy,
                '--meteor-travel': `${streak.travel}s`,
                '--meteor-delay': `${streak.delay}s`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      <div className="winter-backdrop__glow" />
      <div className="winter-backdrop__vignette" />
      <div className="winter-backdrop__grain" />
    </div>
  );
};
