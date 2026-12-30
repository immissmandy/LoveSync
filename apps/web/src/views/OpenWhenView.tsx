import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Plus, Trash2 } from 'lucide-react';
import {
  OPEN_WHEN_PRESETS,
  type BootstrapDTO,
  type OpenWhenCategory,
  type OpenWhenLetterDTO,
} from '@lovesync/shared';
import { EnvelopeSealIllustration } from '../art/Illustrations.js';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function OpenWhenView({
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast, triggerHeartBurst } = useUiStore();
  const [design,setDesign]=useState('gold');
  const [letters, setLetters] = useState<OpenWhenLetterDTO[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<OpenWhenCategory>('tired');
  const [prompt, setPrompt] = useState(dict.openWhen.presets.tired);
  const [message, setMessage] = useState('');

  const load = async () => {
    const res = await apiFetch<{ letters: OpenWhenLetterDTO[] }>('/api/open-when');
    setLetters(res.letters);
  };

  useEffect(() => {
    load().catch(() => {});
    const socket = getSocket();
    const onUpdated = () => load().catch(() => {});
    socket.on('openwhen:updated', onUpdated);
    return () => {
      socket.off('openwhen:updated', onUpdated);
    };
  }, []);

  const pickCategory = (cat: OpenWhenCategory) => {
    setCategory(cat);
    setPrompt(cat === 'custom' ? '' : dict.openWhen.presets[cat]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || !message.trim()) return;
    try {
      await apiFetch('/api/open-when', {
        method: 'POST',
        body: JSON.stringify({ design,category, prompt: prompt.trim(), message: message.trim() }),
      });
      setMessage('');
      setShowForm(false);
      pushToast(dict.common.save, 'success');
      await load();
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
  };

  const handleOpen = async (id: string) => {
    const res = await apiFetch<{ firstOpen: boolean }>(`/api/open-when/${id}/open`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (res.firstOpen) triggerHeartBurst();
    await load();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/open-when/${id}`, { method: 'DELETE' });
    setLetters((prev) => prev.filter((l) => l.id !== id));
  };

  return (
    <div className="space-y-4">
      <SubpageHeader
        title={dict.openWhen.title}
        onBack={onBack}
        backLabel={dict.common.back}
        action={
          <button type="button" className="ls-btn-soft text-xs min-h-[40px]" onClick={() => setShowForm((s) => !s)}>
            <Plus className="h-4 w-4" />
            {dict.openWhen.create}
          </button>
        }
      />

      <p className="px-1 text-sm text-[var(--text-muted)]">{dict.openWhen.subtitle}</p>

      {showForm && (
        <form onSubmit={handleCreate} className="ls-card space-y-3 p-4">
          <div className="flex flex-wrap gap-1.5">
            {OPEN_WHEN_PRESETS.map((cat) => (
              <button
                key={cat}
                type="button"
                className="ls-chip"
                data-active={category === cat}
                onClick={() => pickCategory(cat)}
              >
                {dict.openWhen.presets[cat]}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            maxLength={100}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={dict.openWhen.promptPlaceholder}
            className="ls-input"
          />
          <div className="flex gap-2">{['rose','gold','sky'].map(style=><button type="button" className={'ls-chip letter-'+style} key={style} data-active={style===design} onClick={()=>setDesign(style)}>{style==='rose'?'🌹 Rose':style==='gold'?'🕯 Gold':'🪶 Sky'}</button>)}</div>
          <textarea
            rows={4}
            required
            maxLength={3000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={dict.openWhen.messagePlaceholder}
            className={'ls-input resize-none letter-'+design}
          />
          <button type="submit" className="ls-btn-primary w-full">
            {dict.openWhen.seal}
          </button>
        </form>
      )}

      {letters.length === 0 ? (
        <p className="ls-card p-6 text-center text-sm text-[var(--text-muted)]">{dict.openWhen.empty}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {letters.map((l) => (
            <motion.article
              key={l.id}
              layout
              className="paper-dots flex flex-col justify-between rounded-[24px] border border-[var(--border-strong)] p-4 text-center"
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              <div>
                <div className="mx-auto mb-2 flex justify-center">
                  <EnvelopeSealIllustration open={l.isOpen} size={90} />
                </div>
                <h2 className="font-display text-base font-extrabold">{l.prompt}</h2>
                {l.isOpen ? (
                  <p className={'mt-3 rounded-2xl p-4 text-left whitespace-pre-wrap break-words letter-'+l.design}>
                    {l.message}
                  </p>
                ) : (
                  <button
                    type="button"
                    data-testid={`openwhen-open-${l.id}`}
                    onClick={() => handleOpen(l.id)}
                    className="ls-btn-primary mt-3 w-full text-sm"
                  >
                    {dict.openWhen.openNow}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleDelete(l.id)}
                aria-label={dict.common.delete}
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
