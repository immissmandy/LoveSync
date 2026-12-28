import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'apps/web/public');
const SVG_PATH = path.join(PUBLIC_DIR, 'icon.svg');

const TARGETS = [
  { file: 'icon-192.png', size: 192, paddingPct: 0 },
  { file: 'icon-512.png', size: 512, paddingPct: 0 },
  { file: 'icon-maskable-192.png', size: 192, paddingPct: 0.14 },
  { file: 'icon-maskable-512.png', size: 512, paddingPct: 0.14 },
  { file: 'apple-touch-icon.png', size: 180, paddingPct: 0.04 },
];

async function findCachedChrome() {
  const base = path.join(process.env.HOME || '', '.cache/ms-playwright');
  try {
    const entries = await fs.readdir(base);
    for (const dir of entries.filter((e) => e.startsWith('chromium-')).sort().reverse()) {
      for (const candidate of [
        path.join(base, dir, 'chrome-linux64/chrome'),
        path.join(base, dir, 'chrome-linux/chrome'),
      ]) {
        try {
          await fs.access(candidate);
          return candidate;
        } catch {}
      }
    }
  } catch {}
  return undefined;
}

async function main() {
  const svgRaw = await fs.readFile(SVG_PATH, 'utf8');
  const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svgRaw).toString('base64')}`;

  const executablePath = await findCachedChrome();
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const t of TARGETS) {
      await page.setViewportSize({ width: t.size, height: t.size });
      const inner = Math.round(t.size * (1 - t.paddingPct * 2));
      await page.setContent(`
        <!doctype html>
        <html>
          <body style="margin:0;width:${t.size}px;height:${t.size}px;background:#FFF9F6;display:grid;place-items:center;overflow:hidden;">
            <img src="${svgDataUrl}" width="${inner}" height="${inner}" style="display:block;" />
          </body>
        </html>
      `);
      await page.screenshot({ path: path.join(PUBLIC_DIR, t.file), type: 'png' });
      console.log(`Generated ${t.file} (${t.size}x${t.size})`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
