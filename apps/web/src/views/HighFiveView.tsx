import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { HIGHFIVE_WINDOW_MS, type BootstrapDTO } from '@lovesync/shared';
import { CutePawSvg } from '../art/Illustrations.js';
import { SubpageHeader } from '../components/Ui.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function HighFiveView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast, triggerHeartBurst } = useUiStore();
  const [myActive, setMyActive] = useState(false);
  const [partnerActive, setPartnerActive] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    const onTap = ({ participantId, windowMs }: { participantId: string; at: number; windowMs: number }) => {
      if (participantId === data.me.id) {
        setMyActive(true);
        setTimeout(() => setMyActive(false), windowMs);
      } else {
        setPartnerActive(true);
        setTimeout(() => setPartnerActive(false), windowMs);
      }
    };
    const onSuccess = () => {
      setCelebrating(true);
      setMyActive(false);
      setPartnerActive(false);
      triggerHeartBurst();
      pushToast(dict.highfive.success, 'success');
      setTimeout(() => setCelebrating(false), 2600);
    };

    socket.on('highfive:tap', onTap);
    socket.on('highfive:success', onSuccess);
    return () => {
      socket.off('highfive:tap', onTap);
      socket.off('highfive:success', onSuccess);
    };
  }, [data.me.id, dict.highfive.success, pushToast, triggerHeartBurst]);

  const sendTap = () => {
    const socket = getSocket();
    setMyActive(true);
    socket.emit('highfive:tap', { at: Date.now() });
    setTimeout(() => setMyActive(false), HIGHFIVE_WINDOW_MS);
  };

  const confetti = Array.from({ length: 16 }, (_, i) => ({
    id: i,
    x: Math.cos((Math.PI * 2 * i) / 16) * (70 + (i % 3) * 28),
    y: Math.sin((Math.PI * 2 * i) / 16) * (70 + (i % 3) * 22),
    color: i % 3 === 0 ? 'var(--primary)' : i % 3 === 1 ? 'var(--mint)' : 'var(--star-glow)',
  }));

  return (
    <div className="space-y-5">
      <SubpageHeader title={dict.highfive.title} onBack={onBack} backLabel={dict.common.back} />

      <div className="ls-card-elevated relative overflow-hidden p-8 text-center">
        <p className="mb-6 text-sm text-[var(--text-muted)]">{dict.highfive.hint}</p>

        <div className="relative mx-auto flex h-48 max-w-sm items-center justify-center">
          <motion.div
            animate={
              celebrating
                ? { x: 42, scale: 1.12, rotate: 12 }
                : myActive
                  ? { x: 18, rotate: 6 }
                  : { x: -24, rotate: -6 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          >
            <CutePawSvg color={data.me.color} size={120} />
          </motion.div>

          <motion.div
            animate={
              celebrating
                ? { x: -42, scale: 1.12, rotate: -12 }
                : partnerActive
                  ? { x: -18, rotate: -6 }
                  : { x: 24, rotate: 6 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          >
            <CutePawSvg color={data.partner?.color ?? '#B9A5DF'} size={120} flipped />
          </motion.div>

          {celebrating &&
            confetti.map((c) => (
              <motion.span
                key={c.id}
                initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
                animate={{ x: c.x, y: c.y, opacity: 0, scale: 1.3 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
                className="pointer-events-none absolute h-3 w-3 rounded-full"
                style={{ background: c.color }}
              />
            ))}
        </div>

        <div className="mb-5 min-h-[24px] text-sm font-bold" role="status" aria-live="polite">
          {celebrating ? (
            <span data-testid="highfive-success" className="text-[var(--primary)]">
              {dict.highfive.success}
            </span>
          ) : partnerActive ? (
            <span className="text-[var(--primary)]">
              {data.partner?.displayName ?? 'Partner'} {dict.highfive.partnerReady}
            </span>
          ) : myActive ? (
            <span className="text-[var(--text-muted)]">{dict.highfive.waiting}</span>
          ) : null}
        </div>

        <button
          type="button"
          data-testid="highfive-btn"
          onClick={sendTap}
          className="ls-btn-primary min-h-[56px] w-full max-w-xs text-lg"
        >
          {dict.highfive.tap}
        </button>
      </div>
    </div>
  );
}
