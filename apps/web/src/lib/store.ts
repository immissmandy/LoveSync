import { create } from 'zustand';
import type { Language, ThemeChoice } from '@lovesync/shared';

export type TabRoute =
  | 'home'
  | 'chat'
  | 'together'
  | 'memories'
  | 'room';

export type TogetherSubRoute =
  | 'hub'
  | 'touch'
  | 'draw'
  | 'highfive'
  | 'puzzle'
  | 'question'
  | 'plans'
  | 'dates'
  | 'capsules'
  | 'openwhen'
  | 'ritual'
  | 'stars';

export interface ToastItem {
  id: string;
  text: string;
  tone?: 'soft' | 'success' | 'error';
}

interface UiState {
  tab: TabRoute;
  togetherView: TogetherSubRoute;
  theme: ThemeChoice;
  language: Language;
  reducedMotion: boolean;
  socketConnected: boolean;
  online: boolean;
  toasts: ToastItem[];
  heartBurstAt: number;
  e2eeUnlockedAt: number;
  notifyE2eeChanged: () => void;
  setTab: (tab: TabRoute, sub?: TogetherSubRoute) => void;
  setTogetherView: (view: TogetherSubRoute) => void;
  setTheme: (theme: ThemeChoice) => void;
  setLanguage: (lang: Language) => void;
  setReducedMotion: (val: boolean) => void;
  setSocketConnected: (connected: boolean) => void;
  setOnline: (online: boolean) => void;
  pushToast: (text: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  triggerHeartBurst: () => void;
}

export function applyThemeToDom(theme: ThemeChoice) {
  if (typeof document === 'undefined') return;
  try {
    localStorage.setItem('ls-theme', theme);
  } catch {}
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const resolved = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#15131B' : '#FFF9F6');
  }
}

export function applyReducedMotionToDom(enabled: boolean) {
  if (typeof document === 'undefined') return;
  try {
    localStorage.setItem('ls-reduced-motion', String(enabled));
  } catch {}
  if (enabled) {
    document.documentElement.setAttribute('data-reduced-motion', 'true');
  } else {
    document.documentElement.removeAttribute('data-reduced-motion');
  }
}

function readInitialTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem('ls-theme');
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {}
  return 'system';
}

function readInitialLang(): Language {
  try {
    const v = localStorage.getItem('ls-lang');
    if (v === 'en' || v === 'de') return v;
  } catch {}
  return typeof navigator !== 'undefined' && navigator.language?.startsWith('en') ? 'en' : 'de';
}

function readInitialReducedMotion(): boolean {
  try {
    return localStorage.getItem('ls-reduced-motion') === 'true';
  } catch {}
  return false;
}

export const useUiStore = create<UiState>((set) => ({
  tab: 'home',
  togetherView: 'hub',
  theme: readInitialTheme(),
  language: readInitialLang(),
  reducedMotion: readInitialReducedMotion(),
  socketConnected: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  toasts: [],
  heartBurstAt: 0,
  e2eeUnlockedAt: 0,
  notifyE2eeChanged: () => set({ e2eeUnlockedAt: Date.now() }),
  setTab: (tab, sub) =>
    set((s) => ({
      tab,
      togetherView: tab === 'together' ? (sub ?? 'hub') : s.togetherView,
    })),
  setTogetherView: (togetherView) => set({ tab: 'together', togetherView }),
  setTheme: (theme) => {
    applyThemeToDom(theme);
    set({ theme });
  },
  setLanguage: (language) => {
    try {
      localStorage.setItem('ls-lang', language);
    } catch {}
    if (typeof document !== 'undefined') document.documentElement.lang = language;
    set({ language });
  },
  setReducedMotion: (reducedMotion) => {
    applyReducedMotionToDom(reducedMotion);
    set({ reducedMotion });
  },
  setSocketConnected: (socketConnected) => set({ socketConnected }),
  setOnline: (online) => set({ online }),
  pushToast: (text, tone = 'soft') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  triggerHeartBurst: () => set({ heartBurstAt: Date.now() }),
}));
