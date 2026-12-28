import { motion } from 'motion/react';
import { Home, MessageCircleHeart, Sparkles, BookHeart, Settings2 } from 'lucide-react';
import type { Dictionary } from '../lib/i18n.js';
import type { TabRoute } from '../lib/store.js';

interface NavProps {
  active: TabRoute;
  onSelect: (tab: TabRoute) => void;
  dict: Dictionary;
  unreadChat?: number;
  appName?: string;
  tagline?: string;
}

const ITEMS: { id: TabRoute; icon: typeof Home; labelKey: keyof Dictionary['nav'] }[] = [
  { id: 'home', icon: Home, labelKey: 'home' },
  { id: 'chat', icon: MessageCircleHeart, labelKey: 'chat' },
  { id: 'together', icon: Sparkles, labelKey: 'together' },
  { id: 'memories', icon: BookHeart, labelKey: 'memories' },
  { id: 'room', icon: Settings2, labelKey: 'room' },
];

export function AppNavigation({ active, onSelect, dict, unreadChat = 0, appName = 'LoveSync', tagline = 'Our little world' }: NavProps) {
  return (
    <>
      {/* Desktop / tablet side rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:flex-col lg:border-r lg:border-[var(--border)] lg:bg-[var(--surface)] lg:px-4 lg:py-6"
      >
        <div className="mb-8 px-3">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="" className="h-10 w-10 rounded-2xl border border-[var(--border)]" />
            <div>
              <div className="font-display text-lg font-extrabold leading-tight">{appName}</div>
              <div className="font-hand text-base text-[var(--primary)] leading-none">{tagline}</div>
            </div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1.5">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex min-h-[48px] items-center gap-3 rounded-2xl px-4 text-left font-display text-[15px] font-bold transition-colors"
                style={{
                  color: isActive ? 'var(--text)' : 'var(--text-muted)',
                  background: isActive ? 'var(--primary-soft)' : 'transparent',
                }}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 2} />
                <span>{dict.nav[item.labelKey]}</span>
                {item.id === 'chat' && unreadChat > 0 && (
                  <span
                    className="ml-auto inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-extrabold"
                    style={{ background: 'var(--primary-strong)', color: 'var(--text-inverse)' }}
                  >
                    {unreadChat > 99 ? '99+' : unreadChat}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile bottom navigation with iOS safe-area inset */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md lg:hidden"
        style={{ paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto grid max-w-xl grid-cols-5 px-1 pt-1.5">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                onClick={() => onSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-bold transition-colors"
                style={{ color: isActive ? 'var(--text)' : 'var(--text-muted)' }}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute top-1 h-8 w-12 rounded-full"
                    style={{ background: 'var(--primary-soft)' }}
                  />
                )}
                <span className="relative z-10 flex items-center justify-center">
                  <Icon className="h-[21px] w-[21px]" strokeWidth={isActive ? 2.4 : 1.9} />
                  {item.id === 'chat' && unreadChat > 0 && (
                    <span
                      className="absolute -right-2.5 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold leading-4"
                      style={{ background: 'var(--primary-strong)', color: 'var(--text-inverse)' }}
                    >
                      {unreadChat > 9 ? '9+' : unreadChat}
                    </span>
                  )}
                </span>
                <span className="relative z-10 truncate max-w-full leading-none">
                  {dict.nav[item.labelKey]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
