/** Bespoke hand-drawn spot illustrations for LoveSync menus & activity shortcuts.
 *  Cohesive kawaii-stationery line art matching Mascot.tsx & Stickers.tsx.
 *  All theme-aware via CSS variables — zero generic icon-in-box SaaS styling. */

export function LiveTouchSpotArt({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Gentle overlapping touch ripples */}
      <circle cx="34" cy="44" r="24" stroke="var(--primary)" strokeWidth="1.6" strokeDasharray="3 4" opacity="0.55" />
      <circle cx="46" cy="44" r="18" stroke="var(--lavender)" strokeWidth="1.6" strokeDasharray="3 4" opacity="0.65" />
      {/* Two glowing fingertips / touch orbs */}
      <circle cx="33" cy="44" r="11" fill="var(--primary)" opacity="0.82" stroke="var(--ink)" strokeWidth="2.4" />
      <circle cx="47" cy="44" r="11" fill="var(--lavender)" opacity="0.85" stroke="var(--ink)" strokeWidth="2.4" />
      {/* Tiny meeting heart above */}
      <path
        d="M40 28 C40 28 31 22 31 16.5 C31 13 34 11 37 12.8 C38.5 13.7 39.5 15 40 16.3 C40.5 15 41.5 13.7 43 12.8 C46 11 49 13 49 16.5 C49 22 40 28 40 28 Z"
        fill="var(--primary)"
        stroke="var(--ink)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="24" r="2" fill="var(--star-glow)" />
      <circle cx="62" cy="26" r="1.8" fill="var(--mint)" />
    </svg>
  );
}

export function DrawingSpotArt({ size = 60 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Tilted mini sketchbook page */}
      <g transform="rotate(-7 40 42)">
        <rect x="14" y="18" width="44" height="50" rx="7" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.5" />
        {/* Little doodle wave & heart */}
        <path d="M22 46 Q29 36 36 44 T50 38" stroke="var(--primary)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path d="M31 32 C31 32 25 28 25 24.5 C25 22.3 27 21 29 22.3 C30 23 30.6 24 31 24.6 C31.4 24 32 23 33 22.3 C35 21 37 22.3 37 24.5 C37 28 31 32 31 32 Z" fill="var(--primary-soft)" stroke="var(--primary)" strokeWidth="1.6" />
        <circle cx="44" cy="56" r="2.2" fill="var(--lavender)" />
        <circle cx="25" cy="57" r="1.8" fill="var(--mint)" />
      </g>
      {/* Cute pastel pencil */}
      <g transform="translate(52 18) rotate(32)">
        <rect x="0" y="0" width="9" height="36" rx="3" fill="var(--star-glow)" stroke="var(--ink)" strokeWidth="2.2" />
        <rect x="0" y="0" width="9" height="7" rx="2" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2" />
        <path d="M0.5 35 L4.5 44 L8.5 35 Z" fill="#F5DFCC" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="4.5" cy="43" r="1.3" fill="var(--ink)" />
      </g>
    </svg>
  );
}

export function HighFiveSpotArt({ size = 60 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Spark burst where paws meet */}
      <path d="M40 12 L40 20 M28 16 L32 22 M52 16 L48 22" stroke="var(--star-glow)" strokeWidth="2.6" strokeLinecap="round" />
      {/* Left tilted cat paw */}
      <g transform="translate(6 22) rotate(-18 22 24)">
        <ellipse cx="22" cy="30" rx="14" ry="15" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.4" />
        <ellipse cx="22" cy="33" rx="7.5" ry="6" fill="var(--primary)" opacity="0.72" />
        <circle cx="13" cy="21" r="4" fill="var(--primary)" opacity="0.65" />
        <circle cx="22" cy="17" r="4.2" fill="var(--primary)" opacity="0.65" />
        <circle cx="31" cy="21" r="4" fill="var(--primary)" opacity="0.65" />
      </g>
      {/* Right tilted cat paw */}
      <g transform="translate(32 20) rotate(18 22 24)">
        <ellipse cx="22" cy="30" rx="14" ry="15" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.4" />
        <ellipse cx="22" cy="33" rx="7.5" ry="6" fill="var(--mint)" stroke="var(--ink)" strokeWidth="1" />
        <circle cx="13" cy="21" r="4" fill="var(--mint)" />
        <circle cx="22" cy="17" r="4.2" fill="var(--mint)" />
        <circle cx="31" cy="21" r="4" fill="var(--mint)" />
      </g>
    </svg>
  );
}

export function PuzzleSpotArt({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <g transform="rotate(-4 40 40)">
        <rect x="14" y="14" width="24" height="24" rx="5" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="2.4" />
        <circle cx="38" cy="26" r="5" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="2.2" />
        <rect x="42" y="14" width="24" height="24" rx="5" fill="var(--butter)" stroke="var(--ink)" strokeWidth="2.4" />
        <rect x="14" y="42" width="24" height="24" rx="5" fill="var(--mint)" stroke="var(--ink)" strokeWidth="2.4" />
        <rect x="42" y="42" width="24" height="24" rx="5" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="2.4" />
        <circle cx="54" cy="42" r="5" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="2.2" />
        {/* Tiny playful star center */}
        <path d="M26 22 l1.5 3.2 3.5 1.3 -3.5 1.3 -1.5 3.2 -1.5 -3.2 -3.5 -1.3 3.5 -1.3z" fill="var(--primary)" />
      </g>
    </svg>
  );
}

export function DailyQuestionSpotArt({ size = 58 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Folded note card */}
      <g transform="rotate(4 40 40)">
        <rect x="14" y="16" width="52" height="48" rx="9" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.4" />
        {/* Soft ruled lines */}
        <path d="M24 34 h32 M24 44 h24 M24 54 h16" stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" />
        {/* Washi tape top strip */}
        <rect x="29" y="10" width="22" height="9" rx="2" fill="var(--primary-soft)" opacity="0.9" transform="rotate(-4 40 14)" />
        {/* Friendly serif-like sparkle question dot */}
        <circle cx="54" cy="28" r="7" fill="var(--primary)" />
        <text x="54" y="32" fill="#FFFFFF" fontSize="11" fontWeight="800" fontFamily="Nunito, sans-serif" textAnchor="middle">?</text>
      </g>
    </svg>
  );
}

export function DateIdeasSpotArt({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Back ticket */}
      <g transform="rotate(-11 36 42)">
        <rect x="14" y="26" width="44" height="28" rx="5" fill="var(--mint)" stroke="var(--ink)" strokeWidth="2.2" />
        <line x1="26" y1="26" x2="26" y2="54" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.4" />
      </g>
      {/* Front ticket */}
      <g transform="rotate(8 44 42)">
        <rect x="20" y="28" width="44" height="28" rx="5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.4" />
        <line x1="33" y1="28" x2="33" y2="56" stroke="var(--primary)" strokeWidth="1.6" strokeDasharray="3 3" opacity="0.55" />
        <path d="M49 48 C49 48 42 43.5 42 39.5 C42 37 44 35.5 46 36.8 C47.3 37.6 48.3 38.6 49 39.8 C49.7 38.6 50.7 37.6 52 36.8 C54 35.5 56 37 56 39.5 C56 43.5 49 48 49 48 Z" fill="var(--primary)" />
      </g>
    </svg>
  );
}

export function TimeCapsuleSpotArt({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Sealed letter envelope */}
      <g transform="rotate(-5 40 42)">
        <rect x="12" y="24" width="56" height="36" rx="7" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.4" />
        <path d="M13 26 L40 46 L67 26" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="40" cy="44" r="7.5" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2" />
        <path d="M40 47.4 C40 47.4 36.3 44.8 36.3 42.6 C36.3 41 37.5 40 38.8 40.9 C39.4 41.3 39.8 41.8 40 42.3 C40.2 41.8 40.6 41.3 41.2 40.9 C42.5 40 43.7 41 43.7 42.6 C43.7 44.8 40 47.4 40 47.4 Z" fill="#FFFFFF" />
      </g>
      <path d="M60 14 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2z" fill="var(--star-glow)" />
    </svg>
  );
}

export function EveningRitualSpotArt({ size = 58 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      {/* Twilight postcard */}
      <rect x="12" y="20" width="56" height="40" rx="8" fill="#231D33" stroke="#E5DDF5" strokeWidth="2" />
      {/* Glowing paired strokes */}
      <path d="M20 46 Q32 30 44 42 T60 36" stroke="#F2A5BE" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M20 50 Q35 56 58 44" stroke="#B9A5DF" strokeWidth="2.8" strokeLinecap="round" fill="none" opacity="0.85" />
      {/* Crescent moon */}
      <path d="M54 24 A7 7 0 1 0 61 34 A5.5 5.5 0 1 1 54 24 Z" fill="#F4CE86" />
      <circle cx="25" cy="29" r="1.8" fill="#F4CE86" />
      <circle cx="36" cy="26" r="1.2" fill="#FFF9F6" opacity="0.8" />
    </svg>
  );
}

export function StarJarSpotArt({ size = 58 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <rect x="29" y="10" width="22" height="8" rx="3" fill="#C9A27C" stroke="var(--ink)" strokeWidth="2.2" />
      <path
        d="M27 18 L53 18 L57 26 C63 29 66 35 66 44 L66 60 C66 68 60 72 52 72 L28 72 C20 72 14 68 14 60 L14 44 C14 35 17 29 23 26 Z"
        fill="var(--surface)"
        stroke="var(--ink)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M23 36 L23 58" stroke="var(--border-strong)" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
      <path d="M35 46 l2 4 4.5 1.2 -3.4 2.8 .8 4.4 -3.9 -2.2 -3.9 2.2 .8 -4.4 -3.4 -2.8 4.5 -1.2z" fill="var(--star-glow)" stroke="var(--ink)" strokeWidth="1.2" />
      <path d="M49 54 l1.8 3.6 4 1 -3 2.6 .7 4 -3.5 -2 -3.5 2 .7 -4 -3 -2.6 4 -1z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="1.1" />
      <path d="M46 34 l1.5 3 3.2 1 -2.4 2 .5 3.2 -2.8 -1.6 -2.8 1.6 .5 -3.2 -2.4 -2 3.2 -1z" fill="var(--mint)" stroke="var(--ink)" strokeWidth="1" />
    </svg>
  );
}

export function OpenWhenSpotArt({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <g transform="rotate(-8 34 40)">
        <rect x="10" y="26" width="44" height="30" rx="6" fill="var(--butter)" stroke="var(--ink)" strokeWidth="2.2" />
        <path d="M12 28 L32 43 L52 28" stroke="var(--ink)" strokeWidth="1.8" opacity="0.5" fill="none" />
      </g>
      <g transform="rotate(6 46 42)">
        <rect x="24" y="28" width="46" height="30" rx="6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.4" />
        <path d="M25 30 L47 46 L69 30" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="47" cy="45" r="6" fill="var(--primary)" stroke="var(--ink)" strokeWidth="1.8" />
      </g>
      <path d="M62 16 l1.8 4 4 1.8 -4 1.8 -1.8 4 -1.8 -4 -4 -1.8 4 -1.8z" fill="var(--primary)" />
    </svg>
  );
}
