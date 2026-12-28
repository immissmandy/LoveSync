import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Heart, Sparkles } from 'lucide-react';
import {
  TOUCH_HOLD_MS,
  TOUCH_THROTTLE_MS,
  clamp01,
  type BootstrapDTO,
  type LiveTouchPeerPayload,
  type TouchCountdownPayload,
} from '@lovesync/shared';
import { SubpageHeader } from '../components/Ui.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function LiveTouchView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { socketConnected, pushToast, triggerHeartBurst } = useUiStore();
  const [surfaceTheme, setSurfaceTheme] = useState<'night' | 'paper'>('night');
  const [myTouch, setMyTouch] = useState<{ x: number; y: number } | null>(null);
  const [peerTouch, setPeerTouch] = useState<LiveTouchPeerPayload | null>(null);
  const [countdown, setCountdown] = useState<TouchCountdownPayload>({
    active: false,
    matched: false,
    startedAt: null,
    durationMs: TOUCH_HOLD_MS,
    remainingMs: TOUCH_HOLD_MS,
    progress: 0,
  });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  const padRef = useRef<HTMLDivElement | null>(null);
  const lastMoveEmitRef = useRef(0);
  const heartbeatRef = useRef<number | null>(null);
  const myTouchRef = useRef<{ x: number; y: number } | null>(null);

  const emitTouch = (phase: 'start' | 'move' | 'end' | 'cancel' | 'heartbeat', pt: { x: number; y: number }) => {
    const socket = getSocket();
    if (!socket.connected) return;
    socket.emit('touch:event', { phase, point: pt, at: Date.now() });
  };

  const stopHeartbeat = () => {
    if (heartbeatRef.current !== null) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
  };

  const startHeartbeat = () => {
    stopHeartbeat();
    heartbeatRef.current = window.setInterval(() => {
      if (myTouchRef.current) {
        emitTouch('heartbeat', myTouchRef.current);
      }
    }, 350);
  };

  useEffect(() => {
    const socket = getSocket();
    const onPeer = (payload: LiveTouchPeerPayload) => {
      if (payload.participantId === data.me.id) return;
      setPeerTouch(payload.active ? payload : null);
    };
    const onCountdown = (payload: TouchCountdownPayload) => {
      setCountdown(payload);
      if (payload.active) setStatusMessage(null);
    };
    const onReset = ({ reason }: { reason: string }) => {
      setCountdown({
        active: false,
        matched: false,
        startedAt: null,
        durationMs: TOUCH_HOLD_MS,
        remainingMs: TOUCH_HOLD_MS,
        progress: 0,
      });
      if (reason === 'drift') setStatusMessage(dict.touch.resetDrift);
      else if (reason === 'release') setStatusMessage(dict.touch.resetRelease);
    };
    const onSuccess = () => {
      setCelebrating(true);
      setMyTouch(null);
      myTouchRef.current = null;
      setPeerTouch(null);
      stopHeartbeat();
      triggerHeartBurst();
      pushToast(dict.touch.successSub, 'success');
      setTimeout(() => setCelebrating(false), 3200);
    };

    socket.on('touch:peer', onPeer);
    socket.on('touch:countdown', onCountdown);
    socket.on('touch:reset', onReset);
    socket.on('touch:success', onSuccess);
    return () => {
      stopHeartbeat();
      if (myTouchRef.current) {
        emitTouch('cancel', myTouchRef.current);
      }
      socket.off('touch:peer', onPeer);
      socket.off('touch:countdown', onCountdown);
      socket.off('touch:reset', onReset);
      socket.off('touch:success', onSuccess);
    };
  }, [data.me.id, dict.touch.resetDrift, dict.touch.resetRelease, dict.touch.successSub, pushToast, triggerHeartBurst]);

  const toNormalized = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0.5, y: 0.5 };
    return {
      x: clamp01((clientX - rect.left) / rect.width),
      y: clamp01((clientY - rect.top) / rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalized(e.clientX, e.clientY);
    myTouchRef.current = pt;
    setMyTouch(pt);
    setStatusMessage(null);
    emitTouch('start', pt);
    startHeartbeat();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!myTouchRef.current) return;
    const pt = toNormalized(e.clientX, e.clientY);
    myTouchRef.current = pt;
    setMyTouch(pt);
    const now = performance.now();
    if (now - lastMoveEmitRef.current >= TOUCH_THROTTLE_MS) {
      lastMoveEmitRef.current = now;
      emitTouch('move', pt);
    }
  };

  const handlePointerEnd = (phase: 'end' | 'cancel') => {
    const pt = myTouchRef.current ?? { x: 0.5, y: 0.5 };
    myTouchRef.current = null;
    setMyTouch(null);
    stopHeartbeat();
    emitTouch(phase, pt);
  };

  const isNight = surfaceTheme === 'night';
  const remainingSec = Math.ceil(countdown.remainingMs / 1000);
  const ringCircumference = 2 * Math.PI * 38;

  return (
    <div className="space-y-4">
      <SubpageHeader
        title={dict.touch.title}
        onBack={onBack}
        backLabel={dict.common.back}
        action={
          <div className="flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={() => setSurfaceTheme('night')}
              className="rounded-full px-3 py-1 text-xs font-bold"
              style={{
                background: isNight ? 'var(--primary-soft)' : 'transparent',
                color: 'var(--text)',
              }}
            >
              {dict.touch.themeNight}
            </button>
            <button
              type="button"
              onClick={() => setSurfaceTheme('paper')}
              className="rounded-full px-3 py-1 text-xs font-bold"
              style={{
                background: !isNight ? 'var(--primary-soft)' : 'transparent',
                color: 'var(--text)',
              }}
            >
              {dict.touch.themePaper}
            </button>
          </div>
        }
      />

      {!socketConnected && (
        <div className="rounded-2xl bg-[var(--butter)] px-4 py-2 text-center text-xs font-bold" style={{ color: 'var(--butter-ink)' }}>
          {dict.touch.offlineWarn}
        </div>
      )}

      <p className="text-center text-sm text-[var(--text-muted)]">{dict.touch.instructions}</p>

      {/* Proportional square touch surface ensures identical normalized geometry across devices */}
      <div
        ref={padRef}
        data-testid="live-touch-pad"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => handlePointerEnd('end')}
        onPointerCancel={() => handlePointerEnd('cancel')}
        className="relative mx-auto aspect-square w-full max-w-[420px] select-none overflow-hidden rounded-[32px] border border-[var(--border-strong)] shadow-lg touch-none cursor-crosshair"
        style={{
          background: isNight
            ? 'radial-gradient(circle at 50% 45%, #2D2542 0%, #171322 100%)'
            : 'radial-gradient(circle at 50% 45%, #FFFFFF 0%, #FBF0EC 100%)',
        }}
      >
        {/* Subtle constellation stars / paper texture dots */}
        <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-hidden="true">
          {[
            [15, 18], [32, 12], [68, 16], [85, 24], [22, 52],
            [78, 48], [16, 82], [44, 88], [80, 78], [56, 30],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={idx % 3 === 0 ? 0.9 : 0.55}
              fill={isNight ? '#F4CE86' : '#DCCCD3'}
              opacity={isNight ? 0.7 : 0.85}
            />
          ))}
        </svg>

        {/* Partner touch indicator */}
        {peerTouch && (
          <div
            data-testid="peer-touch-dot"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${peerTouch.x * 100}%`, top: `${peerTouch.y * 100}%` }}
          >
            <span
              className="absolute left-1/2 top-1/2 h-16 w-16 rounded-full border-2"
              style={{
                borderColor: peerTouch.color,
                animation: 'ls-ripple 1.6s ease-out infinite',
              }}
            />
            <span
              className="block h-12 w-12 rounded-full border-2 border-white/80 shadow-lg"
              style={{
                background: peerTouch.color,
                opacity: 0.82,
              }}
            />
          </div>
        )}

        {/* My touch indicator */}
        {myTouch && (
          <div
            data-testid="my-touch-dot"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${myTouch.x * 100}%`, top: `${myTouch.y * 100}%` }}
          >
            <span
              className="absolute left-1/2 top-1/2 h-16 w-16 rounded-full border-2"
              style={{
                borderColor: data.me.color,
                animation: 'ls-ripple 1.5s ease-out infinite',
              }}
            />
            <span
              className="block h-12 w-12 rounded-full border-2 border-white shadow-lg"
              style={{ background: data.me.color, opacity: 0.88 }}
            />
          </div>
        )}

        {/* Shared 5s Countdown Ring centered when matched */}
        {countdown.active && (
          <div
            data-testid="touch-countdown"
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <div className="relative grid h-24 w-24 place-items-center">
              <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90">
                <circle cx="48" cy="48" r="38" fill="rgba(0,0,0,0.18)" stroke="rgba(255,255,255,0.22)" strokeWidth="6" />
                <circle
                  cx="48"
                  cy="48"
                  r="38"
                  fill="none"
                  stroke="#F2A5BE"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - countdown.progress)}
                />
              </svg>
              <span
                className="absolute font-display text-3xl font-extrabold"
                style={{ color: isNight ? '#FFF9F6' : '#382D35' }}
              >
                {remainingSec}
              </span>
            </div>
          </div>
        )}

        {/* Celebration heart animation */}
        {celebrating && (
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            data-testid="touch-success-banner"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
            style={{ background: isNight ? 'rgba(21,19,27,0.65)' : 'rgba(255,249,246,0.75)' }}
          >
            <Heart className="h-20 w-20 fill-[var(--primary)] text-[var(--primary)] animate-pulse-soft" />
            <h2 className="mt-3 text-xl font-extrabold" style={{ color: isNight ? '#FFF9F6' : '#382D35' }}>
              {dict.touch.successTitle}
            </h2>
            <p className="mt-1 text-sm font-semibold" style={{ color: isNight ? '#F2A5BE' : '#AD4664' }}>
              {dict.touch.successSub}
            </p>
          </motion.div>
        )}
      </div>

      {/* Status text */}
      <div className="min-h-[28px] text-center text-sm font-bold" role="status" aria-live="polite">
        {countdown.active ? (
          <span className="inline-flex items-center gap-1.5 text-[var(--primary)]">
            <Sparkles className="h-4 w-4" />
            {dict.touch.holdCountdown} ({remainingSec}s)
          </span>
        ) : celebrating ? (
          <span className="text-[var(--primary)]">{dict.touch.successTitle}</span>
        ) : statusMessage ? (
          <span className="text-[var(--text-muted)]">{statusMessage}</span>
        ) : myTouch && !peerTouch ? (
          <span className="text-[var(--text-muted)]">{dict.touch.waitingPartner}</span>
        ) : myTouch && peerTouch ? (
          <span className="text-[var(--text-muted)]">{dict.touch.moveCloser}</span>
        ) : null}
      </div>

      {/* Keyboard / screen-reader accessible alternative */}
      <div className="flex justify-center">
        <button
          type="button"
          className="ls-btn-secondary text-xs"
          onPointerDown={() => {
            const pt = { x: 0.5, y: 0.5 };
            myTouchRef.current = pt;
            setMyTouch(pt);
            emitTouch('start', pt);
            startHeartbeat();
          }}
          onPointerUp={() => handlePointerEnd('end')}
          onPointerCancel={() => handlePointerEnd('cancel')}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              const pt = { x: 0.5, y: 0.5 };
              myTouchRef.current = pt;
              setMyTouch(pt);
              emitTouch('start', pt);
              startHeartbeat();
            }
          }}
          onKeyUp={() => handlePointerEnd('end')}
        >
          {dict.touch.a11yHold}
        </button>
      </div>
    </div>
  );
}
