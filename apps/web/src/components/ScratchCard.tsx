import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface ScratchCardProps {
  revealed: boolean;
  content: string;
  hint: string;
  accessibleButtonLabel: string;
  onReveal: () => void;
}

/** Real interactive canvas scratch-off card with a full keyboard/screen-reader button alternative. */
export function ScratchCard({
  revealed,
  content,
  hint,
  accessibleButtonLabel,
  onReveal,
}: ScratchCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const triggeredRef = useRef(false);
  const [scratchPercent, setScratchPercent] = useState(0);

  useEffect(() => {
    if (revealed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.globalCompositeOperation = 'source-over';
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#E5DDF5');
    grad.addColorStop(0.5, '#F7DCE5');
    grad.addColorStop(1, '#D9EEE4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle polka dots + sparkle texture
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let x = 20; x < w; x += 36) {
      for (let y = 16; y < h; y += 30) {
        ctx.beginPath();
        ctx.arc(x + ((y / 30) % 2) * 12, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#382D35';
    ctx.font = '800 16px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`✦  ${hint}  ✦`, w / 2, h / 2);
  }, [revealed, hint]);

  const scratchAt = (clientX: number, clientY: number) => {
    if (revealed || triggeredRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();

    // Sample cleared pixels cheaply
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 32) {
      total++;
      if ((data[i] ?? 255) < 40) transparent++;
    }
    const pct = total > 0 ? transparent / total : 0;
    setScratchPercent(pct);
    if (pct >= 0.4 && !triggeredRef.current) {
      triggeredRef.current = true;
      onReveal();
    }
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--butter)]">
      <div
        className="flex min-h-[104px] items-center justify-center p-4 text-center text-sm font-semibold leading-relaxed"
        style={{ color: 'var(--butter-ink)' }}
      >
        {revealed ? (
          <span>{content}</span>
        ) : (
          <span className="opacity-30 select-none">✦ ✦ ✦</span>
        )}
      </div>

      {!revealed && (
        <canvas
          ref={canvasRef}
          width={360}
          height={112}
          className="absolute inset-0 h-full w-full touch-none cursor-pointer"
          onPointerDown={(e) => {
            drawingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            scratchAt(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!drawingRef.current) return;
            scratchAt(e.clientX, e.clientY);
          }}
          onPointerUp={() => {
            drawingRef.current = false;
          }}
          onPointerCancel={() => {
            drawingRef.current = false;
          }}
        />
      )}

      {!revealed && (
        <div className="relative z-10 flex justify-end border-t border-[var(--border)] bg-[var(--surface)]/90 px-3 py-1.5">
          <button
            type="button"
            onClick={onReveal}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)] hover:underline"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {accessibleButtonLabel}
            {scratchPercent > 0.05 ? ` (${Math.round(scratchPercent * 100)}%)` : ''}
          </button>
        </div>
      )}
    </div>
  );
}
