import type { StickerId } from '@lovesync/shared';

export function StickerArt({ id, size = 112 }: { id: StickerId; size?: number }) {
  switch (id) {
    case 'cuddlingCats':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Cuddling cats">
          <circle cx="60" cy="62" r="48" fill="var(--primary-soft)" opacity="0.65" />
          <path d="M58 34 C58 34 45 24 45 17 C45 11 52 9 56 14 C57 15 58 17 58 18 C58 17 59 15 60 14 C64 9 71 11 71 17 C71 24 58 34 58 34 Z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
          <g transform="translate(8 26)">
            <path d="M18 32 L22 14 L36 26" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M56 32 L52 14 L38 26" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
            <ellipse cx="37" cy="48" rx="26" ry="23" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
            <path d="M27 46 Q31 50 35 46" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M40 46 Q44 50 48 46" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <ellipse cx="22" cy="53" rx="4.5" ry="2.8" fill="var(--cheek)" opacity="0.65" />
          </g>
          <g transform="translate(38 30)">
            <path d="M18 30 L22 12 L36 24" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M56 30 L52 12 L38 24" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
            <ellipse cx="37" cy="46" rx="25" ry="22" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="3.5" />
            <path d="M27 44 Q31 48 35 44" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M40 44 Q44 48 48 44" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <ellipse cx="52" cy="51" rx="4.5" ry="2.8" fill="var(--cheek)" opacity="0.65" />
          </g>
        </svg>
      );
    case 'loveLetterCat':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Cat with love letter">
          <circle cx="60" cy="60" r="46" fill="var(--butter)" opacity="0.7" />
          <path d="M36 44 L40 20 L55 34" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M84 44 L80 20 L65 34" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <ellipse cx="60" cy="58" rx="30" ry="26" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
          <circle cx="49" cy="54" r="3.4" fill="var(--ink)" />
          <circle cx="71" cy="54" r="3.4" fill="var(--ink)" />
          <ellipse cx="40" cy="62" rx="5" ry="3" fill="var(--cheek)" opacity="0.7" />
          <ellipse cx="80" cy="62" rx="5" ry="3" fill="var(--cheek)" opacity="0.7" />
          <path d="M55 61 Q60 66 65 61" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          {/* Envelope held in front */}
          <rect x="28" y="68" width="64" height="36" rx="8" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
          <path d="M30 70 L60 90 L90 70" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" fill="none" />
          <circle cx="60" cy="86" r="8" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2.4" />
        </svg>
      );
    case 'blanketCat':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Cat under blanket">
          <circle cx="60" cy="62" r="46" fill="var(--lavender)" opacity="0.45" />
          <path d="M38 48 L42 26 L56 38" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M82 48 L78 26 L64 38" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <ellipse cx="60" cy="58" rx="28" ry="24" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
          <path d="M46 56 Q50 60 54 56" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M66 56 Q70 60 74 56" stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <ellipse cx="42" cy="63" rx="4.8" ry="3" fill="var(--cheek)" opacity="0.65" />
          <ellipse cx="78" cy="63" rx="4.8" ry="3" fill="var(--cheek)" opacity="0.65" />
          <path d="M18 76 C22 60 98 60 102 76 L98 98 C82 106 38 106 22 98 Z" fill="var(--mint)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M32 79 Q46 86 60 79 T88 79" stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" opacity="0.3" fill="none" />
          <path d="M84 30 l3 6 6 2 -6 2 -3 6 -3 -6 -6 -2 6 -2z" fill="var(--star-glow)" />
        </svg>
      );
    case 'sleepingMoon':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Sleeping moon">
          <circle cx="60" cy="60" r="46" fill="var(--lavender)" opacity="0.35" />
          <path
            d="M74 22 A36 36 0 1 0 98 78 A28 28 0 1 1 74 22 Z"
            fill="var(--star-glow)"
            stroke="var(--ink)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path d="M44 58 Q49 63 54 58" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M51 72 Q58 76 63 71" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <ellipse cx="42" cy="67" rx="5" ry="3" fill="var(--cheek)" opacity="0.65" />
          <path d="M84 32 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="2" />
          <circle cx="96" cy="52" r="3" fill="var(--mint)" />
        </svg>
      );
    case 'wingedHeart':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Winged heart">
          <circle cx="60" cy="62" r="44" fill="var(--primary-soft)" opacity="0.55" />
          <path d="M42 58 C24 38 10 46 16 62 C8 68 18 82 32 76 C24 84 36 90 46 76" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M78 58 C96 38 110 46 104 62 C112 68 102 82 88 76 C96 84 84 90 74 76" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M60 92 C60 92 34 74 34 54 C34 42 44 35 53 41 C56 43 59 47 60 50 C61 47 64 43 67 41 C76 35 86 42 86 54 C86 74 60 92 60 92 Z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M45 48 c-3 2 -4 6 -3 10" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    case 'ghostHeart':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Little ghost with heart">
          <circle cx="60" cy="60" r="46" fill="var(--mint)" opacity="0.45" />
          <path
            d="M32 94 L32 54 C32 34 45 22 60 22 C75 22 88 34 88 54 L88 94 Q80 86 72 94 Q64 86 60 94 Q56 86 48 94 Q40 86 32 94 Z"
            fill="var(--surface)"
            stroke="var(--ink)"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <circle cx="50" cy="52" r="3.6" fill="var(--ink)" />
          <circle cx="70" cy="52" r="3.6" fill="var(--ink)" />
          <ellipse cx="42" cy="60" rx="5" ry="3" fill="var(--cheek)" opacity="0.7" />
          <ellipse cx="78" cy="60" rx="5" ry="3" fill="var(--cheek)" opacity="0.7" />
          <path d="M60 80 C60 80 48 72 48 65 C48 60 53 57 57 60 C59 61 60 63 60 64 C60 63 61 61 63 60 C67 57 72 60 72 65 C72 72 60 80 60 80 Z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2.4" strokeLinejoin="round" />
        </svg>
      );
    case 'teaMugs':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Two cozy tea mugs">
          <circle cx="60" cy="64" r="44" fill="var(--butter)" opacity="0.55" />
          <path d="M36 42 Q40 34 36 26" stroke="var(--lavender)" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M78 40 Q82 32 78 24" stroke="var(--primary)" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <rect x="20" y="54" width="34" height="36" rx="8" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="3.2" />
          <path d="M54 62 C62 62 62 78 54 78" stroke="var(--ink)" strokeWidth="3.2" fill="none" />
          <rect x="64" y="54" width="34" height="36" rx="8" fill="var(--mint)" stroke="var(--ink)" strokeWidth="3.2" />
          <path d="M98 62 C106 62 106 78 98 78" stroke="var(--ink)" strokeWidth="3.2" fill="none" />
          <path d="M60 36 C60 36 52 30 52 25 C52 21 56 19 58 21 C59 22 60 23 60 24 C60 23 61 22 62 21 C64 19 68 21 68 25 C68 30 60 36 60 36 Z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2.2" />
        </svg>
      );
    case 'starJar':
      return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-label="Little jar of stars">
          <circle cx="60" cy="64" r="46" fill="var(--lavender)" opacity="0.4" />
          <rect x="44" y="20" width="32" height="12" rx="4" fill="#D4A67C" stroke="var(--ink)" strokeWidth="3.2" />
          <rect x="30" y="34" width="60" height="68" rx="18" fill="var(--surface)" fillOpacity="0.88" stroke="var(--ink)" strokeWidth="3.5" />
          <path d="M46 58 l3 6 6 2 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -2z" fill="var(--star-glow)" stroke="var(--ink)" strokeWidth="1.6" />
          <path d="M72 72 l3 6 6 2 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -2z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="1.6" />
          <path d="M52 82 l2.5 5 5 1.5 -4 3.5 1 5 -4.5 -2.5 -4.5 2.5 1 -5 -4 -3.5 5 -1.5z" fill="var(--mint)" stroke="var(--ink)" strokeWidth="1.4" />
          <path d="M74 48 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2z" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="1.4" />
        </svg>
      );
  }
}
