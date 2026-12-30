import { DateTimeCard } from '../components/DateTimeCard.js';
import { decryptChatText, getActiveE2eeKey, isEncryptedText } from '../lib/e2ee.js';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { BootstrapDTO, MemoryDTO, OpenWhenLetterDTO, DailyQuestionStateDTO } from '@lovesync/shared';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import { compressImageForUpload } from '../lib/imageUtils.js';
import { useUiStore } from '../lib/store.js';
import { getSocket } from '../lib/socket.js';
import { useDates } from './PlansView.js';

export function AlbumText({ roomId, text }: { roomId: string; text: string }) {
  const unlocked = useUiStore((state) => state.e2eeUnlockedAt);
  const encrypted = isEncryptedText(text);
  const { data } = useQuery({
    queryKey: ['album-decrypt', roomId, unlocked, text],
    enabled: encrypted,
    gcTime: 0,
    queryFn: () => decryptChatText(getActiveE2eeKey(roomId), text),
  });
  return <>{encrypted ? (data ?? '🔒') : text}</>;
}

type Album = { today: string; photos: MemoryDTO[]; past: MemoryDTO | null; notes: MemoryDTO[] };
export function SharedDay({
  data,
  home = false,
  question,
}: {
  data: BootstrapDTO;
  home?: boolean;
  question?: DailyQuestionStateDTO;
}) {
  const { language, setTogetherView, pushToast } = useUiStore();
  const en = language === 'en';
  const [busy, setBusy] = useState(false);
  const dates = useDates(data);
  const next = dates
    .filter((d) => d.scheduledFor && Date.parse(d.scheduledFor) > Date.now())
    .sort((a, b) => Date.parse(a.scheduledFor!) - Date.parse(b.scheduledFor!))[0];
  const { data: album, refetch } = useQuery({
    queryKey: ['album-day', data.room.id],
    queryFn: () => apiFetch<Album>('/api/album/today'),
    refetchInterval: 60000,
  });
  const letters = useQuery({
    queryKey: ['pending-letters', data.room.id],
    enabled: home,
    queryFn: () => apiFetch<{ letters: OpenWhenLetterDTO[] }>('/api/open-when'),
    refetchInterval: 30000,
  });
  const refreshLetters = letters.refetch;
  useEffect(() => {
    if (!home) return;
    const socket = getSocket();
    const reload = () => void refreshLetters();
    socket.on('openwhen:updated', reload);
    return () => {
      socket.off('openwhen:updated', reload);
    };
  }, [home, refreshLetters]);
  const letter = letters.data?.letters.find((l) => !l.isOpen && l.createdById !== data.me.id);
  useEffect(() => {
    const socket = getSocket();
    const reload = () => void refetch();
    socket.on('memory:created', reload);
    socket.on('memory:deleted', reload);
    return () => {
      socket.off('memory:created', reload);
      socket.off('memory:deleted', reload);
    };
  }, [refetch]);
  const past = album?.past;
  async function submit(form: HTMLFormElement) {
    const fields = new FormData(form);
    setBusy(true);
    try {
      const file = fields.get('photo');
      if (file instanceof File) {
        const image = await compressImageForUpload(file);
        const result = await uploadPrivateImage(image.blob, 'memory', image.filename);
        await apiFetch('/api/album/photo', {
          method: 'POST',
          body: JSON.stringify({ title: fields.get('caption'), attachmentId: result.attachment.id }),
        });
      } else if (past) {
        await apiFetch('/api/memories', {
          method: 'POST',
          body: JSON.stringify({
            kind: 'note',
            title: past.title.slice(0, 80),
            note: fields.get('note'),
            refId: 'note:' + past.id,
          }),
        });
      }
      form.reset();
      await refetch();
    } catch {
      pushToast(en ? 'Could not save' : 'Speichern fehlgeschlagen', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {home && (
        <section className="ls-card p-4 space-y-3">
          {next && (
            <button className="block w-full text-left" onClick={() => setTogetherView('dates')}>
              <span className="text-sm font-bold text-[var(--primary)]">{en ? 'Your next date' : 'Euer nächstes Date'}</span>
              <b className="block break-words">{next.title} →</b>
              <DateTimeCard data={data} at={next.scheduledFor!} />
            </button>
          )}
          {letter ? (
            <button className="ls-btn-soft w-full" onClick={() => setTogetherView('openwhen')}>
              ✉ {en ? 'A letter for you' : 'Ein Brief für dich'} · {letter.prompt} →
            </button>
          ) : question && !question.myAnswer && !question.revealed ? (
            <button className="text-left w-full space-y-1" onClick={() => setTogetherView('question')}>
              <span className="block font-bold text-[var(--primary)]">
                {question.partnerAnswered
                  ? data.partner?.displayName +
                    (en ? ' answered · Your turn' : ' hat geantwortet · Jetzt bist du dran')
                  : en
                    ? 'Today’s question'
                    : 'Eure Tagesfrage'}
              </span>
              <b>{en ? question.questionEn : question.questionDe} →</b>
            </button>
          ) : (
            <button className="ls-btn-soft w-full" onClick={() => setTogetherView('plans')}>
              {en ? 'Find time together' : 'Gemeinsame Zeit finden'} →
            </button>
          )}
        </section>
      )}
      {past && (
        <section className="ls-card space-y-3 p-4">
          <h2 className="font-hand text-2xl">{en ? 'A year ago today' : 'Heute vor einem Jahr'}</h2>
          {past.attachment?.mimeType.startsWith('image/') && (
            <img
              className="rounded-2xl w-full max-h-60 object-cover"
              src={past.attachment.url}
              alt={past.title}
            />
          )}
          <b>{past.title}</b>
          {past.note && (
            <p className="break-words">
              <AlbumText roomId={data.room.id} text={past.note} />
            </p>
          )}
          {album.notes.map((n) => (
            <p key={n.id}>
              <b>{n.createdById === data.me.id ? data.me.displayName : data.partner?.displayName}</b> {n.note}
            </p>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(e.currentTarget);
            }}
          >
            <input
              className="ls-input min-w-0"
              name="note"
              maxLength={500}
              required
              placeholder={en ? 'What do you remember?' : 'Weißt du noch …?'}
            />
            <button className="ls-btn-primary" disabled={busy}>
              {en ? 'Add' : 'Ergänzen'}
            </button>
          </form>
        </section>
      )}
      {!home && album && (
        <section className="ls-card p-4 space-y-3">
          <h2 className="font-hand text-2xl">{en ? 'Our day in two photos' : 'Unser Tag in zwei Fotos'}</h2>
          <div className="grid grid-cols-2 gap-2">
            {[data.me, data.partner].map((person, index) => {
              const photo = album.photos.find((p) => p.createdById === person?.id);
              return (
                <div key={index} className="rounded-xl p-2 bg-[var(--bg)] text-center">
                  <b>{person?.displayName ?? '♡'}</b>
                  {photo?.attachment ? (
                    <>
                      <img
                        className="aspect-square object-cover rounded-xl w-full"
                        src={photo.attachment.url}
                        alt={photo.title}
                      />
                      <p className="break-words">{photo.title}</p>
                    </>
                  ) : (
                    <div className="text-3xl py-5 text-[var(--primary)]">♡</div>
                  )}
                </div>
              );
            })}
          </div>
          {!album.photos.some((p) => p.createdById === data.me.id) && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(e.currentTarget);
              }}
            >
              <input type="file" name="photo" required accept="image/*" className="ls-photo-input w-full min-w-0 truncate text-sm" />
              <input
                className="ls-input"
                name="caption"
                required
                maxLength={80}
                placeholder={en ? 'One sentence about today' : 'Ein Satz zu deinem Tag'}
              />
              <button className="ls-btn-primary w-full" disabled={busy}>
                {en ? 'Share photo' : 'Tagesfoto teilen'}
              </button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
