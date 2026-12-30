import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  worldSchema,
  type World,
  type Signal,
  type AttachmentDTO,
  type BootstrapDTO,
  type MemoryDTO,
  type MessageDTO,
} from '@lovesync/shared';
import { apiFetch } from './api.js';
import { getSocket } from './socket.js';
import { useUiStore } from './store.js';

type Snapshot = { revision: number; world: World };
type Collection = {
  messages: number;
  stars: number;
  hearts: number;
  photos: MemoryDTO[];
  media: AttachmentDTO[];
  pinned: MessageDTO[];
  pending: { id: string; text: string; due: string }[];
};
const initial = worldSchema.parse({});
const context = createContext<ReturnType<typeof useRoomState> | null>(null);
export function useWorld() {
  return useContext(context)!;
}
function useRoomState(data: BootstrapDTO) {
  const qc = useQueryClient();
  const { language, pushToast, reducedMotion } = useUiStore();
  const en = language === 'en';
  const key = ['world', data.room.id];
  const infoKey = ['collection', data.room.id, data.me.id];
  const query = useQuery({ queryKey: key, queryFn: () => apiFetch<Snapshot>('/api/world') });
  const collection = useQuery({ queryKey: infoKey, queryFn: () => apiFetch<Collection>('/api/collection') });
  const [signal, setSignal] = useState<Signal>();
  const [saving, setSaving] = useState(false);
  const world = query.data?.world ?? initial;
  const refresh = () => qc.invalidateQueries({ queryKey: infoKey });
  async function save(change: Partial<World>) {
    if (!query.data || saving) return false;
    setSaving(true);
    try {
      const updated = await apiFetch<Snapshot>('/api/world', {
        method: 'PUT',
        body: JSON.stringify({ world: { ...world, ...change }, revision: query.data.revision }),
      });
      qc.setQueryData<Snapshot>(key, (current) =>
        current && current.revision >= updated.revision ? current : updated,
      );
      return true;
    } catch {
      await query.refetch();
      pushToast(en ? 'Please try again.' : 'Bitte erneut versuchen.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    const socket = getSocket();
    let timeout: number | undefined;
    const update = (next: Snapshot) =>
      qc.setQueryData<Snapshot>(key, (current) =>
        current && current.revision >= next.revision ? current : next,
      );
    let reloadTimer: number | undefined;
    const reload = () => {
      if (reloadTimer !== undefined) return;
      reloadTimer = window.setTimeout(() => {
        reloadTimer = undefined;
        void refresh();
      }, 750);
    };
    const connected = () => {
      void qc.invalidateQueries({ queryKey: key });
      reload();
    };
    const receive = ({ kind }: { kind: Signal; at: number }) => {
      window.clearTimeout(timeout);
      setSignal(kind === 'release' ? undefined : kind);
      if (!reducedMotion && kind !== 'release')
        navigator.vibrate?.(kind === 'pulse' ? [80, 100, 60, 650, 80, 100, 60] : 50);
      timeout = window.setTimeout(() => setSignal(undefined), kind === 'hug' ? 15000 : 3800);
    };
    socket.on('pair:signal', receive);
    socket.on('world:changed', update);
    socket.on('connect', connected);
    const events = [
      'message:new',
      'message:updated',
      'message:deleted',
      'memory:created',
      'memory:deleted',
      'star:earned',
      'heart:received',
    ] as const;
    for (const event of events) socket.on(event, reload);
    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(reloadTimer);
      socket.off('pair:signal', receive);
      socket.off('world:changed', update);
      socket.off('connect', connected);
      for (const event of events) socket.off(event, reload);
    };
  }, [data.me.id, reducedMotion]);
  useEffect(() => {
    void refresh();
  }, [world.pins.join(',')]);
  return { data, en, world, save, saving, signal, info: collection.data, refresh, pushToast };
}
export function WorldProvider({ data, children }: { data: BootstrapDTO; children: ReactNode }) {
  const state = useRoomState(data);
  const { en, signal, world } = state;
  return (
    <context.Provider value={state}>
      <div data-palette={world.theme}>
        {children}
        {signal && (
          <div role="status" className="pair-signal">
            {signal === 'hug'
              ? en
                ? 'A long hug'
                : 'Eine lange Umarmung'
              : signal === 'pulse'
                ? en
                  ? 'Our heartbeat'
                  : 'Unser Herzschlag'
                : en
                  ? 'I miss you'
                  : 'Ich vermisse dich'}{' '}
            <span>♥</span>
          </div>
        )}
      </div>
    </context.Provider>
  );
}
