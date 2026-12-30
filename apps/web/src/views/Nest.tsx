import { useState, useRef, useEffect } from 'react';
import { themes, type World, type Signal } from '@lovesync/shared';
import { useWorld } from '../lib/world.js';
import { useUiStore } from '../lib/store.js';
import { getSocket } from '../lib/socket.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import { compressImageForUpload } from '../lib/imageUtils.js';
import { Mascot } from '../art/Mascot.js';

const decor = { sofa: '🛋️', plant: '🪴', photo: '🖼️', lights: '✨', bed: '🧺', toy: '🧶' };
type Item = keyof typeof decor;
const defaults: World['furniture'] = {
  plant: [10, 68],
  sofa: [50, 70],
  photo: [25, 27],
  lights: [76, 20],
  bed: [86, 82],
};
export function Nest() {
  const { world, save, info, en, data, saving, pushToast } = useWorld();
  const [item, setItem] = useState<Item>('plant');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(world.pet.name);
  useEffect(() => setName(world.pet.name), [world.pet.name]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const furniture = Object.keys(world.furniture).length ? world.furniture : defaults;
  const scene = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ item: Item; pos: [number, number] }>();
  const hour = now.getHours();
  const sky = hour < 6 || hour >= 21 ? 'night' : hour < 9 ? 'dawn' : hour < 17 ? 'day' : 'dusk';
  const season = ['❄️', '🌸', '☀️', '🍂'][Math.floor(((now.getMonth() + 1) % 12) / 3)];
  const photo = info?.photos.find((p) => p.attachment?.mimeType.startsWith('image/'))?.attachment;
  const growth = (info?.stars ?? 0) + world.pet.food + world.pet.play;
  function move(e: React.PointerEvent) {
    if (!editing || !scene.current) return;
    const r = scene.current.getBoundingClientRect();
    const clamp = (n: number) => Math.min(89, Math.max(11, n * 100));
    setDrag({ item, pos: [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)] });
  }
  return (
    <div className="space-y-3">
      <div
        ref={scene}
        className={'nest ' + sky}
        style={{ touchAction: editing ? 'none' : 'pan-y' }}
        onPointerDown={(e) => {
          if (editing) {
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
        }}
        onPointerCancel={() => setDrag(undefined)}
        onPointerUp={() => {
          if (drag) void save({ furniture: { ...furniture, [drag.item]: drag.pos } });
          setDrag(undefined);
        }}
      >
        {world.wall && <img className="nest-wall" src={'/api/attachments/' + world.wall} alt="" />}
        <div className="nest-window">{sky === 'night' ? '☾ ⋆' : season}</div>
        {Object.entries(furniture).map(([id, pos]) => {
          const [x, y] = drag?.item === id ? drag.pos : pos!;
          return (
            <span
              key={id}
              data-piece={id}
              className={'nest-piece ' + (id === item && editing ? 'chosen' : '')}
              style={{ left: x + '%', top: y + '%' }}
            >
              {id === 'photo' && photo ? (
                <img
                  src={photo.url}
                  alt=""
                  className="h-12 w-14 rounded border-4 border-white object-cover"
                />
              ) : id === 'sofa' ? (
                <svg viewBox="0 0 160 80" aria-hidden="true">
                  <path d="M21 63v12h9l3-12m94 0 3 12h9V63" fill="#91584e" />
                  <rect x="14" y="6" width="132" height="55" rx="17" fill="#dc7882" />
                  <rect x="18" y="5" width="61" height="40" rx="13" fill="#ffa8a1" />
                  <rect x="81" y="5" width="61" height="40" rx="13" fill="#ffa8a1" />
                  <rect
                    x="24"
                    y="20"
                    width="30"
                    height="28"
                    rx="7"
                    transform="rotate(-16 39 34)"
                    fill="#ffdfaa"
                  />
                  <rect
                    x="106"
                    y="20"
                    width="30"
                    height="28"
                    rx="7"
                    transform="rotate(16 121 34)"
                    fill="#ffd9d8"
                  />
                  <path d="M121 41c-23-15-3-21 0-13 3-8 23-2 0 13" fill="#d26981" />
                  <rect x="8" y="43" width="144" height="25" rx="10" fill="#d7717f" />
                  <rect x="18" y="41" width="124" height="15" rx="7" fill="#ffb5a9" />
                  {[3, 135].map((x) => (
                    <rect key={x} x={x} y="32" width="22" height="33" rx="9" fill="#ef8e91" />
                  ))}
                </svg>
              ) : id === 'lights' ? (
                <svg viewBox="0 0 110 46" aria-hidden="true">
                  <path d="M3 4Q55 50 107 4" fill="none" stroke="#996563" strokeWidth="2" />
                  {[8, 18, 26, 30, 26, 18, 8].map((y, i) => (
                    <circle
                      key={i}
                      cx={7 + i * 16}
                      cy={y}
                      r="5"
                      fill="#fff5a9"
                      style={{ animationDelay: i * 0.35 + 's' }}
                    />
                  ))}
                </svg>
              ) : (
                decor[id as Item]
              )}
            </span>
          );
        })}
        <button
          className="absolute bottom-1 left-1/2 -translate-x-1/2"
          type="button"
          disabled={editing || saving}
          onClick={() => save({ pet: { ...world.pet, play: world.pet.play + 1 } })}
        >
          <Mascot
            animal="bunny"
            pose={sky === 'night' ? 'sleepy' : 'bounce'}
            size={62}
            color="#B9A5DF"
            label={world.pet.name}
          />
        </button>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <b className="mr-auto">{world.pet.name}</b>
        <button
          className="ls-chip"
          disabled={saving}
          onClick={() => save({ pet: { ...world.pet, food: world.pet.food + 1 } })}
        >
          🥕 {en ? 'Feed' : 'Füttern'} · {world.pet.food}
        </button>
        <button
          className="ls-chip"
          disabled={saving}
          onClick={() => save({ pet: { ...world.pet, play: world.pet.play + 1 } })}
        >
          🧶 {en ? 'Play' : 'Spielen'} · {world.pet.play}
        </button>
      </div>
      <details onToggle={(e) => setEditing(e.currentTarget.open)}>
        <summary className="cursor-pointer font-bold">
          {en ? 'Decorate our room' : 'Zimmer einrichten'}
        </summary>
        <div className="space-y-3 py-3">
          <p className="text-sm">
            {en
              ? 'Choose an item and tap a spot above.'
              : 'Wähle ein Objekt und tippe oben auf seinen Platz.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(decor) as Item[]).map((id) => (
              <button
                className="ls-chip text-xl"
                key={id}
                data-active={item === id}
                onClick={() => setItem(id)}
              >
                {decor[id]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {themes.map((t) => (
              <button
                key={t}
                className="ls-chip capitalize"
                data-active={world.theme === t}
                onClick={() => save({ theme: t })}
              >
                {t === 'coffee' ? 'Cozy Coffee' : t}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) void save({ pet: { ...world.pet, name: name.trim() } });
            }}
          >
            <input
              className="ls-input min-w-0"
              maxLength={28}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button className="ls-btn-soft">{en ? 'Name' : 'Benennen'}</button>
          </form>
          <Background field="wall" />
          <button
            className="ls-chip"
            onClick={() => save({ theme: undefined, furniture: {}, wall: undefined })}
          >
            {en ? 'Reset room' : 'Zimmer zurücksetzen'}
          </button>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer font-bold">
          {en ? 'Our garden' : 'Unser Garten'} · {growth} ✦
        </summary>
        <div className="mt-2 rounded-2xl bg-[var(--mint)] p-4 text-2xl">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i}>
              {growth >= i * 3 + 9 ? '🌻' : growth >= i * 3 + 3 ? '🌷' : growth >= i * 3 ? '🌱' : '· '}
            </span>
          ))}
        </div>
        <p className="text-sm">
          {en
            ? 'Stars, food and play grow your garden.'
            : 'Sterne, Füttern und Spielen lassen euren Garten wachsen.'}
        </p>
      </details>
    </div>
  );
}
export function Background({ field }: { field: 'wall' | 'chatWall' }) {
  const { save, en, world, pushToast } = useWorld();
  return (
    <label className="block text-sm font-bold">
      {en ? 'Background photo' : 'Hintergrundfoto'}
      <input
        type="file"
        accept="image/*"
        className="ls-photo-input w-full"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const img = await compressImageForUpload(file);
            const result = await uploadPrivateImage(img.blob, 'memory', img.filename);
            await save({ [field]: result.attachment.id });
          } catch {
            pushToast(en ? 'Upload failed' : 'Upload fehlgeschlagen', 'error');
          }
        }}
      />
      {world[field] && (
        <button type="button" className="ls-chip" onClick={() => save({ [field]: undefined })}>
          {en ? 'Remove' : 'Entfernen'}
        </button>
      )}
    </label>
  );
}
export function Gestures() {
  const { en, data, pushToast } = useWorld();
  const { socketConnected } = useUiStore();
  const [note, setNote] = useState('');
  function send(kind: Signal) {
    if (socketConnected) getSocket().emit('pair:send', kind);
    else pushToast(en ? 'Offline' : 'Offline', 'error');
  }
  async function ritual(morning: boolean) {
    const text = morning ? (en ? 'Good morning ☀' : 'Guten Morgen ☀') : en ? 'Good night ☾' : 'Gute Nacht ☾';
    try {
      await apiFetch('/api/hearts', {
        method: 'POST',
        body: JSON.stringify({ note: (text + ' ' + note).trim() }),
      });
      setNote('');
      pushToast('♥', 'success');
    } catch {
      pushToast(en ? 'Could not send' : 'Senden fehlgeschlagen', 'error');
    }
  }
  return (
    <div className="space-y-3 mt-4">
      <div className="flex flex-wrap gap-2">
        <button
          className="ls-chip touch-none select-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            send('hug');
          }}
          onPointerUp={() => send('release')}
          onPointerCancel={() => send('release')}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              send('hug');
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') send('release');
          }}
        >
          🫂 {en ? 'Hold to hug' : 'Umarmen · halten'}
        </button>
        <button className="ls-chip" onClick={() => send('pulse')}>
          💓 {en ? 'Heartbeat' : 'Herzschlag'}
        </button>
        <button className="ls-chip" onClick={() => send('miss')}>
          💌 {en ? 'I miss you' : 'Ich vermisse dich'}
        </button>
      </div>
      <details>
        <summary className="cursor-pointer font-bold">
          {en ? 'Morning & night' : 'Morgen- und Abendgruß'}
        </summary>
        <input
          className="ls-input my-2"
          value={note}
          maxLength={60}
          placeholder={data.partner?.displayName}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <button className="ls-chip" onClick={() => ritual(true)}>
            ☀ {en ? 'Good morning' : 'Guten Morgen'}
          </button>
          <button className="ls-chip" onClick={() => ritual(false)}>
            ☾ {en ? 'Good night' : 'Gute Nacht'}
          </button>
        </div>
      </details>
    </div>
  );
}
