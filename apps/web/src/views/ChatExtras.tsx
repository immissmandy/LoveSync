import { useEffect, useRef, useState } from 'react';
import { type AttachmentDTO } from '@lovesync/shared';
import { useWorld } from '../lib/world.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import { getActiveE2eeKey, encryptChatText, decryptChatText } from '../lib/e2ee.js';
import { useUiStore } from '../lib/store.js';
import { ScratchCard } from '../components/ScratchCard.js';
import { Sheet } from '../components/Ui.js';
import { Background } from './Nest.js';
import { compressImageForUpload } from '../lib/imageUtils.js';

export async function uploadChat(
  blob: Blob,
  filename: string,
  key: CryptoKey | null,
  locked: boolean,
  duration?: number,
) {
  if (!locked) return uploadPrivateImage(blob, duration ? 'voice' : 'chat', filename, duration);
  if (!key) throw Error('Locked');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const type = blob.type.split(';')[0]!;
  const content = await new Blob([type + '\n', blob]).arrayBuffer();
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, content);
  return uploadPrivateImage(
    new Blob([iv, encrypted], { type: 'application/octet-stream' }),
    'sealed',
    'media.bin',
  );
}
function Voice({ src }: { src: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [bars, setBars] = useState<number[]>([]);
  const [rate, setRate] = useState(1);
  const [progress, setProgress] = useState(0);
  async function waveform() {
    if (bars.length) return;
    const ctx = new AudioContext();
    try {
      const audio = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
      const samples = audio.getChannelData(0);
      setBars(
        Array.from({ length: 36 }, (_, i) => {
          const start = Math.floor((samples.length * i) / 36);
          let peak = 0;
          for (let j = start; j < (samples.length * (i + 1)) / 36; j += 8)
            peak = Math.max(peak, Math.abs(samples[j] ?? 0));
          return 4 + Math.min(28, peak * 42);
        }),
      );
    } catch {
      /* Native playback remains available. */
    } finally {
      void ctx.close();
    }
  }
  return (
    <div onClick={(e) => e.stopPropagation()} className="w-[210px] max-w-full">
      <div className="flex items-center gap-1">
        {bars.map((height, i) => (
          <span
            key={i}
            style={{ height, background: i < progress * 36 ? 'var(--primary)' : 'var(--border-strong)' }}
            className="flex-1 rounded-full"
          />
        ))}
        <button
          className="ls-chip"
          onClick={() => {
            const next = rate >= 2 ? 1 : rate + 0.5;
            setRate(next);
            if (ref.current) ref.current.playbackRate = next;
          }}
        >
          {rate}×
        </button>
      </div>
      <audio
        ref={ref}
        controls
        preload="metadata"
        className="w-full h-10"
        src={src}
        onPlay={waveform}
        onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / e.currentTarget.duration)}
      />
    </div>
  );
}
export function ChatMedia({
  file,
  roomId,
  zoom,
  sticker = false,
}: {
  file: AttachmentDTO;
  roomId: string;
  zoom?: (url: string) => void;
  sticker?: boolean;
}) {
  const unlocked = useUiStore((s) => s.e2eeUnlockedAt);
  const [local, setLocal] = useState<{ url: string; type: string }>();
  const sealed = file.mimeType === 'application/octet-stream';
  useEffect(() => {
    let alive = true;
    let url = '';
    setLocal(undefined);
    const key = getActiveE2eeKey(roomId);
    if (!sealed || !key) return;
    void (async () => {
      const bytes = await (await fetch(file.url)).arrayBuffer();
      const opened = new Uint8Array(
        await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)),
      );
      const split = opened.indexOf(10);
      const type = new TextDecoder().decode(opened.slice(0, split));
      if (!alive || !/^(image\/(jpeg|png|gif|webp|avif)|audio\/(ogg|webm|mp4|mpeg|wav))$/.test(type)) return;
      url = URL.createObjectURL(new Blob([opened.slice(split + 1)], { type }));
      setLocal({ url, type });
    })().catch(() => {});
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.url, roomId, sealed, unlocked]);
  if (sealed && !local) return <span>🔒</span>;
  const url = local?.url ?? file.url;
  if ((local?.type ?? file.mimeType).startsWith('audio/')) return <Voice src={url} />;
  return (
    <img
      loading="lazy"
      src={url}
      alt=""
      className={
        sticker
          ? 'w-24 aspect-square rounded-full object-cover border-4 border-white shadow-md'
          : 'w-auto max-h-64 rounded-xl object-cover'
      }
      onClick={(e) => {
        if (zoom) {
          e.stopPropagation();
          zoom(url);
        }
      }}
    />
  );
}
export const scratchPrefix = '✧rubbel✧';
export function BubbleText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const { en } = useWorld();
  if (text.startsWith(scratchPrefix))
    return (
      <div className="w-[200px] max-w-full" onClick={(e) => e.stopPropagation()}>
        <ScratchCard
          revealed={open}
          onReveal={() => setOpen(true)}
          content={text.slice(scratchPrefix.length)}
          hint={en ? 'Scratch' : 'Freirubbeln'}
          accessibleButtonLabel={en ? 'Reveal' : 'Aufdecken'}
        />
      </div>
    );
  return (
    <p
      className={
        'whitespace-pre-wrap break-words text-[15px] leading-snug ' +
        (/^(❤️|💕|🥰|😘|🎉|💗|💋)$/u.test(text) ? 'love-pop' : '')
      }
    >
      {text}
    </p>
  );
}
export function ChatExtras({
  text,
  clear,
  send,
  zoom,
}: {
  text: string;
  clear: () => void;
  send: (p: { text?: string; attachmentId?: string }) => Promise<void>;
  zoom: (url: string) => void;
}) {
  const { data, world, save, en, info, refresh, pushToast } = useWorld();
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = data.room.settings.e2eeEnabled;
  const key = getActiveE2eeKey(data.room.id);
  const [decoded, setDecoded] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!open) return;
    let active = true;
    void Promise.all(
      [...(info?.pinned ?? []), ...(info?.pending ?? [])].map(
        async (m) => [m.id, (await decryptChatText(key, m.text ?? '')) ?? '🔒'] as const,
      ),
    ).then((entries) => {
      if (active) setDecoded(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [open, info, key]);
  async function perform(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } catch {
      pushToast(en ? 'Check the time and room key' : 'Prüfe Uhrzeit und Raumschlüssel', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="ls-chip ml-auto"
        aria-label={en ? 'Chat tools' : 'Chat-Extras'}
        onClick={() => {
          setOpen(true);
          void refresh();
        }}
      >
        •••
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={en ? 'Chat tools' : 'Chat-Extras'}>
        <div className="space-y-4">
          <h3>{en ? 'Pinned' : 'Angeheftet'}</h3>
          {info?.pinned.map((m) => (
            <div key={m.id} className="ls-card p-3 break-words">
              {m.attachment && <ChatMedia file={m.attachment} roomId={data.room.id} />}
              <BubbleText text={decoded[m.id] || m.stickerId || ''} />
              <button
                className="ls-chip"
                onClick={() => save({ pins: world.pins.filter((id) => id !== m.id) })}
              >
                {en ? 'Unpin' : 'Lösen'}
              </button>
            </div>
          ))}
          <label className="block">
            {en ? 'Schedule draft' : 'Entwurf später senden'}
            <input
              className="ls-input"
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
          <p className="break-words">
            {text || (en ? 'Write a message in chat first.' : 'Schreib zuerst eine Nachricht im Chat.')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="ls-btn-soft"
              disabled={busy || !due || !text.trim() || (!!locked && !key)}
              onClick={() =>
                perform(async () => {
                  await apiFetch('/api/later', {
                    method: 'POST',
                    body: JSON.stringify({
                      due: new Date(due).toISOString(),
                      text: locked && key ? await encryptChatText(key, text) : text,
                    }),
                  });
                  clear();
                  setDue('');
                })
              }
            >
              {en ? 'Schedule' : 'Einplanen'}
            </button>
            <button
              className="ls-btn-soft"
              disabled={!text.trim() || (!!locked && !key)}
              onClick={async () => {
                await send({ text: scratchPrefix + text });
                clear();
                setOpen(false);
              }}
            >
              {en ? 'Send scratch card' : 'Als Rubbelkarte senden'}
            </button>
          </div>
          {info?.pending.map((item) => (
            <div key={item.id} className="break-words">
              {new Date(item.due).toLocaleString()} · {decoded[item.id]}{' '}
              <button
                className="ls-chip"
                onClick={() =>
                  perform(async () => {
                    await apiFetch('/api/later/' + item.id, { method: 'DELETE' });
                  })
                }
              >
                ×
              </button>
            </div>
          ))}
          <h3>{en ? 'Photo stickers' : 'Foto-Sticker'}</h3>
          <input
            type="file"
            accept="image/*"
            className="ls-photo-input w-full"
            disabled={busy || world.stickers.length >= 24}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                void perform(async () => {
                  const image = await compressImageForUpload(file, 320, 0.8);
                  const uploaded = await uploadChat(image.blob, image.filename, key, !!locked);
                  await save({ stickers: [...world.stickers, uploaded.attachment.id] });
                });
            }}
          />
          <div className="grid grid-cols-3 gap-3">
            {world.stickers.map((id) => (
              <div key={id}>
                <button
                  onClick={async () => {
                    await send({ attachmentId: id });
                    setOpen(false);
                  }}
                >
                  <ChatMedia
                    roomId={data.room.id}
                    sticker
                    file={
                      info?.media.find((m) => m.id === id) ??
                      ({ id, mimeType: 'image/jpeg', url: '/api/attachments/' + id } as AttachmentDTO)
                    }
                  />
                </button>
                <button
                  className="ls-chip"
                  onClick={() => save({ stickers: world.stickers.filter((x) => x !== id) })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <label className="flex items-center gap-3">
            {en ? 'Chat color' : 'Chatfarbe'}
            <input
              type="color"
              defaultValue={world.chatColor ?? '#e989a5'}
              onBlur={(e) => save({ chatColor: e.target.value })}
            />
          </label>
          <Background field="chatWall" />
          <h3>{en ? 'Shared media' : 'Gemeinsame Medien'}</h3>
          <div className="grid gap-3">
            {info?.media.map((file) => (
              <ChatMedia key={file.id} file={file} roomId={data.room.id} zoom={zoom} />
            ))}
          </div>
        </div>
      </Sheet>
    </>
  );
}
