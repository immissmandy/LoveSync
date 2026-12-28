import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ImagePlus, Lock, Trash2 } from 'lucide-react';
import type { BootstrapDTO, TimeCapsuleDTO } from '@lovesync/shared';
import { EnvelopeSealIllustration } from '../art/Illustrations.js';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function TimeCapsulesView({
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast, triggerHeartBurst } = useUiStore();
  const [capsules, setCapsules] = useState<TimeCapsuleDTO[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [wish, setWish] = useState('');
  const [openDate, setOpenDate] = useState('');
  const [attachmentId, setAttachmentId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = async () => {
    const res = await apiFetch<{ capsules: TimeCapsuleDTO[] }>('/api/capsules');
    setCapsules(res.capsules);
  };

  useEffect(() => {
    load().catch(() => {});
    const socket = getSocket();
    const onUpdated = () => load().catch(() => {});
    socket.on('capsule:updated', onUpdated);
    return () => {
      socket.off('capsule:updated', onUpdated);
    };
  }, []);

  const handleUpload = async (file: File) => {
    try {
      const res = await uploadPrivateImage(file, 'capsule', file.name);
      setAttachmentId(res.attachment.id);
      pushToast(dict.common.done, 'success');
    } catch {
      pushToast(dict.chat.uploadFailed, 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim() || !openDate) return;
    try {
      await apiFetch('/api/capsules', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          wish: wish.trim() || undefined,
          attachmentId: attachmentId ?? undefined,
          openAt: new Date(openDate).toISOString(),
        }),
      });
      setTitle('');
      setMessage('');
      setWish('');
      setOpenDate('');
      setAttachmentId(null);
      setShowForm(false);
      pushToast(dict.capsules.locked, 'success');
      await load();
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
  };

  const handleOpen = async (id: string) => {
    try {
      await apiFetch(`/api/capsules/${id}/open`, { method: 'POST', body: JSON.stringify({}) });
      triggerHeartBurst();
      await load();
    } catch {
      pushToast(dict.capsules.serverNote, 'soft');
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/capsules/${id}`, { method: 'DELETE' });
    setCapsules((prev) => prev.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-4">
      <SubpageHeader
        title={dict.capsules.title}
        onBack={onBack}
        backLabel={dict.common.back}
        action={
          <button type="button" className="ls-btn-soft text-xs min-h-[40px]" onClick={() => setShowForm((s) => !s)}>
            + {dict.capsules.create}
          </button>
        }
      />

      <p className="px-1 text-xs text-[var(--text-muted)]">{dict.capsules.serverNote}</p>

      {showForm && (
        <form onSubmit={handleCreate} className="ls-card space-y-3 p-4">
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={dict.capsules.titleLabel}
            className="ls-input"
          />
          <textarea
            rows={4}
            required
            maxLength={5000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={dict.capsules.messageLabel}
            className="ls-input resize-none"
          />
          <input
            type="text"
            maxLength={300}
            value={wish}
            onChange={(e) => setWish(e.target.value)}
            placeholder={dict.capsules.wishLabel}
            className="ls-input"
          />
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-[var(--text-muted)]">{dict.capsules.openAtLabel}</span>
            <input
              type="datetime-local"
              required
              value={openDate}
              onChange={(e) => setOpenDate(e.target.value)}
              className="ls-input"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
                e.target.value = '';
              }}
            />
            <button type="button" className="ls-btn-secondary text-xs" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="h-4 w-4" />
              {attachmentId ? '✓ Foto' : dict.capsules.photoLabel}
            </button>
            <button type="submit" className="ls-btn-primary flex-1">
              <Lock className="h-4 w-4" />
              {dict.capsules.seal}
            </button>
          </div>
        </form>
      )}

      {capsules.length === 0 ? (
        <p className="ls-card p-6 text-center text-sm text-[var(--text-muted)]">{dict.capsules.empty}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {capsules.map((c) => (
            <motion.article
              key={c.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="ls-card flex flex-col justify-between p-4 text-center"
            >
              <div>
                <div className="mx-auto mb-2 flex justify-center">
                  <EnvelopeSealIllustration open={!c.isLocked} size={96} />
                </div>
                <h3 className="font-display text-base font-extrabold">{c.title}</h3>
                <p className="mt-1 text-xs font-semibold text-[var(--text-muted)]">
                  {new Date(c.openAt).toLocaleString()}
                </p>

                {!c.isLocked ? (
                  <div className="mt-3 rounded-2xl bg-[var(--butter)] p-3 text-left text-sm" style={{ color: 'var(--butter-ink)' }}>
                    {c.attachment && (
                      <img src={c.attachment.url} alt="" className="mb-2 max-h-48 w-full rounded-xl object-cover" />
                    )}
                    <p className="whitespace-pre-wrap">{c.message}</p>
                    {c.wish && <p className="mt-2 font-hand text-lg">✦ {c.wish}</p>}
                  </div>
                ) : c.canOpen ? (
                  <button
                    type="button"
                    onClick={() => handleOpen(c.id)}
                    className="ls-btn-primary mt-3 w-full text-sm"
                  >
                    {dict.capsules.openNow}
                  </button>
                ) : (
                  <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[var(--lavender)]/50 px-3 py-1 text-xs font-bold">
                    <Lock className="h-3.5 w-3.5" />
                    {dict.capsules.locked}
                  </span>
                )}
              </div>

              <button
                type="button"
                aria-label={dict.common.delete}
                onClick={() => handleDelete(c.id)}
                className="mt-3 inline-flex items-center justify-center gap-1 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {dict.common.delete}
              </button>
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
