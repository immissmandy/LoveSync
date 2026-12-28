import type { PuzzlePresetId } from '@lovesync/shared';

/** Returns a crisp inline SVG data URL for built-in puzzle artworks. Zero external assets! */
export function getPuzzlePresetDataUrl(presetId: PuzzlePresetId): string {
  const svg = (() => {
    switch (presetId) {
      case 'starryCats':
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
          <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#282140"/><stop offset="65%" stop-color="#4A3864"/><stop offset="100%" stop-color="#C65D7B"/></linearGradient></defs>
          <rect width="600" height="600" fill="url(#g)"/>
          <circle cx="470" cy="115" r="56" fill="#F9DF9F"/>
          <circle cx="448" cy="100" r="46" fill="#32284B"/>
          <circle cx="110" cy="90" r="6" fill="#FFF9F6"/><circle cx="190" cy="150" r="4" fill="#F2A5BE"/><circle cx="290" cy="70" r="5" fill="#9CCBB7"/>
          <circle cx="350" cy="190" r="4" fill="#FFF9F6"/><circle cx="90" cy="240" r="5" fill="#F9DF9F"/><circle cx="515" cy="260" r="5" fill="#B9A5DF"/>
          <path d="M0 430 Q150 370 300 420 T600 390 L600 600 L0 600 Z" fill="#1B1626"/>
          <path d="M180 420 L195 360 L228 400 L262 360 L276 420 C276 490 180 490 180 420 Z" fill="#FFF9F6" stroke="#1B1626" stroke-width="8"/>
          <path d="M320 420 L335 360 L368 400 L402 360 L416 420 C416 490 320 490 320 420 Z" fill="#F7DCE5" stroke="#1B1626" stroke-width="8"/>
          <path d="M300 340 C300 340 250 305 250 268 C250 245 270 232 288 244 C294 248 298 254 300 260 C302 254 306 248 312 244 C330 232 350 245 350 268 C350 305 300 340 300 340 Z" fill="#F2A5BE"/>
          <rect x="60" y="505" width="480" height="24" rx="12" fill="#3B3444"/>
          <circle cx="150" cy="540" r="14" fill="#F2A5BE"/><circle cx="300" cy="548" r="10" fill="#9CCBB7"/><circle cx="450" cy="538" r="16" fill="#F9DF9F"/>
        </svg>`;
      case 'moonGarden':
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
          <rect width="600" height="600" fill="#E5DDF5"/>
          <circle cx="300" cy="210" r="130" fill="#FFF9F6"/>
          <circle cx="300" cy="210" r="95" fill="#FAF0D7"/>
          <path d="M0 370 Q160 300 310 365 T600 330 L600 600 L0 600 Z" fill="#9CCBB7"/>
          <path d="M0 450 Q200 390 380 455 T600 430 L600 600 L0 600 Z" fill="#6AA890"/>
          <g transform="translate(130 340)"><circle cx="0" cy="-24" r="18" fill="#F2A5BE"/><circle cx="22" cy="-6" r="18" fill="#F2A5BE"/><circle cx="14" cy="20" r="18" fill="#F2A5BE"/><circle cx="-14" cy="20" r="18" fill="#F2A5BE"/><circle cx="-22" cy="-6" r="18" fill="#F2A5BE"/><circle cx="0" cy="0" r="14" fill="#F4CE86"/></g>
          <g transform="translate(465 390)"><circle cx="0" cy="-20" r="16" fill="#FFFFFF"/><circle cx="19" cy="-5" r="16" fill="#FFFFFF"/><circle cx="12" cy="18" r="16" fill="#FFFFFF"/><circle cx="-12" cy="18" r="16" fill="#FFFFFF"/><circle cx="-19" cy="-5" r="16" fill="#FFFFFF"/><circle cx="0" cy="0" r="12" fill="#C65D7B"/></g>
          <g transform="translate(300 465)"><circle cx="0" cy="-22" r="18" fill="#F7DCE5"/><circle cx="20" cy="-5" r="18" fill="#F7DCE5"/><circle cx="13" cy="18" r="18" fill="#F7DCE5"/><circle cx="-13" cy="18" r="18" fill="#F7DCE5"/><circle cx="-20" cy="-5" r="18" fill="#F7DCE5"/><circle cx="0" cy="0" r="13" fill="#B9A5DF"/></g>
          <rect x="292" y="485" width="16" height="80" rx="8" fill="#3B6E5C"/>
          <circle cx="180" cy="110" r="10" fill="#C65D7B"/><circle cx="420" cy="120" r="12" fill="#7B68B8"/>
        </svg>`;
      case 'teaClouds':
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
          <rect width="600" height="600" fill="#FFF9F6"/>
          <circle cx="300" cy="300" r="240" fill="#F7DCE5" opacity="0.65"/>
          <path d="M80 210 C80 160 150 140 190 165 C220 110 310 115 335 168 C390 145 455 180 445 230 L80 230 Z" fill="#FFFFFF" stroke="#382D35" stroke-width="8"/>
          <path d="M180 390 L180 320 L420 320 L420 390 C420 470 360 510 300 510 C240 510 180 470 180 390 Z" fill="#9CCBB7" stroke="#382D35" stroke-width="10"/>
          <path d="M420 345 C485 345 485 430 420 430" stroke="#382D35" stroke-width="12" fill="none"/>
          <ellipse cx="300" cy="320" rx="120" ry="22" fill="#FAF0D7" stroke="#382D35" stroke-width="10"/>
          <path d="M235 420 C235 420 205 398 205 376 C205 362 217 354 227 362 C231 365 234 369 235 372 C236 369 239 365 243 362 C253 354 265 362 265 376 C265 398 235 420 235 420 Z" fill="#C65D7B"/>
          <path d="M260 280 Q280 245 260 210" stroke="#C65D7B" stroke-width="10" stroke-linecap="round" fill="none"/>
          <path d="M335 280 Q355 245 335 210" stroke="#B9A5DF" stroke-width="10" stroke-linecap="round" fill="none"/>
          <rect x="120" y="510" width="360" height="28" rx="14" fill="#EDE3E7" stroke="#382D35" stroke-width="8"/>
        </svg>`;
      case 'paperPlanets':
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
          <rect width="600" height="600" fill="#1F1B2C"/>
          <circle cx="150" cy="150" r="78" fill="#F2A5BE"/>
          <ellipse cx="150" cy="150" rx="125" ry="26" transform="rotate(-18 150 150)" stroke="#FAF0D7" stroke-width="14" fill="none"/>
          <circle cx="445" cy="210" r="60" fill="#9CCBB7"/>
          <circle cx="290" cy="420" r="108" fill="#B9A5DF"/>
          <circle cx="245" cy="390" r="22" fill="#E5DDF5" opacity="0.5"/>
          <circle cx="340" cy="450" r="28" fill="#E5DDF5" opacity="0.4"/>
          <path d="M440 430 l14 30 30 14 -30 14 -14 30 -14 -30 -30 -14 30 -14z" fill="#F4CE86"/>
          <path d="M120 450 l10 22 22 10 -22 10 -10 22 -10 -22 -22 -10 22 -10z" fill="#F2A5BE"/>
          <path d="M310 95 l10 20 20 10 -20 10 -10 20 -10 -20 -20 -10 20 -10z" fill="#FFF9F6"/>
        </svg>`;
    }
  })();
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
