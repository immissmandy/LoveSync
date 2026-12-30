import {ChatMedia} from './ChatExtras.js';
import {Journal} from './Journal.js';
import {SharedDay, AlbumText} from './SharedDay.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Plus, Trash2, Calendar, List, Download, ImagePlus } from 'lucide-react';
import {
  MEMORY_KINDS,
  type BootstrapDTO,
  type MemoryDTO,
  type MemoryKind,
} from '@lovesync/shared';
import { GhostHeartEmpty } from '../art/Illustrations.js';
import { Lightbox, Sheet } from '../components/Ui.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import { compressImageForUpload } from '../lib/imageUtils.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function MemoriesView({
  data,
  dict,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
}) {
  const albumLanguage = useUiStore(state=>state.language);
  const { pushToast, setTogetherView } = useUiStore();
  const [memories, setMemories] = useState<MemoryDTO[]>([]);
  const [view, setView] = useState<'timeline' | 'calendar'>('timeline');
  const [kindFilter, setKindFilter] = useState<MemoryKind | 'all'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selected, setSelected] = useState<MemoryDTO | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  });

  // Add manual memory state
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [kind, setKind] = useState<MemoryKind>('note');
  const [attachmentId, setAttachmentId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = async () => {
    const res = await apiFetch<{ memories: MemoryDTO[] }>('/api/memories?limit=200');
    setMemories(res.memories);
  };

  useEffect(() => {
    load().catch(() => {});
    const socket = getSocket();
    const onCreated = () => load().catch(() => {});
    const onUpdated = (m: MemoryDTO) =>
      setMemories((prev) => prev.map((x) => (x.id === m.id ? m : x)));
    const onDeleted = ({ id }: { id: string }) =>
      setMemories((prev) => prev.filter((x) => x.id !== id));
    socket.on('memory:created', onCreated);
    socket.on('memory:updated', onUpdated);
    socket.on('memory:deleted', onDeleted);
    return () => {
      socket.off('memory:created', onCreated);
      socket.off('memory:updated', onUpdated);
      socket.off('memory:deleted', onDeleted);
    };
  }, []);

  const filtered = useMemo(() => {
    return memories.filter((m) => {
      if (kindFilter !== 'all' && m.kind !== kindFilter) return false;
      if (onlyFavorites && !m.favorite) return false;
      return true;
    });
  }, [memories, kindFilter, onlyFavorites]);

  const toggleFavorite = async (m: MemoryDTO) => {
    const res = await apiFetch<{ memory: MemoryDTO }>(`/api/memories/${m.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ favorite: !m.favorite }),
    });
    setMemories((prev) => prev.map((x) => (x.id === m.id ? res.memory : x)));
    if (selected?.id === m.id) setSelected(res.memory);
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/memories/${id}`, { method: 'DELETE' });
    setMemories((prev) => prev.filter((x) => x.id !== id));
    setSelected(null);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/memories', {
      method: 'POST',
      body: JSON.stringify({
        kind: attachmentId ? 'photo' : kind,
        title: title.trim(),
        note: note.trim() || undefined,
        attachmentId: attachmentId ?? undefined,
        occurredAt: new Date(`${date}T12:00:00Z`).toISOString(),
      }),
    });
    setTitle('');
    setNote('');
    setAttachmentId(null);
    setAddOpen(false);
    pushToast(dict.common.save, 'success');
    await load();
  };

  const handleUpload = async (file: File) => {
    try {
      const processed = await compressImageForUpload(file);
      const up = await uploadPrivateImage(processed.blob, 'memory', processed.filename);
      setAttachmentId(up.attachment.id);
      setKind('photo');
      pushToast(dict.common.done, 'success');
    } catch {
      pushToast(dict.chat.uploadFailed, 'error');
    }
  };

  const displayNote = (note: string | null) => {
    if (!note) return null;
    if (note === 'milestone:origin' || note === 'Our little world began here.') {
      return dict.memories.originNote;
    }
    return <AlbumText roomId={data.room.id} text={note}/>;
  };

  const linkedViewFor = (kindVal: MemoryKind) => {
    if (kindVal === 'drawing') return 'draw' as const;
    if (kindVal === 'ritual') return 'ritual' as const;
    if (kindVal === 'capsule') return 'capsules' as const;
    return null;
  };

  const exportMemories = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lovesync-memories.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Calendar math
  const year = calMonth.getUTCFullYear();
  const month = calMonth.getUTCMonth();
  const firstWeekday = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Mon=0
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const byDay = useMemo(() => {
    const map = new Map<number, MemoryDTO[]>();
    for (const m of filtered) {
      const d = new Date(m.occurredAt);
      if (d.getUTCFullYear() === year && d.getUTCMonth() === month) {
        const list = map.get(d.getUTCDate()) ?? [];
        list.push(m);
        map.set(d.getUTCDate(), list);
      }
    }
    return map;
  }, [filtered, year, month]);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
        <div>
          <p className="font-hand text-2xl leading-none text-[var(--primary)]">
            {dict.memories.timeline} &amp; {dict.memories.calendar}
          </p>
          <h1 className="mt-0.5 text-[28px] font-extrabold tracking-tight">{dict.memories.title}</h1>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <button
            type="button"
            className="ls-btn-secondary text-sm"
            onClick={exportMemories}
            aria-label={dict.common.export}
          >
            <Download className="h-4 w-4" />
          </button>
          <button type="button" className="ls-btn-primary flex-1 text-sm" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            {dict.common.add}
          </button>
        </div>
      </header>
      <details className="ls-card p-4">
        <summary className="cursor-pointer font-bold">{albumLanguage==='en'?'Calendar, map & monthly album':'Kalender, Karte & Monatsalbum'}</summary>
        <div className="mt-4"><Journal/></div>
      </details>
      <SharedDay data={data}/>

      {/* View toggle + Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold"
            style={{ background: view === 'timeline' ? 'var(--primary-soft)' : 'transparent' }}
            onClick={() => setView('timeline')}
          >
            <List className="h-3.5 w-3.5" /> {dict.memories.timeline}
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold"
            style={{ background: view === 'calendar' ? 'var(--primary-soft)' : 'transparent' }}
            onClick={() => setView('calendar')}
          >
            <Calendar className="h-3.5 w-3.5" /> {dict.memories.calendar}
          </button>
        </div>
        <button
          type="button"
          className="ls-chip"
          data-active={onlyFavorites}
          onClick={() => setOnlyFavorites((s) => !s)}
        >
          <Heart className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-[var(--primary)] text-[var(--primary)]' : ''}`} />
          {dict.memories.favorites}
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button type="button" className="ls-chip shrink-0" data-active={kindFilter === 'all'} onClick={() => setKindFilter('all')}>
          {dict.memories.all}
        </button>
        {MEMORY_KINDS.map((k) => (
          <button key={k} type="button" className="ls-chip shrink-0" data-active={kindFilter === k} onClick={() => setKindFilter(k)}>
            {dict.memories.kinds[k]}
          </button>
        ))}
      </div>

      {view === 'calendar' ? (
        <section className="ls-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              className="ls-btn-secondary min-h-[36px] px-3 text-xs"
              onClick={() => setCalMonth(new Date(Date.UTC(year, month - 1, 1)))}
            >
              ←
            </button>
            <h2 className="font-display text-base font-extrabold">
              {calMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
            </h2>
            <button
              type="button"
              className="ls-btn-secondary min-h-[36px] px-3 text-xs"
              onClick={() => setCalMonth(new Date(Date.UTC(year, month + 1, 1)))}
            >
              →
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[var(--text-muted)]">
            {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekday }, (_, i) => <div key={`e-${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const day = i + 1;
              const items = byDay.get(day) ?? [];
              return (
                <button
                  key={day}
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => items[0] && setSelected(items[0])}
                  className="flex min-h-[44px] flex-col items-center justify-center rounded-xl border text-xs font-bold transition-colors"
                  style={{
                    borderColor: items.length > 0 ? 'var(--primary)' : 'var(--border)',
                    background: items.length > 0 ? 'var(--primary-soft)' : 'var(--bg)',
                    opacity: items.length > 0 ? 1 : 0.6,
                  }}
                >
                  <span>{day}</span>
                  {items.length > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--primary)] mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      ) : filtered.length === 0 ? (
        <div className="ls-card flex flex-col items-center justify-center py-12 text-center">
          <GhostHeartEmpty size={96} />
          <p className="mt-3 text-sm text-[var(--text-muted)]">{dict.memories.empty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
          {filtered.map((m, idx) => {
            if(m.refId?.startsWith('day:')){
              const pair=filtered.filter(other=>other.refId===m.refId);
              if(pair.length===2){
                if(pair[0]!==m)return null;
                return <article className="ls-card grid grid-cols-2 gap-2 p-3 sm:col-span-2" key={m.id}>
                  <time className="col-span-2 text-center font-bold">{m.refId.slice(4)}</time>
                  {pair.map(item=><button key={item.id} onClick={()=>setSelected(item)} className="min-w-0 break-words">
                    <img alt={item.title} src={item.attachment?.url} className="aspect-square w-full rounded-xl object-cover"/>
                    {item.title}
                  </button>)}
                </article>
              }
            }
            const tapeColors = ['var(--primary-soft)', 'var(--lavender)', 'var(--mint)', 'var(--butter)'];
            const tapeColor = tapeColors[idx % tapeColors.length]!;
            const tiltClass = idx % 2 === 0 ? '-rotate-[0.6deg]' : 'rotate-[0.6deg]';
            return (
              <article
                key={m.id}
                onClick={() => setSelected(m)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setSelected(m);
                }}
                className={`paper-dots relative cursor-pointer rounded-[22px] border border-[var(--border-strong)] p-3 pb-4 transition-transform hover:rotate-0 hover:-translate-y-0.5 ${tiltClass}`}
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                {/* Pinned pastel washi-tape accent */}
                <span
                  aria-hidden="true"
                  className="washi-strip pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2"
                  style={{
                    background: tapeColor,
                    transform: `translateX(-50%) rotate(${idx % 2 === 0 ? -2.5 : 2.5}deg)`,
                  }}
                />
                {m.attachment?.mimeType==='application/octet-stream'?<ChatMedia roomId={data.room.id} file={m.attachment} zoom={setLightboxSrc}/>:m.attachment?.mimeType.startsWith("audio/") ? <audio controls src={m.attachment.url} className="w-full" onClick={e=>e.stopPropagation()}/> : m.attachment && (
                  <div className="mb-3 overflow-hidden rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-1.5">
                    <img
                      src={m.attachment.url}
                      alt={m.title}
                      loading="lazy"
                      className="h-44 w-full rounded-[10px] object-cover"
                    />
                  </div>
                )}
                <div className="px-1 pt-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        {dict.memories.kinds[m.kind]}
                      </span>
                      <h2 className="mt-1.5 font-display text-lg font-extrabold leading-tight">
                        {m.title}
                      </h2>
                    </div>
                    <button
                      type="button"
                      aria-label={dict.memories.favorites}
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleFavorite(m);
                      }}
                      className="p-1.5"
                    >
                      <Heart className={`h-5 w-5 ${m.favorite ? 'fill-[var(--primary)] text-[var(--primary)]' : 'text-[var(--text-muted)]'}`} />
                    </button>
                  </div>
                  {m.note && (
                    <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-[var(--text-muted)]">
                      {displayNote(m.note)}
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between border-t border-dashed border-[var(--border)] pt-2">
                    <span className="font-hand text-xl leading-none text-[var(--primary)]">
                      {new Date(m.occurredAt).toLocaleDateString()}
                    </span>
                    <span className="text-[11px] font-bold text-[var(--text-muted)]">✦</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Sheet */}
      <Sheet open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.title}>
        {selected && (
          <div className="space-y-4">
            {selected.attachment?.mimeType==='application/octet-stream'?<ChatMedia roomId={data.room.id} file={selected.attachment} zoom={setLightboxSrc}/>:selected.attachment?.mimeType.startsWith("audio/") ? <audio controls src={selected.attachment.url} className="w-full" onClick={e=>e.stopPropagation()}/> : selected.attachment && (
              <button
                type="button"
                className="block w-full overflow-hidden rounded-2xl"
                onClick={() => setLightboxSrc(selected.attachment!.url)}
              >
                <img src={selected.attachment.url} alt={selected.title} className="max-h-80 w-full rounded-2xl object-cover cursor-zoom-in" />
              </button>
            )}
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="ls-chip" data-active="true">{dict.memories.kinds[selected.kind]}</span>
              <span>{new Date(selected.occurredAt).toLocaleString()}</span>
            </div>
            {selected.note && <p className="whitespace-pre-wrap text-sm leading-relaxed">{displayNote(selected.note)}</p>}
            <div className="flex flex-wrap gap-2">
              {linkedViewFor(selected.kind) && (
                <button
                  type="button"
                  className="ls-btn-primary text-sm"
                  onClick={() => {
                    const target = linkedViewFor(selected.kind)!;
                    setSelected(null);
                    setTogetherView(target);
                  }}
                >
                  {dict.memories.openOrigin} →
                </button>
              )}
              <button type="button" className="ls-btn-soft flex-1" onClick={() => toggleFavorite(selected)}>
                <Heart className={`h-4 w-4 ${selected.favorite ? 'fill-current' : ''}`} />
                {dict.memories.favorites}
              </button>
              <button
                type="button"
                className="ls-btn-secondary text-[var(--danger)]"
                onClick={() => handleDelete(selected.id)}
              >
                <Trash2 className="h-4 w-4" />
                {dict.common.delete}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      <Lightbox src={lightboxSrc} alt={selected?.title} onClose={() => setLightboxSrc(null)} />

      {/* Add Manual Memory Sheet */}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={dict.memories.addManual}>
        <form onSubmit={handleAdd} className="space-y-3">
          <input
            type="text"
            required
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={dict.memories.titleLabel}
            className="ls-input"
          />
          <textarea
            rows={3}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={dict.memories.noteLabel}
            className="ls-input resize-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ls-input" />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as MemoryKind)}
              className="ls-input"
            >
              {MEMORY_KINDS.map((k) => (
                <option key={k} value={k}>{dict.memories.kinds[k]}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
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
              {attachmentId ? '✓ Foto' : dict.chat.photo}
            </button>
            <button type="submit" className="ls-btn-primary flex-1">
              {dict.common.save}
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
