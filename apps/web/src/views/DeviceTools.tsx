import { useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api.js';
import { useWorld } from '../lib/world.js';
import { useUiStore } from '../lib/store.js';

const lockKey = 'ls-local-passkey';
function random() {
  return crypto.getRandomValues(new Uint8Array(32));
}
function bytes(encoded: string) {
  return Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
}
async function check(id: string) {
  const result = (await navigator.credentials.get({
    publicKey: {
      challenge: random(),
      userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: bytes(id) }],
    },
  })) as PublicKeyCredential | null;
  if (!result || btoa(String.fromCharCode(...new Uint8Array(result.rawId))) !== id) throw Error('Cancelled');
}
export function ScreenLock({ children }: { children: ReactNode }) {
  const en = useUiStore((s) => s.language === 'en');
  const [locked, setLocked] = useState(() => !!localStorage.getItem(lockKey));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const lock = () => {
      if (document.hidden && localStorage.getItem(lockKey)) setLocked(true);
    };
    document.addEventListener('visibilitychange', lock);
    return () => document.removeEventListener('visibilitychange', lock);
  }, []);
  if (!locked) return children;
  return (
    <main className="grid min-h-dvh place-content-center text-center gap-5 p-6">
      <h1>LoveSync</h1>
      <button
        className="ls-btn-primary"
        onClick={async () => {
          try {
            await check(localStorage.getItem(lockKey)!);
            setLocked(false);
          } catch {
            setFailed(true);
          }
        }}
      >
        {en ? 'Unlock' : 'Entsperren'}
      </button>
      {failed && <p>{en ? 'Unlock failed. Try again.' : 'Entsperren fehlgeschlagen. Versuche es erneut.'}</p>}
    </main>
  );
}
interface Devices {
  key: string | null;
  devices: { id: string; current: boolean; userAgent: string; lastUsedAt: string; subscribed: boolean }[];
  files: { id: string; purpose: string; sizeBytes: number; _count: Record<string, number> }[];
}
export function DeviceTools() {
  const { data, en, pushToast, world } = useWorld();
  const [locked, setLocked] = useState(!!localStorage.getItem(lockKey));
  const { data: info, refetch } = useQuery({
    queryKey: ['devices', data.me.id],
    queryFn: () => apiFetch<Devices>('/api/devices'),
  });
  const current = info?.devices.find((d) => d.current);
  const [busy, setBusy] = useState(false);
  async function perform(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
      await refetch();
      pushToast('✓', 'success');
    } catch {
      pushToast(en ? 'Unavailable or cancelled' : 'Nicht verfügbar oder abgebrochen', 'error');
    } finally {
      setBusy(false);
    }
  }
  async function toggleLock() {
    if (locked) {
      await check(localStorage.getItem(lockKey)!);
      localStorage.removeItem(lockKey);
    } else {
      const credential = (await navigator.credentials.create({
        publicKey: {
          rp: { name: 'LoveSync' },
          user: { id: random(), name: data.me.displayName, displayName: data.me.displayName },
          challenge: random(),
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },
            { alg: -257, type: 'public-key' },
          ],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        },
      })) as PublicKeyCredential | null;
      if (!credential) return;
      const id = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
      await check(id);
      localStorage.setItem(lockKey, id);
    }
    setLocked(!locked);
  }
  async function togglePush() {
    if (!info?.key || !('PushManager' in window)) throw Error();
    if (!current?.subscribed && (await Notification.requestPermission()) !== 'granted') throw Error();
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!current?.subscribed && !sub)
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: bytes(info.key.replace(/-/g, '+').replace(/_/g, '/')),
      });
    await apiFetch('/api/push', {
      method: 'PUT',
      body: JSON.stringify({ subscription: current?.subscribed ? null : sub }),
    });
    if (current?.subscribed) await sub?.unsubscribe();
  }
  const protectedIds = [world.wall, world.chatWall, ...world.stickers];
  const unused =
    info?.files.filter((f) => !protectedIds.includes(f.id) && Object.values(f._count).every((n) => !n)) ?? [];
  return (
    <details className="ls-card p-4">
      <summary className="font-bold cursor-pointer">
        {en ? 'Devices & privacy' : 'Geräte & Datenschutz'}
      </summary>
      <div className="mt-4 space-y-3">
        <button className="ls-btn-secondary w-full" disabled={busy} onClick={() => perform(toggleLock)}>
          {en ? 'Local screen lock' : 'Lokale Bildschirmsperre'} · {locked ? '✓' : '–'}
        </button>
        <button
          className="ls-btn-secondary w-full"
          disabled={busy || !info?.key}
          onClick={() => perform(togglePush)}
        >
          Push · {current?.subscribed ? (en ? 'Disable' : 'Deaktivieren') : en ? 'Enable' : 'Aktivieren'}
        </button>
        {info?.devices.map((d) => (
          <div key={d.id} className="text-sm break-words">
            <b>
              {d.current ? (en ? 'This device' : 'Dieses Gerät') : new Date(d.lastUsedAt).toLocaleString()}
            </b>
            <p>{d.userAgent}</p>
            {!d.current && (
              <button
                className="ls-chip"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await apiFetch('/api/devices/' + d.id, { method: 'DELETE' });
                  })
                }
              >
                {en ? 'Sign out' : 'Abmelden'}
              </button>
            )}
          </div>
        ))}
        <h3>
          {en ? 'My uploads' : 'Meine Uploads'} ·{' '}
          {((info?.files.reduce((sum, f) => sum + f.sizeBytes, 0) ?? 0) / 1048576).toFixed(2)} MB
        </h3>
        <button
          className="ls-btn-soft"
          disabled={busy || !unused.length}
          onClick={() =>
            perform(async () => {
              for (const f of unused) await apiFetch('/api/unused/' + f.id, { method: 'DELETE' });
            })
          }
        >
          {en ? 'Delete unused files' : 'Ungenutzte Dateien löschen'} ({unused.length})
        </button>
      </div>
    </details>
  );
}
