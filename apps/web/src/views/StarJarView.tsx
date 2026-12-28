import { useEffect, useState } from 'react';
import type { MemoryDTO, MemoryStarDTO } from '@lovesync/shared';
import { StarJar } from '../art/StarJar.js';
import { Sheet, SubpageHeader } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';

interface StarWithMemory extends MemoryStarDTO {
  memory?: MemoryDTO | null;
}

export function StarJarView({
  dict,
  onBack,
}: {
  dict: Dictionary;
  onBack: () => void;
}) {
  const [stars, setStars] = useState<StarWithMemory[]>([]);
  const [selected, setSelected] = useState<StarWithMemory | null>(null);

  const load = () =>
    apiFetch<{ stars: StarWithMemory[] }>('/api/stars').then((res) => setStars(res.stars));

  useEffect(() => {
    load().catch(() => {});
    const socket = getSocket();
    const onEarned = () => load().catch(() => {});
    socket.on('star:earned', onEarned);
    return () => {
      socket.off('star:earned', onEarned);
    };
  }, []);

  return (
    <div className="space-y-4">
      <SubpageHeader title={dict.stars.title} onBack={onBack} backLabel={dict.common.back} />

      <div className="ls-card-elevated p-6 text-center">
        <StarJar stars={stars} onSelectStar={(s) => setSelected(s)} />
        <div className="mt-2 font-display text-3xl font-extrabold text-[var(--primary)]">
          {stars.length}
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          {stars.length === 0 ? dict.stars.empty : dict.home.starsCollected}
        </p>
      </div>

      {stars.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {stars.map((s) => {
            const label = s.title === 'dailyQuestion:star' ? dict.stars.sources.dailyQuestion : s.title;
            return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelected(s)}
              className="ls-card flex items-center gap-3 p-3.5 text-left"
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-lg"
                style={{ background: `${s.color}33`, color: 'var(--ink)' }}
              >
                ★
              </span>
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-extrabold">{label}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {dict.stars.sources[s.source]} · {new Date(s.earnedAt).toLocaleDateString()}
                </div>
              </div>
            </button>
            );
          })}
        </div>
      )}

      <Sheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title === 'dailyQuestion:star' ? dict.stars.sources.dailyQuestion : selected?.title}
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <span className="ls-chip" data-active="true">{dict.stars.sources[selected.source]}</span>
              <span className="text-xs text-[var(--text-muted)]">
                {new Date(selected.earnedAt).toLocaleString()}
              </span>
            </div>
            {selected.note && <p className="text-[var(--text-muted)]">{selected.note}</p>}
            {selected.memory?.attachment && (
              <img
                src={selected.memory.attachment.url}
                alt={selected.memory.title}
                className="max-h-72 w-full rounded-2xl object-cover"
              />
            )}
            {selected.memory?.note && (
              <p className="rounded-2xl bg-[var(--bg)] p-3">{selected.memory.note}</p>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
