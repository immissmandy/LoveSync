import type { MascotAccessory, MascotAnimal } from '@lovesync/shared';

export type MascotMoodPose = 'idle' | 'happy' | 'sleepy' | 'bounce' | 'wave' | 'hug';

interface MascotProps {
  animal?: MascotAnimal;
  color?: string;
  accessory?: MascotAccessory;
  pose?: MascotMoodPose;
  size?: number;
  className?: string;
  label?: string;
}

/**
 * Hand-crafted studio SVG mascot representing each partner.
 * Cohesive kawaii-storybook line art — warm ink outlines, soft cheeks, never sad or guilty.
 */
export function Mascot({
  animal = 'cat',
  color = '#C65D7B',
  accessory = 'none',
  pose = 'idle',
  size = 76,
  className = '',
  label,
}: MascotProps) {
  const isSleepy = pose === 'sleepy';
  const isHappy = pose === 'happy' || pose === 'hug';
  const animClass =
    pose === 'bounce'
      ? 'animate-pulse-soft'
      : pose === 'idle' || pose === 'sleepy'
        ? 'animate-float'
        : '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      className={`${animClass} ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* Soft ground shadow */}
      <ellipse cx="60" cy="106" rx="28" ry="6" fill="var(--border-strong)" opacity="0.45" />

      {/* Ears / species silhouette behind head */}
      {animal === 'cat' && (
        <g>
          <path d="M26 50 L31 18 L54 38 Z" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4.2" strokeLinejoin="round" />
          <path d="M33 44 L36 27 L48 39 Z" fill={color} opacity="0.38" />
          <path d="M94 50 L89 18 L66 38 Z" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4.2" strokeLinejoin="round" />
          <path d="M87 44 L84 27 L72 39 Z" fill={color} opacity="0.38" />
        </g>
      )}

      {animal === 'bunny' && (
        <g>
          <ellipse cx="42" cy="28" rx="11" ry="22" transform="rotate(-10 42 28)" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4.2" />
          <ellipse cx="42" cy="29" rx="5.5" ry="14" transform="rotate(-10 42 29)" fill={color} opacity="0.35" />
          <ellipse cx="78" cy="28" rx="11" ry="22" transform="rotate(10 78 28)" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4.2" />
          <ellipse cx="78" cy="29" rx="5.5" ry="14" transform="rotate(10 78 29)" fill={color} opacity="0.35" />
        </g>
      )}

      {animal === 'fox' && (
        <g>
          <path d="M22 52 L28 14 L56 38 Z" fill={color} stroke="var(--ink)" strokeWidth="4.2" strokeLinejoin="round" />
          <path d="M32 45 L34 25 L48 39 Z" fill="var(--surface)" opacity="0.88" />
          <path d="M98 52 L92 14 L64 38 Z" fill={color} stroke="var(--ink)" strokeWidth="4.2" strokeLinejoin="round" />
          <path d="M88 45 L86 25 L72 39 Z" fill="var(--surface)" opacity="0.88" />
        </g>
      )}

      {animal === 'bear' && (
        <g>
          <circle cx="32" cy="36" r="14" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4.2" />
          <circle cx="32" cy="36" r="7.5" fill={color} opacity="0.32" />
          <circle cx="88" cy="36" r="14" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4.2" />
          <circle cx="88" cy="36" r="7.5" fill={color} opacity="0.32" />
        </g>
      )}

      {animal === 'penguin' && (
        <g>
          <path d="M24 68 C16 74 16 86 26 88" stroke="var(--ink)" strokeWidth="4.2" strokeLinecap="round" fill={color} />
          <path d="M96 68 C104 74 104 86 94 88" stroke="var(--ink)" strokeWidth="4.2" strokeLinecap="round" fill={color} />
        </g>
      )}

      {/* Main plump body-head */}
      <ellipse
        cx="60"
        cy="68"
        rx={animal === 'penguin' ? 36 : 40}
        ry="35"
        fill={animal === 'fox' ? color : animal === 'penguin' ? color : 'var(--surface)'}
        stroke="var(--ink)"
        strokeWidth="4.4"
      />

      {/* Species facial patches */}
      {animal === 'fox' && (
        <path
          d="M22 66 C34 64 46 72 60 80 C74 72 86 64 98 66 C96 89 80 103 60 103 C40 103 24 89 22 66 Z"
          fill="var(--surface)"
          opacity="0.96"
        />
      )}
      {animal === 'penguin' && (
        <ellipse cx="60" cy="74" rx="26" ry="25" fill="var(--surface)" />
      )}
      {animal === 'bear' && (
        <ellipse cx="60" cy="75" rx="15" ry="11" fill={color} opacity="0.16" />
      )}

      {/* Accent ear/forehead marking for cat */}
      {animal === 'cat' && (
        <path d="M51 35 Q60 44 69 35" stroke={color} strokeWidth="4" strokeLinecap="round" opacity="0.55" />
      )}

      {/* Little collar/tint band */}
      {animal !== 'penguin' && accessory !== 'scarf' && (
        <path d="M35 95 Q60 102 85 95" stroke={color} strokeWidth="5" strokeLinecap="round" opacity="0.6" />
      )}

      <g className="mascot-eyes">
      {isSleepy ? (
        <g stroke="var(--ink)" strokeWidth="3.8" strokeLinecap="round">
          <path d="M40 65 Q46 70 52 65" fill="none" />
          <path d="M68 65 Q74 70 80 65" fill="none" />
        </g>
      ) : isHappy ? (
        <g stroke="var(--ink)" strokeWidth="3.8" strokeLinecap="round">
          <path d="M40 67 Q46 60 52 67" fill="none" />
          <path d="M68 67 Q74 60 80 67" fill="none" />
        </g>
      ) : (
        <g>
          <circle cx="46" cy="65" r="4.6" fill="var(--ink)" />
          <circle cx="44.4" cy="63.3" r="1.6" fill="#FFFFFF" />
          <circle cx="74" cy="65" r="4.6" fill="var(--ink)" />
          <circle cx="72.4" cy="63.3" r="1.6" fill="#FFFFFF" />
        </g>
      )}

      </g>
      {/* Rosy cheeks */}
      <ellipse cx="34" cy="75" rx="7" ry="4.2" fill="var(--cheek)" opacity="0.62" />
      <ellipse cx="86" cy="75" rx="7" ry="4.2" fill="var(--cheek)" opacity="0.62" />

      {/* Nose & gentle smile */}
      {animal === 'penguin' ? (
        <path d="M53 71 L67 71 L60 80 Z" fill="#F0B45B" stroke="var(--ink)" strokeWidth="2.8" strokeLinejoin="round" />
      ) : (
        <g>
          <ellipse cx="60" cy="71" rx="3.4" ry="2.4" fill="var(--ink)" />
          <path d="M53 75.5 Q56.5 79.5 60 75.5 Q63.5 79.5 67 75.5" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" fill="none" />
        </g>
      )}

      {/* Cat whiskers */}
      {animal === 'cat' && (
        <g stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" opacity="0.45">
          <line x1="20" y1="68" x2="29" y2="70" />
          <line x1="19" y1="75" x2="28" y2="75" />
          <line x1="100" y1="68" x2="91" y2="70" />
          <line x1="101" y1="75" x2="92" y2="75" />
        </g>
      )}

      {/* Cute little waving paw */}
      {pose === 'wave' && (
        <circle cx="96" cy="82" r="9" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.6" />
      )}

      {/* Accessories */}
      {accessory === 'bow' && (
        <g transform="translate(78 36) rotate(14)">
          <path d="M0 0 C-10 -9 -16 4 -10 8 C-5 11 -1 5 0 0 Z" fill={color} stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
          <path d="M0 0 C10 -9 16 4 10 8 C5 11 1 5 0 0 Z" fill={color} stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="0" cy="2" r="4" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2.8" />
        </g>
      )}

      {accessory === 'scarf' && (
        <g>
          <path d="M28 92 Q60 103 92 92 C94 98 90 102 85 103 Q60 110 35 103 C30 102 26 98 28 92 Z" fill={color} stroke="var(--ink)" strokeWidth="3.4" strokeLinejoin="round" />
          <rect x="68" y="96" width="11" height="16" rx="4" fill={color} stroke="var(--ink)" strokeWidth="3.2" />
        </g>
      )}

      {accessory === 'crown' && (
        <path
          d="M44 37 L47 21 L60 30 L73 21 L76 37 Z"
          fill="#F4CE86"
          stroke="var(--ink)"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      )}

      {accessory === 'starclip' && (
        <path
          d="M36 41 l3 6 6 2 -5 4 1 6 -5 -3 -5 3 1 -6 -5 -4 6 -2 z"
          fill="#F4CE86"
          stroke="var(--ink)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}

      {accessory === 'glasses' && (
        <g stroke="var(--ink)" strokeWidth="3" fill="none">
          <circle cx="46" cy="65" r="11" fill="var(--surface)" fillOpacity="0.25" />
          <circle cx="74" cy="65" r="11" fill="var(--surface)" fillOpacity="0.25" />
          <line x1="57" y1="64" x2="63" y2="64" />
        </g>
      )}

      {accessory === 'beanie' && (
        <g>
          <path d="M32 45 C36 22 84 22 88 45 Z" fill={color} stroke="var(--ink)" strokeWidth="3.4" strokeLinejoin="round" />
          <rect x="29" y="40" width="62" height="10" rx="5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" />
          <circle cx="60" cy="21" r="6" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3" />
        </g>
      )}

      {accessory === 'flower' && (
        <g transform="translate(82 40)">
          <circle cx="0" cy="-6" r="5" fill={color} stroke="var(--ink)" strokeWidth="2.2" />
          <circle cx="6" cy="-1" r="5" fill={color} stroke="var(--ink)" strokeWidth="2.2" />
          <circle cx="4" cy="6" r="5" fill={color} stroke="var(--ink)" strokeWidth="2.2" />
          <circle cx="-4" cy="6" r="5" fill={color} stroke="var(--ink)" strokeWidth="2.2" />
          <circle cx="-6" cy="-1" r="5" fill={color} stroke="var(--ink)" strokeWidth="2.2" />
          <circle cx="0" cy="0" r="4" fill="#F4CE86" stroke="var(--ink)" strokeWidth="2" />
        </g>
      )}

      {accessory === 'moonhat' && (
        <g>
          <path d="M34 44 C40 16 74 12 88 26 C78 24 72 32 82 44 Z" fill="#2B2240" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
          <rect x="29" y="39" width="58" height="9" rx="4.5" fill="var(--lavender)" stroke="var(--ink)" strokeWidth="2.8" />
          <circle cx="88" cy="27" r="5" fill="#F4CE86" stroke="var(--ink)" strokeWidth="2.4" />
        </g>
      )}

      {accessory === 'sakura' && (
        <g transform="translate(36 42)">
          <circle cx="0" cy="-5" r="4.5" fill="#F7DCE5" stroke="var(--ink)" strokeWidth="1.9" />
          <circle cx="5" cy="-1" r="4.5" fill="#F2A5BE" stroke="var(--ink)" strokeWidth="1.9" />
          <circle cx="3" cy="5" r="4.5" fill="#F7DCE5" stroke="var(--ink)" strokeWidth="1.9" />
          <circle cx="-3" cy="5" r="4.5" fill="#F2A5BE" stroke="var(--ink)" strokeWidth="1.9" />
          <circle cx="-5" cy="-1" r="4.5" fill="#F7DCE5" stroke="var(--ink)" strokeWidth="1.9" />
          <circle cx="0" cy="0" r="2.8" fill="#F4CE86" />
        </g>
      )}

      {accessory === 'headphones' && (
        <g>
          <path d="M24 62 C24 28 96 28 96 62" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" fill="none" />
          <rect x="16" y="56" width="12" height="22" rx="6" fill={color} stroke="var(--ink)" strokeWidth="3" />
          <rect x="92" y="56" width="12" height="22" rx="6" fill={color} stroke="var(--ink)" strokeWidth="3" />
        </g>
      )}

      {/* Tiny peaceful zzz when sleepy */}
      {isSleepy && (
        <g fill="var(--lavender)" stroke="var(--ink)" strokeWidth="1.2" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="13">
          <text x="90" y="34">z</text>
          <text x="99" y="24" fontSize="10">z</text>
        </g>
      )}
    </svg>
  );
}
