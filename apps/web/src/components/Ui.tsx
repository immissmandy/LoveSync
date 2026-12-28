import { useEffect, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-black/35"
            onClick={onClose}
          />
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="ls-card-elevated relative z-10 w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-b-none sm:rounded-b-[28px] p-5 pb-safe"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden" />
            {title && (
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold">{title}</h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}>
      <p className="mb-5 text-sm leading-relaxed text-[var(--text-muted)]">{description}</p>
      <div className="flex items-center justify-end gap-3">
        <button type="button" className="ls-btn-secondary" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className="ls-btn-primary"
          style={danger ? { background: 'var(--danger)', color: '#FFFFFF' } : undefined}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function SubpageHeader({
  title,
  onBack,
  action,
  backLabel = 'Zurück',
}: {
  title: string;
  onBack: () => void;
  action?: ReactNode;
  backLabel?: string;
}) {
  return (
    <header className="mb-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-bold text-[var(--text)]"
          aria-label={backLabel}
        >
          ←
        </button>
        <h1 className="truncate text-xl font-extrabold">{title}</h1>
      </div>
      {action}
    </header>
  );
}

export function ConnectionBanner({
  online,
  socketConnected,
  offlineText,
  reconnectingText,
}: {
  online: boolean;
  socketConnected: boolean;
  offlineText: string;
  reconnectingText: string;
}) {
  if (online && socketConnected) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-3 flex items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--butter)] px-4 py-1.5 text-xs font-bold"
      style={{ color: 'var(--butter-ink)' }}
    >
      <span className="h-2 w-2 rounded-full bg-current animate-pulse-soft" />
      {!online ? offlineText : reconnectingText}
    </div>
  );
}

export function ToastHost({ toasts, onDismiss }: { toasts: { id: string; text: string; tone?: 'soft' | 'success' | 'error' }[]; onDismiss: (id: string) => void }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-[70] flex flex-col items-center gap-2 px-4 pt-safe"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => onDismiss(t.id)}
            initial={{ opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            className="pointer-events-auto rounded-full border border-[var(--border)] px-4 py-2 text-sm font-semibold shadow-md"
            style={{
              background:
                t.tone === 'error'
                  ? 'var(--danger-soft)'
                  : t.tone === 'success'
                    ? 'var(--mint)'
                    : 'var(--surface-elevated)',
              color: t.tone === 'success' ? 'var(--mint-ink)' : 'var(--text)',
            }}
          >
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function HeartBurstOverlay({ triggerKey }: { triggerKey: number }) {
  if (!triggerKey) return null;
  const pieces = Array.from({ length: 14 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 14;
    const dist = 75 + (i % 3) * 32;
    return {
      id: `${triggerKey}-${i}`,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 40,
      scale: 0.8 + (i % 3) * 0.35,
      color: i % 3 === 0 ? 'var(--primary)' : i % 3 === 1 ? 'var(--lavender)' : 'var(--star-glow)',
    };
  });

  return (
    <div key={triggerKey} className="pointer-events-none fixed inset-0 z-[65] grid place-items-center overflow-hidden" aria-hidden="true">
      <motion.div
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: [0.2, 1.35, 1.1], opacity: [0, 1, 0] }}
        transition={{ duration: 1.1, ease: 'easeOut' }}
      >
        <svg width="110" height="110" viewBox="0 0 120 120" fill="none">
          <path
            d="M60 100 C60 100 18 72 18 42 C18 24 32 14 46 22 C52 26 57 32 60 37 C63 32 68 26 74 22 C88 14 102 24 102 42 C102 72 60 100 60 100 Z"
            fill="var(--primary)"
            stroke="var(--ink)"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0.3, opacity: 1 }}
          animate={{ x: p.x, y: p.y, scale: p.scale, opacity: 0 }}
          transition={{ duration: 1.05, ease: 'easeOut' }}
          className="absolute h-3 w-3 rounded-full"
          style={{ background: p.color }}
        />
      ))}
    </div>
  );
}

export function Lightbox({
  src,
  alt = '',
  onClose,
}: {
  src: string | null;
  alt?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  return (
    <AnimatePresence>
      {src && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={alt || 'Image'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4"
          onClick={onClose}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white pt-safe"
          >
            <X className="h-6 w-6" />
          </button>
          <motion.img
            src={src}
            alt={alt}
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
