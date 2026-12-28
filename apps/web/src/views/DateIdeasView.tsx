import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Heart, Plus, Trash2, Calendar } from 'lucide-react';
import type { BootstrapDTO, DateIdeaDTO } from '@lovesync/shared';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function DateIdeasView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast, triggerHeartBurst } = useUiStore();
  const [dates, setDates] = useState<DateIdeaDTO[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'movie' | 'food' | 'game' | 'walk' | 'music' | 'travel' | 'creative' | 'other'>('movie');

  const load = async () => {
    const res = await apiFetch<{ dates: DateIdeaDTO[] }>('/api/dates');
    setDates(res.dates);
  };

  useEffect(() => {
    load().catch(() => {});
    const socket = getSocket();
    const onUpdated = () => load().catch(() => {});
    const onMatched = ({ idea }: { idea: DateIdeaDTO }) => {
      triggerHeartBurst();
      pushToast(`Match! ${idea.title}`, 'success');
      load().catch(() => {});
    };
    socket.on('date:updated', onUpdated);
    socket.on('date:matched', onMatched);
    return () => {
      socket.off('date:updated', onUpdated);
      socket.off('date:matched', onMatched);
    };
  }, [pushToast, triggerHeartBurst]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/dates', {
      method: 'POST',
      body: JSON.stringify({ title: title.trim(), description: description.trim() || undefined, category }),
    });
    setTitle('');
    setDescription('');
    await load();
  };

  const toggleVote = async (id: string) => {
    const res = await apiFetch<{ newlyMatched: boolean }>(`/api/dates/${id}/vote`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (res.newlyMatched) {
      triggerHeartBurst();
    }
    await load();
  };

  const updateSchedule = async (id: string, value: string) => {
    await apiFetch(`/api/dates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ scheduledFor: value ? new Date(`${value}T19:00:00Z`).toISOString() : null }),
    });
    await load();
  };

  const removeIdea = async (id: string) => {
    await apiFetch(`/api/dates/${id}`, { method: 'DELETE' });
    setDates((prev) => prev.filter((d) => d.id !== id));
  };

  return (
    <div className="space-y-4">
      <SubpageHeader title={dict.dates.title} onBack={onBack} backLabel={dict.common.back} />

      <form onSubmit={handleAdd} className="ls-card space-y-3 p-4">
        <h2 className="text-sm font-extrabold">{dict.dates.addTitle}</h2>
        <input
          type="text"
          maxLength={80}
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={dict.dates.ideaPlaceholder}
          className="ls-input"
        />
        <input
          type="text"
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={dict.dates.descPlaceholder}
          className="ls-input"
        />
        <div className="flex flex-wrap gap-1.5">
          {(['movie', 'food', 'game', 'walk', 'music', 'travel', 'creative', 'other'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className="ls-chip"
              data-active={category === c}
            >
              {dict.dateCategories[c]}
            </button>
          ))}
        </div>
        <button type="submit" className="ls-btn-primary w-full">
          <Plus className="h-4 w-4" />
          {dict.common.add}
        </button>
      </form>

      {dates.length === 0 ? (
        <p className="ls-card p-6 text-center text-sm text-[var(--text-muted)]">{dict.dates.empty}</p>
      ) : (
        <div className="space-y-3">
          {dates.map((idea) => {
            const matched = Boolean(idea.matchedAt);
            return (
              <motion.article
                key={idea.id}
                layout
                className="ls-card space-y-3 p-4"
                style={
                  matched
                    ? { borderColor: 'var(--primary)', background: 'color-mix(in srgb, var(--primary-soft) 55%, var(--surface))' }
                    : undefined
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {matched && (
                      <span
                        className="mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold"
                        style={{ background: 'var(--primary-strong)', color: 'var(--text-inverse)' }}
                      >
                        <Heart className="h-3 w-3 fill-current" />
                        {dict.dates.matchBadge}
                      </span>
                    )}
                    <h3 className="font-display text-base font-extrabold">{idea.title}</h3>
                    {idea.description && (
                      <p className="mt-0.5 text-sm text-[var(--text-muted)]">{idea.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={dict.common.delete}
                    onClick={() => removeIdea(idea.id)}
                    className="rounded-full p-2 text-[var(--text-muted)] hover:text-[var(--danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleVote(idea.id)}
                    className={idea.myVote ? 'ls-btn-primary text-xs min-h-[38px]' : 'ls-btn-secondary text-xs min-h-[38px]'}
                  >
                    <Heart className={`h-3.5 w-3.5 ${idea.myVote ? 'fill-current' : ''}`} />
                    {idea.myVote ? dict.dates.removeVote : dict.dates.interested}
                  </button>

                  {matched && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-muted)]">
                      <Calendar className="h-3.5 w-3.5" />
                      <input
                        type="date"
                        value={idea.scheduledFor ? idea.scheduledFor.slice(0, 10) : ''}
                        onChange={(e) => updateSchedule(idea.id, e.target.value)}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
                      />
                    </label>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
