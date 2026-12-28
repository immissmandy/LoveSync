import type { MemoryStarDTO } from '@lovesync/shared';

interface StarJarProps {
  stars: MemoryStarDTO[];
  compact?: boolean;
  onSelectStar?: (star: MemoryStarDTO) => void;
}

/** Deterministic organic positions inside the rounded glass jar belly. */
function computeStarPosition(seed: number, index: number, total: number) {
  const s1 = Math.sin(seed * 12.9898 + index * 78.233) * 43758.5453;
  const s2 = Math.sin(seed * 93.9898 + index * 41.233) * 28473.1234;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  // Stack from bottom gently as more stars are collected
  const layer = Math.min(1, total > 0 ? index / Math.max(total, 12) : 0);
  const x = 66 + r1 * 128;
  const y = 246 - layer * 110 - r2 * 48;
  const size = 11 + (r1 * 6);
  const rot = (r2 - 0.5) * 40;
  return { x, y, size, rot };
}

function starPath(cx: number, cy: number, outer: number): string {
  const inner = outer * 0.48;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

export function StarJar({ stars, compact = false, onSelectStar }: StarJarProps) {
  const visible = stars.slice(0, compact ? 18 : 60);
  return (
    <svg
      viewBox="0 0 260 300"
      fill="none"
      className={compact ? 'h-36 w-auto' : 'mx-auto h-72 w-auto max-w-full'}
      role="img"
      aria-label={`Star jar with ${stars.length} stars`}
    >
      {/* Ambient glow */}
      <ellipse cx="130" cy="268" rx="82" ry="14" fill="var(--lavender)" opacity="0.28" />
      {/* Cork lid */}
      <rect x="90" y="22" width="80" height="24" rx="8" fill="#C9A27C" stroke="var(--ink)" strokeWidth="4" />
      <rect x="82" y="42" width="96" height="14" rx="7" fill="var(--surface)" stroke="var(--ink)" strokeWidth="4" />
      {/* Twine ribbon */}
      <path d="M88 59 Q130 68 172 59" stroke="var(--primary)" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M126 64 L118 82 M134 64 L142 82" stroke="var(--primary)" strokeWidth="3.2" strokeLinecap="round" />

      {/* Jar body */}
      <path
        d="M84 56 L176 56 L186 78 C206 86 216 108 216 138 L216 228 C216 254 196 268 170 268 L90 268 C64 268 44 254 44 228 L44 138 C44 108 54 86 74 78 Z"
        fill="var(--surface)"
        fillOpacity="0.62"
        stroke="var(--ink)"
        strokeWidth="4.2"
        strokeLinejoin="round"
      />
      {/* Glass shine highlight */}
      <path d="M68 122 L68 216" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" opacity="0.55" />
      <circle cx="68" cy="108" r="3.5" fill="#FFFFFF" opacity="0.6" />

      {/* Collected stars inside */}
      {visible.map((star, idx) => {
        const pos = computeStarPosition(star.seed, idx, visible.length);
        return (
          <g
            key={star.id}
            transform={`rotate(${pos.rot} ${pos.x} ${pos.y})`}
            style={{ cursor: onSelectStar ? 'pointer' : 'default' }}
            onClick={onSelectStar ? () => onSelectStar(star) : undefined}
            role={onSelectStar ? 'button' : undefined}
            tabIndex={onSelectStar ? 0 : undefined}
            aria-label={onSelectStar ? star.title : undefined}
            onKeyDown={
              onSelectStar
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectStar(star);
                    }
                  }
                : undefined
            }
          >
            <path
              d={starPath(pos.x, pos.y, pos.size)}
              fill={star.color || 'var(--star-glow)'}
              stroke="var(--ink)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              className="animate-twinkle"
              style={{ animationDelay: `${(idx % 7) * 0.35}s` }}
            />
          </g>
        );
      })}

      {/* Gentle idle sparkle when empty */}
      {visible.length === 0 && (
        <path
          d={starPath(130, 195, 16)}
          fill="var(--butter)"
          stroke="var(--border-strong)"
          strokeWidth="2.5"
          strokeDasharray="4 3"
        />
      )}
    </svg>
  );
}
