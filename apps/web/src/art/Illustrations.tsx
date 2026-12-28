/** Hand-drawn studio SVG scenes & empty-state illustrations. Local & theme-aware. */

export function CosmosBannerIllustration({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 150" fill="none" className={className} aria-hidden="true">
      {/* Subtle constellation arcs */}
      <path d="M48 42 Q120 18 180 48 T312 38" stroke="var(--lavender)" strokeWidth="1.6" strokeDasharray="4 6" opacity="0.7" />
      <circle cx="48" cy="42" r="4" fill="var(--star-glow)" className="animate-twinkle" />
      <circle cx="180" cy="48" r="3.5" fill="var(--primary)" className="animate-twinkle" />
      <circle cx="312" cy="38" r="4" fill="var(--mint)" className="animate-twinkle" />
      {/* Little ringed planet */}
      <g transform="translate(274 68)">
        <ellipse cx="0" cy="0" rx="28" ry="8" transform="rotate(-16)" stroke="var(--lavender)" strokeWidth="3" fill="none" />
        <circle cx="0" cy="0" r="14" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="2.8" />
        <path d="M-26 7 Q0 1 26 -7" stroke="var(--lavender)" strokeWidth="3" strokeLinecap="round" fill="none" />
      </g>
      {/* Crescent moon */}
      <path
        d="M84 56 A20 20 0 1 0 100 84 A16 16 0 1 1 84 56 Z"
        fill="var(--star-glow)"
        stroke="var(--ink)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Fluffy pastel clouds */}
      <path
        d="M28 118 C28 106 42 100 54 106 C60 94 82 94 88 108 C100 104 112 112 110 122 L28 122 Z"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="2.2"
      />
      <path
        d="M240 122 C240 112 252 108 262 112 C268 100 292 100 298 114 C312 112 324 118 322 126 L240 126 Z"
        fill="var(--surface)"
        stroke="var(--border-strong)"
        strokeWidth="2.2"
      />
      {/* Tiny scattered sparkles */}
      <path d="M138 26 l2.5 5.5 5.5 2.5 -5.5 2.5 -2.5 5.5 -2.5 -5.5 -5.5 -2.5 5.5 -2.5z" fill="var(--star-glow)" />
      <path d="M226 30 l2 4.5 4.5 2 -4.5 2 -2 4.5 -2 -4.5 -4.5 -2 4.5 -2z" fill="var(--primary)" opacity="0.7" />
      {/* Center heart */}
      <path
        d="M180 94 C180 94 162 82 162 69 C162 60 169 55 175 59 C177.5 61 179 63.5 180 65.5 C181 63.5 182.5 61 185 59 C191 55 198 60 198 69 C198 82 180 94 180 94 Z"
        fill="var(--primary)"
        stroke="var(--ink)"
        strokeWidth="2.6"
        strokeLinejoin="round"
        className="animate-pulse-soft"
      />
    </svg>
  );
}

export function EnvelopeSealIllustration({ open = false, size = 110 }: { open?: boolean; size?: number }) {
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 120 96" fill="none" aria-hidden="true">
      <rect x="12" y="26" width="96" height="60" rx="12" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" />
      {open ? (
        <>
          <path d="M14 28 L60 4 L106 28" fill="var(--primary-soft)" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
          <rect x="28" y="16" width="64" height="36" rx="6" fill="var(--butter)" stroke="var(--ink)" strokeWidth="2.6" />
          <path d="M40 28 h40 M40 38 h26" stroke="var(--ink)" strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />
        </>
      ) : (
        <>
          <path d="M14 28 L60 60 L106 28" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" fill="var(--primary-soft)" />
          <circle cx="60" cy="56" r="11" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2.6" />
          <path d="M60 61 C60 61 54 57 54 53.5 C54 51 56 49.5 58 51 C59 51.5 59.6 52.3 60 53 C60.4 52.3 61 51.5 62 51 C64 49.5 66 51 66 53.5 C66 57 60 61 60 61 Z" fill="#FFFFFF" />
        </>
      )}
    </svg>
  );
}

export function SleepingCatEmpty({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.78} viewBox="0 0 140 108" fill="none" aria-hidden="true">
      <ellipse cx="70" cy="88" rx="52" ry="11" fill="var(--primary-soft)" opacity="0.7" />
      {/* Curled cat body */}
      <ellipse cx="70" cy="68" rx="40" ry="22" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" />
      <path d="M104 72 C116 70 118 82 104 86 C92 89 72 88 58 84" stroke="var(--ink)" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M38 56 L42 36 L56 48" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M74 52 L70 36 L58 48" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.2" strokeLinejoin="round" />
      <path d="M44 65 Q48 69 52 65" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M58 65 Q62 69 66 65" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <ellipse cx="40" cy="71" rx="4.5" ry="2.6" fill="var(--cheek)" opacity="0.7" />
      <ellipse cx="70" cy="71" rx="4.5" ry="2.6" fill="var(--cheek)" opacity="0.7" />
      <path d="M104 34 l2.5 5 5 2 -5 2 -2.5 5 -2.5 -5 -5 -2 5 -2z" fill="var(--star-glow)" />
      <text x="86" y="42" fill="var(--lavender)" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="14">z</text>
      <text x="95" y="30" fill="var(--lavender)" fontFamily="Nunito, sans-serif" fontWeight="800" fontSize="11">z</text>
    </svg>
  );
}

export function GhostHeartEmpty({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 110 110" fill="none" aria-hidden="true">
      <circle cx="55" cy="56" r="42" fill="var(--lavender)" opacity="0.38" />
      <path
        d="M30 84 L30 50 C30 33 41 22 55 22 C69 22 80 33 80 50 L80 84 Q73 77 66 84 Q59 77 55 84 Q51 77 44 84 Q37 77 30 84 Z"
        fill="var(--surface)"
        stroke="var(--ink)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="46" cy="49" r="3.2" fill="var(--ink)" />
      <circle cx="64" cy="49" r="3.2" fill="var(--ink)" />
      <ellipse cx="38" cy="56" rx="4.2" ry="2.4" fill="var(--cheek)" opacity="0.7" />
      <ellipse cx="72" cy="56" rx="4.2" ry="2.4" fill="var(--cheek)" opacity="0.7" />
      <path d="M55 72 C55 72 45 65 45 59 C45 55 49 52 52.5 55 C53.8 56 54.6 57.3 55 58.2 C55.4 57.3 56.2 56 57.5 55 C61 52 65 55 65 59 C65 65 55 72 55 72 Z" fill="var(--primary)" stroke="var(--ink)" strokeWidth="2.2" />
    </svg>
  );
}

export function StampBadge({ label, color = 'var(--primary)' }: { label: string; color?: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-xl border-2 border-dashed px-2.5 py-1 text-xs font-bold"
      style={{ borderColor: color, color: 'var(--text)' }}
    >
      <svg width="10" height="10" viewBox="0 0 12 12" fill={color} aria-hidden="true">
        <path d="M6 1 l1.5 3.3 L11 5.5 L8.2 7.8 L9 11 L6 9.2 L3 11 l.8-3.2 L1 5.5 l3.5-1.2z" />
      </svg>
      {label}
    </span>
  );
}

export function CutePawSvg({ color = 'var(--primary)', size = 120, flipped = false }: { color?: string; size?: number; flipped?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      style={flipped ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <circle cx="60" cy="68" r="32" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.8" />
      <ellipse cx="60" cy="74" rx="18" ry="14" fill={color} opacity="0.85" />
      <ellipse cx="32" cy="48" rx="11" ry="14" transform="rotate(-20 32 48)" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
      <ellipse cx="32" cy="49" rx="6" ry="8" transform="rotate(-20 32 49)" fill={color} opacity="0.8" />
      <ellipse cx="52" cy="34" rx="10" ry="14" transform="rotate(-6 52 34)" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
      <ellipse cx="52" cy="35" rx="5.5" ry="8" transform="rotate(-6 52 35)" fill={color} opacity="0.8" />
      <ellipse cx="74" cy="36" rx="10" ry="14" transform="rotate(8 74 36)" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
      <ellipse cx="74" cy="37" rx="5.5" ry="8" transform="rotate(8 74 37)" fill={color} opacity="0.8" />
      <ellipse cx="92" cy="54" rx="10" ry="13" transform="rotate(24 92 54)" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3.5" />
      <ellipse cx="92" cy="55" rx="5.5" ry="7.5" transform="rotate(24 92 55)" fill={color} opacity="0.8" />
    </svg>
  );
}
