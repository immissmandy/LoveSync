import { describe, it, expect, beforeEach } from 'vitest';
import { getDictionary } from '../src/lib/i18n.js';
import { applyThemeToDom, useUiStore } from '../src/lib/store.js';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      out.push(...collectKeys(v as Record<string, unknown>, path));
    } else {
      out.push(path);
    }
  }
  return out.sort();
}

describe('i18n dictionaries', () => {
  it('DE and EN have identical key structures', () => {
    const deKeys = collectKeys(getDictionary('de') as unknown as Record<string, unknown>);
    const enKeys = collectKeys(getDictionary('en') as unknown as Record<string, unknown>);
    expect(enKeys).toEqual(deKeys);
  });
});

describe('theme & ui store', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-reduced-motion');
  });

  it('persists light and dark themes cleanly onto DOM and localStorage', () => {
    useUiStore.getState().setTheme('dark');
    expect(localStorage.getItem('ls-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    useUiStore.getState().setTheme('light');
    expect(localStorage.getItem('ls-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    applyThemeToDom('system');
    expect(['light', 'dark']).toContain(document.documentElement.getAttribute('data-theme'));
  });

  it('toggles reduced motion flag on DOM', () => {
    useUiStore.getState().setReducedMotion(true);
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBe('true');
    useUiStore.getState().setReducedMotion(false);
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBeNull();
  });
});
