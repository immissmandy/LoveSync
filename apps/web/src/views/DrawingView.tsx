import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Trash2,
  Download,
  BookmarkPlus,
  Plus,
  Eraser,
  PenLine,
  Stamp,
  X,
} from 'lucide-react';
import {
  DRAWING_BACKGROUNDS,
  DRAWING_STAMPS,
  PERSONAL_COLORS,
  clamp01,
  type BootstrapDTO,
  type DrawingBackground,
  type DrawingDetailDTO,
  type DrawingOpDTO,
  type DrawingPreviewEvent,
  type DrawingStamp,
  type DrawingSummaryDTO,
} from '@lovesync/shared';
import { ConfirmDialog, SubpageHeader } from '../components/Ui.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

const CANVAS_SIZE = 720;

function drawBackground(ctx: CanvasRenderingContext2D, bg: DrawingBackground) {
  ctx.globalCompositeOperation = 'source-over';
  if (bg === 'night') {
    ctx.fillStyle = '#1D1928';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    ctx.fillStyle = 'rgba(244,206,134,0.45)';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 197) % CANVAS_SIZE);
      const y = ((i * 313) % CANVAS_SIZE);
      ctx.beginPath();
      ctx.arc(x, y, i % 3 === 0 ? 2 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = bg === 'paper' ? '#FFFDFB' : '#FFFFFF';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  if (bg === 'dots') {
    ctx.fillStyle = '#DCCCD3';
    for (let x = 24; x < CANVAS_SIZE; x += 28) {
      for (let y = 24; y < CANVAS_SIZE; y += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (bg === 'grid') {
    ctx.strokeStyle = '#EDE3E7';
    ctx.lineWidth = 1;
    for (let x = 0; x <= CANVAS_SIZE; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, CANVAS_SIZE);
      ctx.stroke();
    }
    for (let y = 0; y <= CANVAS_SIZE; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(CANVAS_SIZE, y);
      ctx.stroke();
    }
  }
}

function drawStamp(ctx: CanvasRenderingContext2D, stamp: DrawingStamp, x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#382D35';
  ctx.lineWidth = Math.max(1.5, size * 0.08);
  const r = size;
  if (stamp === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.45);
    ctx.bezierCurveTo(-r * 0.9, -r * 0.1, -r * 0.65, -r * 0.85, 0, -r * 0.35);
    ctx.bezierCurveTo(r * 0.65, -r * 0.85, r * 0.9, -r * 0.1, 0, r * 0.45);
    ctx.fill();
    ctx.stroke();
  } else if (stamp === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r * 0.65 : r * 0.3;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (stamp === 'moon') {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.55, 0.4, Math.PI * 1.85);
    ctx.arc(r * 0.22, -r * 0.1, r * 0.45, Math.PI * 1.65, 0.6, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (stamp === 'flower') {
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#F4CE86';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (stamp === 'paw') {
    ctx.beginPath();
    ctx.ellipse(0, r * 0.18, r * 0.34, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    [[-0.36, -0.14], [-0.14, -0.34], [0.14, -0.34], [0.36, -0.14]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(dx! * r, dy! * r, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();
}

function replayOperations(ctx: CanvasRenderingContext2D, bg: DrawingBackground, ops: DrawingOpDTO[]) {
  drawBackground(ctx, bg);
  const bgEraseColor = bg === 'night' ? '#1D1928' : bg === 'paper' ? '#FFFDFB' : '#FFFFFF';
  const sorted = [...ops].filter((o) => !o.undone).sort((a, b) => a.seq - b.seq);
  for (const op of sorted) {
    if (op.tool === 'stamp' && op.stamp && op.points[0]) {
      drawStamp(
        ctx,
        op.stamp,
        op.points[0].x * CANVAS_SIZE,
        op.points[0].y * CANVAS_SIZE,
        op.size * 2.1,
        op.color,
      );
      continue;
    }
    if (op.points.length === 0) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = op.tool === 'eraser' ? bgEraseColor : op.color;
    ctx.lineWidth = op.size;
    ctx.beginPath();
    const first = op.points[0]!;
    ctx.moveTo(first.x * CANVAS_SIZE, first.y * CANVAS_SIZE);
    if (op.points.length === 1) {
      ctx.lineTo(first.x * CANVAS_SIZE + 0.1, first.y * CANVAS_SIZE + 0.1);
    } else {
      for (let i = 1; i < op.points.length; i++) {
        const pt = op.points[i]!;
        ctx.lineTo(pt.x * CANVAS_SIZE, pt.y * CANVAS_SIZE);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

export function DrawingView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast } = useUiStore();
  const [drawings, setDrawings] = useState<DrawingSummaryDTO[]>([]);
  const [active, setActive] = useState<DrawingDetailDTO | null>(null);
  const [tool, setTool] = useState<'pen' | 'eraser' | 'stamp'>('pen');
  const [color, setColor] = useState(data.me.color);
  const [size, setSize] = useState(8);
  const [stamp, setStamp] = useState<DrawingStamp>('heart');
  const [titleDraft, setTitleDraft] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [clearRequester, setClearRequester] = useState<string | null>(null);
  const [peerCursor, setPeerCursor] = useState<DrawingPreviewEvent | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<{ x: number; y: number; p: number }[]>([]);
  const peerPrevRef = useRef<{ x: number; y: number } | null>(null);
  const lastPreviewEmitRef = useRef(0);
  const isDrawingRef = useRef(false);

  const loadList = useCallback(async () => {
    const res = await apiFetch<{ drawings: DrawingSummaryDTO[] }>('/api/drawings');
    setDrawings(res.drawings);
    return res.drawings;
  }, []);

  const openDrawing = useCallback(async (id: string) => {
    const res = await apiFetch<{ drawing: DrawingDetailDTO }>(`/api/drawings/${id}`);
    setActive(res.drawing);
    setTitleDraft(res.drawing.title);
  }, []);

  const createNew = useCallback(async (background: DrawingBackground = 'paper') => {
    const res = await apiFetch<{ drawing: DrawingDetailDTO }>('/api/drawings', {
      method: 'POST',
      body: JSON.stringify({ title: `${dict.draw.title} #${drawings.length + 1}`, background }),
    });
    setDrawings((prev) => [{ ...res.drawing, opCount: 0 }, ...prev]);
    setActive(res.drawing);
    setTitleDraft(res.drawing.title);
  }, [dict.draw.title, drawings.length]);

  useEffect(() => {
    (async () => {
      const list = await loadList();
      if (list[0]) await openDrawing(list[0].id);
      else await createNew('paper');
    })().catch(() => {});
  }, []);

  // Redraw canvas whenever active drawing or operations change
  useEffect(() => {
    if (!active || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    replayOperations(ctx, active.background, active.operations);
  }, [active]);

  // Socket room subscription & sync
  useEffect(() => {
    if (!active?.id) return;
    const socket = getSocket();
    const drawingId = active.id;
    socket.emit('drawing:join', { drawingId });

    const onOp = (payload: { drawingId: string; op: DrawingOpDTO }) => {
      if (payload.drawingId !== drawingId) return;
      setActive((prev) => {
        if (!prev || prev.id !== drawingId) return prev;
        if (prev.operations.some((o) => o.opId === payload.op.opId)) return prev;
        return { ...prev, operations: [...prev.operations, payload.op] };
      });
    };
    const onUndo = (payload: { drawingId: string; opId: string }) => {
      if (payload.drawingId !== drawingId) return;
      setActive((prev) =>
        prev
          ? {
              ...prev,
              operations: prev.operations.map((o) =>
                o.opId === payload.opId ? { ...o, undone: true } : o,
              ),
            }
          : prev,
      );
    };
    const onCleared = (payload: { drawingId: string }) => {
      if (payload.drawingId !== drawingId) return;
      setActive((prev) => (prev ? { ...prev, operations: [] } : prev));
      setClearRequester(null);
      setConfirmClearOpen(false);
    };
    const onClearReq = (payload: { drawingId: string; requestedById: string }) => {
      if (payload.drawingId !== drawingId) return;
      if (payload.requestedById !== data.me.id) {
        setClearRequester(data.partner?.displayName ?? 'Partner');
        setConfirmClearOpen(true);
      }
    };
    const onPreview = (payload: DrawingPreviewEvent) => {
      if (payload.drawingId !== drawingId || payload.participantId === data.me.id) return;
      if (!payload.active) {
        peerPrevRef.current = null;
        setPeerCursor(null);
        return;
      }
      setPeerCursor(payload);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx && peerPrevRef.current && active) {
        const bgEraseColor =
          active.background === 'night' ? '#1D1928' : active.background === 'paper' ? '#FFFDFB' : '#FFFFFF';
        ctx.strokeStyle = payload.tool === 'eraser' ? bgEraseColor : payload.color;
        ctx.lineWidth = payload.size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(peerPrevRef.current.x * CANVAS_SIZE, peerPrevRef.current.y * CANVAS_SIZE);
        ctx.lineTo(payload.x * CANVAS_SIZE, payload.y * CANVAS_SIZE);
        ctx.stroke();
      }
      peerPrevRef.current = { x: payload.x, y: payload.y };
    };

    socket.on('drawing:op', onOp);
    socket.on('drawing:preview', onPreview);
    socket.on('drawing:undo', onUndo);
    socket.on('drawing:cleared', onCleared);
    socket.on('drawing:clear-request', onClearReq);
    return () => {
      socket.emit('drawing:leave', { drawingId });
      socket.off('drawing:op', onOp);
      socket.off('drawing:preview', onPreview);
      socket.off('drawing:undo', onUndo);
      socket.off('drawing:cleared', onCleared);
      socket.off('drawing:clear-request', onClearReq);
    };
  }, [active?.id, active?.background, data.me.id, data.partner?.displayName]);

  const toPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp01((e.clientX - rect.left) / rect.width),
      y: clamp01((e.clientY - rect.top) / rect.height),
      p: e.pressure || 0.5,
    };
  };

  const commitOp = (points: { x: number; y: number; p: number }[]) => {
    if (!active || points.length === 0) return;
    const opId = crypto.randomUUID();
    const socket = getSocket();
    socket.emit('drawing:op', {
      opId,
      drawingId: active.id,
      tool,
      color,
      size: tool === 'stamp' ? Math.max(size, 14) : size,
      stamp: tool === 'stamp' ? stamp : undefined,
      points: points.slice(0, 700),
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toPt(e);
    if (tool === 'stamp') {
      commitOp([pt]);
      return;
    }
    isDrawingRef.current = true;
    activeStrokeRef.current = [pt];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !active || !canvasRef.current) return;
    const pt = toPt(e);
    const prevPt = activeStrokeRef.current[activeStrokeRef.current.length - 1];
    activeStrokeRef.current.push(pt);
    const ctx = canvasRef.current.getContext('2d');
    if (ctx && prevPt) {
      const bgEraseColor =
        active.background === 'night' ? '#1D1928' : active.background === 'paper' ? '#FFFDFB' : '#FFFFFF';
      ctx.strokeStyle = tool === 'eraser' ? bgEraseColor : color;
      ctx.lineWidth = size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prevPt.x * CANVAS_SIZE, prevPt.y * CANVAS_SIZE);
      ctx.lineTo(pt.x * CANVAS_SIZE, pt.y * CANVAS_SIZE);
      ctx.stroke();
    }
    const now = performance.now();
    if ((tool === 'pen' || tool === 'eraser') && now - lastPreviewEmitRef.current >= 32) {
      lastPreviewEmitRef.current = now;
      getSocket().emit('drawing:preview', {
        drawingId: active.id,
        color,
        size,
        tool,
        x: pt.x,
        y: pt.y,
        active: true,
      });
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = activeStrokeRef.current;
    activeStrokeRef.current = [];
    if (active && (tool === 'pen' || tool === 'eraser')) {
      getSocket().emit('drawing:preview', {
        drawingId: active.id,
        color,
        size,
        tool,
        x: pts[pts.length - 1]?.x ?? 0.5,
        y: pts[pts.length - 1]?.y ?? 0.5,
        active: false,
      });
    }
    commitOp(pts);
  };

  const handleDeleteDrawing = async () => {
    if (!active) return;
    const id = active.id;
    await apiFetch(`/api/drawings/${id}`, { method: 'DELETE' });
    const remaining = drawings.filter((d) => d.id !== id);
    setDrawings(remaining);
    setConfirmDeleteOpen(false);
    if (remaining[0]) await openDrawing(remaining[0].id);
    else await createNew('paper');
  };

  const handleUndo = () => {
    if (!active) return;
    getSocket().emit('drawing:undo', { drawingId: active.id });
  };

  const handleSaveRename = async () => {
    if (!active || !titleDraft.trim()) return;
    const res = await apiFetch<{ drawing: DrawingSummaryDTO }>(`/api/drawings/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: titleDraft.trim() }),
    });
    setActive((prev) => (prev ? { ...prev, title: res.drawing.title } : prev));
    setDrawings((prev) => prev.map((d) => (d.id === res.drawing.id ? res.drawing : d)));
  };

  const handleChangeBg = async (background: DrawingBackground) => {
    if (!active) return;
    await apiFetch(`/api/drawings/${active.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ background }),
    });
    setActive((prev) => (prev ? { ...prev, background } : prev));
  };

  const exportPng = () => {
    if (!canvasRef.current || !active) return;
    canvasRef.current.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${active.title.replace(/[^a-zA-Z0-9_-]/g, '_') || 'sketch'}.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  const saveToMemory = async () => {
    if (!canvasRef.current || !active) return;
    canvasRef.current.toBlob(async (blob) => {
      if (!blob) return;
      try {
        const up = await uploadPrivateImage(blob, 'drawing', 'drawing.png');
        await apiFetch(`/api/drawings/${active.id}/save-memory`, {
          method: 'POST',
          body: JSON.stringify({ attachmentId: up.attachment.id, title: active.title }),
        });
        pushToast(dict.draw.savedMemory, 'success');
      } catch {
        pushToast(dict.common.unknownError, 'error');
      }
    }, 'image/png');
  };

  return (
    <div className="space-y-3">
      <SubpageHeader
        title={dict.draw.title}
        onBack={onBack}
        backLabel={dict.common.back}
        action={
          <button type="button" className="ls-btn-soft text-xs min-h-[40px]" onClick={() => createNew('paper')}>
            <Plus className="h-4 w-4" />
            {dict.draw.newDrawing}
          </button>
        }
      />

      {/* Drawing tabs */}
      {drawings.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {drawings.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => openDrawing(d.id)}
              className="ls-chip shrink-0"
              data-active={active?.id === d.id}
            >
              {d.title}
            </button>
          ))}
        </div>
      )}

      {active && (
        <>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={titleDraft}
              maxLength={60}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleSaveRename}
              className="ls-input min-h-[40px] flex-1 py-1.5 text-sm font-bold"
              aria-label={dict.draw.rename}
            />
            <div className="flex gap-1">
              {DRAWING_BACKGROUNDS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => handleChangeBg(bg)}
                  className="ls-chip text-[11px] px-2.5"
                  data-active={active.background === bg}
                >
                  {bg === 'paper'
                    ? dict.draw.bgPaper
                    : bg === 'night'
                      ? dict.draw.bgNight
                      : bg === 'dots'
                        ? dict.draw.bgDots
                        : dict.draw.bgGrid}
                </button>
              ))}
            </div>
          </div>

          {/* Canvas with floating live partner cursor */}
          <div className="relative overflow-hidden rounded-[26px] border border-[var(--border-strong)] shadow-md">
            <canvas
              ref={canvasRef}
              data-testid="drawing-canvas"
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="block aspect-square w-full touch-none cursor-crosshair bg-white"
            />
            {peerCursor && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5"
                style={{ left: `${peerCursor.x * 100}%`, top: `${peerCursor.y * 100}%` }}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border-2 border-white shadow"
                  style={{ background: peerCursor.color }}
                />
                <span className="rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                  {peerCursor.displayName}
                </span>
              </div>
            )}
          </div>

          {/* Toolbar */}
          <div className="ls-card space-y-3 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setTool('pen')} className="ls-chip" data-active={tool === 'pen'}>
                  <PenLine className="h-4 w-4" /> {dict.draw.pen}
                </button>
                <button type="button" onClick={() => setTool('eraser')} className="ls-chip" data-active={tool === 'eraser'}>
                  <Eraser className="h-4 w-4" /> {dict.draw.eraser}
                </button>
                <button type="button" onClick={() => setTool('stamp')} className="ls-chip" data-active={tool === 'stamp'}>
                  <Stamp className="h-4 w-4" /> {dict.draw.stamp}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={2}
                  max={36}
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  aria-label="Brush size"
                  className="w-24 accent-[var(--primary)]"
                />
                <span className="w-6 text-right text-xs font-bold tabular-nums">{size}</span>
              </div>
            </div>

            {tool === 'stamp' ? (
              <div className="flex flex-wrap gap-1.5">
                {DRAWING_STAMPS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStamp(st)}
                    className="ls-chip"
                    data-active={stamp === st}
                  >
                    {dict.stamps[st]}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {PERSONAL_COLORS.slice(0, 8).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className="h-7 w-7 rounded-full border-2"
                    style={{
                      background: c,
                      borderColor: color === c ? 'var(--ink)' : 'transparent',
                    }}
                    aria-label={c}
                  />
                ))}
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded-lg border border-[var(--border)] bg-transparent p-0.5"
                  aria-label="Custom color"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className="ls-btn-secondary text-xs min-h-[40px]" onClick={handleUndo}>
                <Undo2 className="h-4 w-4" /> {dict.draw.undo}
              </button>
              <button
                type="button"
                className="ls-btn-secondary text-xs min-h-[40px]"
                onClick={() => {
                  setClearRequester(null);
                  getSocket().emit('drawing:clear-request', { drawingId: active.id });
                  setConfirmClearOpen(true);
                }}
              >
                <Trash2 className="h-4 w-4" /> {dict.draw.clear}
              </button>
              <button type="button" className="ls-btn-secondary text-xs min-h-[40px]" onClick={exportPng}>
                <Download className="h-4 w-4" /> {dict.draw.exportPng}
              </button>
              <button
                type="button"
                className="ls-btn-secondary text-xs min-h-[40px]"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label={dict.common.delete}
              >
                <X className="h-4 w-4" />
              </button>
              <button type="button" className="ls-btn-primary text-xs min-h-[40px] ml-auto" onClick={saveToMemory}>
                <BookmarkPlus className="h-4 w-4" /> {dict.draw.saveMemory}
              </button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={dict.common.delete}
        description={active?.title ?? ''}
        confirmLabel={dict.common.delete}
        cancelLabel={dict.common.cancel}
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteDrawing}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title={dict.draw.clearConfirmTitle}
        description={
          clearRequester
            ? `${clearRequester} ${dict.draw.clearPartnerRequest}`
            : dict.draw.clearConfirmDesc
        }
        confirmLabel={dict.common.confirm}
        cancelLabel={dict.common.cancel}
        danger
        onCancel={() => {
          setConfirmClearOpen(false);
          setClearRequester(null);
          if (active) getSocket().emit('drawing:clear-confirm', { drawingId: active.id, confirmed: false });
        }}
        onConfirm={() => {
          if (active) getSocket().emit('drawing:clear-confirm', { drawingId: active.id, confirmed: true });
          setConfirmClearOpen(false);
          setClearRequester(null);
        }}
      />
    </div>
  );
}
