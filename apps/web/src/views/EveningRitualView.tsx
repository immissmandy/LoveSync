import { useEffect, useRef, useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import {
  EVENING_SYMBOLS,
  PERSONAL_COLORS,
  clamp01,
  type BootstrapDTO,
  type EveningRitualDTO,
  type EveningSymbol,
} from '@lovesync/shared';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

const SYMBOL_GLYPHS: Record<EveningSymbol, string> = {
  heart: '♥',
  star: '★',
  moon: '☾',
  flower: '✿',
  sparkle: '✦',
  none: '—',
};

function PostcardPreview({
  ritual,
  meName,
  partnerName,
}: {
  ritual: EveningRitualDTO;
  meName: string;
  partnerName: string;
}) {
  const c1 = ritual.contributions[0];
  const c2 = ritual.contributions[1];

  const exportPostcard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const grad = ctx.createLinearGradient(0, 0, 900, 540);
    grad.addColorStop(0, c1?.color ?? '#F2A5BE');
    grad.addColorStop(1, c2?.color ?? '#B9A5DF');
    ctx.fillStyle = '#1D1928';
    ctx.fillRect(0, 0, 900, 540);
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 540);
    ctx.globalAlpha = 1;

    ritual.contributions.forEach((c) => {
      if (c.stroke.length > 0) {
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = c.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        c.stroke.forEach((p, idx) => {
          const x = 60 + p.x * 780;
          const y = 70 + p.y * 340;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    });

    ctx.fillStyle = '#FFF9F6';
    ctx.font = '800 28px Nunito, sans-serif';
    ctx.fillText(ritual.title || ritual.dateKey, 60, 460);
    ctx.font = '500 18px DM Sans, sans-serif';
    ctx.fillStyle = 'rgba(255,249,246,0.85)';
    ctx.fillText(`${meName} & ${partnerName} · ${ritual.dateKey}`, 60, 495);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `postcard-${ritual.dateKey}.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  return (
    <article
      className="overflow-hidden rounded-[26px] border border-[var(--border-strong)] shadow-md"
      style={{
        background: `linear-gradient(135deg, ${c1?.color ?? '#F2A5BE'}33, ${c2?.color ?? '#B9A5DF'}33), #1B1726`,
      }}
    >
      <svg viewBox="0 0 360 170" className="block w-full" aria-hidden="true">
        {ritual.contributions.map((c) => (
          <g key={c.id}>
            <polyline
              fill="none"
              stroke={c.color}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.92"
              points={c.stroke.map((p) => `${(p.x * 340 + 10).toFixed(1)},${(p.y * 150 + 10).toFixed(1)}`).join(' ')}
            />
            {c.symbol !== 'none' && (
              <text x="180" y="34" fill={c.color} fontSize="22" textAnchor="middle">
                {SYMBOL_GLYPHS[c.symbol]}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="space-y-2 p-4 text-[#F6EDF4]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-extrabold">{ritual.title || ritual.dateKey}</h3>
            <p className="text-xs opacity-75">{ritual.dateKey}</p>
          </div>
          {ritual.isComplete && (
            <button
              type="button"
              onClick={exportPostcard}
              className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white"
            >
              <Download className="h-3.5 w-3.5" /> PNG
            </button>
          )}
        </div>
        <div className="grid gap-1.5 text-xs opacity-90 sm:grid-cols-2">
          {ritual.contributions.map((c) => (
            c.thought ? (
              <p key={c.id} className="rounded-xl bg-white/10 px-2.5 py-1.5 italic">
                „{c.thought}“
              </p>
            ) : null
          ))}
        </div>
      </div>
    </article>
  );
}

export function EveningRitualView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast, triggerHeartBurst } = useUiStore();
  const [today, setToday] = useState<EveningRitualDTO | null>(null);
  const [archive, setArchive] = useState<EveningRitualDTO[]>([]);
  const [color, setColor] = useState(data.me.color);
  const [symbol, setSymbol] = useState<EveningSymbol>('heart');
  const [thought, setThought] = useState('');
  const [title, setTitle] = useState('');
  const [stroke, setStroke] = useState<{ x: number; y: number }[]>([]);
  const drawingRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const load = async () => {
    const [tRes, aRes] = await Promise.all([
      apiFetch<{ ritual: EveningRitualDTO | null }>('/api/rituals/today'),
      apiFetch<{ rituals: EveningRitualDTO[] }>('/api/rituals'),
    ]);
    setToday(tRes.ritual);
    setArchive(aRes.rituals.filter((r) => r.isComplete));
  };

  useEffect(() => {
    load().catch(() => {});
    const socket = getSocket();
    const onUpdated = () => load().catch(() => {});
    const onCompleted = () => {
      triggerHeartBurst();
      pushToast(dict.ritual.completeBanner, 'success');
      load().catch(() => {});
    };
    socket.on('ritual:updated', onUpdated);
    socket.on('ritual:completed', onCompleted);
    return () => {
      socket.off('ritual:updated', onUpdated);
      socket.off('ritual:completed', onCompleted);
    };
  }, [dict.ritual.completeBanner, pushToast, triggerHeartBurst]);

  // Draw glowing local stroke canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#1B1726';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (stroke.length > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      stroke.forEach((p, idx) => {
        const x = p.x * canvas.width;
        const y = p.y * canvas.height;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }, [stroke, color]);

  const addPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setStroke((prev) => [
      ...prev.slice(-450),
      { x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) },
    ]);
  };

  const handleSubmit = async () => {
    const finalStroke = stroke.length > 0 ? stroke : [{ x: 0.2, y: 0.5 }, { x: 0.8, y: 0.5 }];
    try {
      const res = await apiFetch<{ ritual: EveningRitualDTO; completed: boolean }>('/api/rituals/today', {
        method: 'POST',
        body: JSON.stringify({
          color,
          symbol,
          stroke: finalStroke,
          thought: thought.trim() || undefined,
          title: title.trim() || undefined,
        }),
      });
      setToday(res.ritual);
      if (res.completed) {
        triggerHeartBurst();
        pushToast(dict.ritual.completeBanner, 'success');
      } else {
        pushToast(dict.common.save, 'success');
      }
      await load();
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
  };

  const myDone = today?.contributions.some((c) => c.participantId === data.me.id);

  return (
    <div className="space-y-4">
      <SubpageHeader title={dict.ritual.title} onBack={onBack} backLabel={dict.common.back} />
      <p className="px-1 text-sm text-[var(--text-muted)]">{dict.ritual.subtitle}</p>

      {today?.isComplete ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--primary)]">
            <Sparkles className="h-4 w-4" />
            {dict.ritual.completeBanner}
          </div>
          <PostcardPreview
            ritual={today}
            meName={data.me.displayName}
            partnerName={data.partner?.displayName ?? 'Partner'}
          />
        </div>
      ) : (
        <section className="ls-card space-y-3 p-4">
          <canvas
            ref={canvasRef}
            width={520}
            height={220}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drawingRef.current = true;
              setStroke([]);
              addPt(e);
            }}
            onPointerMove={(e) => {
              if (!drawingRef.current) return;
              addPt(e);
            }}
            onPointerUp={() => {
              drawingRef.current = false;
            }}
            className="block w-full rounded-2xl touch-none cursor-crosshair border border-[var(--border-strong)]"
            aria-label={dict.ritual.drawHint}
          />

          <div className="flex flex-wrap gap-1.5">
            {PERSONAL_COLORS.slice(0, 8).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="h-7 w-7 rounded-full border-2"
                style={{ background: c, borderColor: color === c ? 'var(--ink)' : 'transparent' }}
                aria-label={c}
              />
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EVENING_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                className="ls-chip"
                data-active={symbol === sym}
                onClick={() => setSymbol(sym)}
              >
                {SYMBOL_GLYPHS[sym]} {dict.eveningSymbols[sym]}
              </button>
            ))}
          </div>

          <input
            type="text"
            maxLength={280}
            value={thought}
            onChange={(e) => setThought(e.target.value)}
            placeholder={dict.ritual.thoughtPlaceholder}
            className="ls-input"
          />
          <input
            type="text"
            maxLength={60}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={dict.ritual.postTitlePlaceholder}
            className="ls-input"
          />

          {myDone && (
            <p className="text-xs font-semibold text-[var(--text-muted)]">{dict.ritual.waitingPartner}</p>
          )}

          <button type="button" onClick={handleSubmit} className="ls-btn-primary w-full">
            {dict.ritual.saveMine}
          </button>
        </section>
      )}

      {archive.length > 0 && (
        <section className="space-y-3">
          <h2 className="px-1 text-sm font-extrabold">{dict.ritual.archiveTitle}</h2>
          {archive.map((r) => (
            <PostcardPreview
              key={r.id}
              ritual={r}
              meName={data.me.displayName}
              partnerName={data.partner?.displayName ?? 'Partner'}
            />
          ))}
        </section>
      )}
    </div>
  );
}
