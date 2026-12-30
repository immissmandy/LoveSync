import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { BootstrapDTO, DateIdeaDTO, Plan } from '@lovesync/shared';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function useDates(data: BootstrapDTO) {
  const query = useQuery({
    queryKey: ['planned-dates', data.room.id],
    queryFn: () => apiFetch<{ dates: DateIdeaDTO[] }>('/api/dates'),
    refetchInterval: 60000,
  });
  const refresh = query.refetch;
  useEffect(() => {
    const socket = getSocket();
    const reload = () => void refresh();
    socket.on('date:updated', reload);
    socket.on('date:deleted', reload);
    return () => {
      socket.off('date:updated', reload);
      socket.off('date:deleted', reload);
    };
  }, [refresh]);
  return query.data?.dates ?? [];
}

export function PlansView({ data, onBack }: { data: BootstrapDTO; onBack: () => void }) {
  const { language, pushToast, setTogetherView } = useUiStore();
  const en = language === 'en';
  const dates = useDates(data);
  const {
    data: plans = [],
    refetch,
    isError,
  } = useQuery({
    queryKey: ['plans', data.room.id],
    queryFn: () => apiFetch<Plan[]>('/api/plans'),
    refetchInterval: 30000,
  });
  const [busy, setBusy] = useState(false);
  const [idea, setIdea] = useState('');
  useEffect(() => {
    const socket = getSocket();
    const reload = () => void refetch();
    socket.on('plans:updated', reload);
    return () => {
      socket.off('plans:updated', reload);
    };
  }, [refetch]);
  async function save(body: object, form?: HTMLFormElement, path = '/api/plans') {
    setBusy(true);
    try {
      await apiFetch(path, { method: path === '/api/plans' ? 'POST' : 'PATCH', body: JSON.stringify(body) });
      form?.reset();
      await refetch();
      if (path !== '/api/plans') setTogetherView('dates');
    } catch {
      pushToast(
        en
          ? 'Could not save. Check the times and try again.'
          : 'Speichern fehlgeschlagen. Prüfe die Zeiten und versuche es erneut.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  }
  const slots = plans.filter((p) => p.kind === 'slot');
  const mine = slots.filter((p) => p.author === data.me.id);
  const shared = mine
    .flatMap((a) =>
      slots
        .filter((p) => p.author !== data.me.id)
        .map((b) => ({
          start: Math.max(Date.parse(a.start), Date.parse(b.start)),
          end: Math.min(Date.parse(a.end), Date.parse(b.end)),
        })),
    )
    .filter((p) => p.start < p.end && p.end > Date.now())
    .sort((a, b) => a.start - b.start);
  const intervals: typeof shared = [];
  for (const slot of shared) {
    const last = intervals.at(-1);
    if (last && slot.start <= last.end) last.end = Math.max(last.end, slot.end);
    else intervals.push(slot);
  }
  function range(start: number, end: number, timeZone: string) {
    return new Intl.DateTimeFormat(language, {
      timeZone,
      dateStyle: 'short',
      timeStyle: 'short',
    }).formatRange(new Date(start), new Date(end));
  }
  const remove = (id: string) => (
    <button
      disabled={busy}
      className="ls-btn-secondary"
      aria-label={en ? 'Remove' : 'Entfernen'}
      onClick={() => save({ kind: 'remove', id })}
    >
      ×
    </button>
  );
  return (
    <div className="space-y-4">
      <SubpageHeader
        title={en ? 'Time for us' : 'Zeit für uns'}
        onBack={onBack}
        backLabel={en ? 'Back' : 'Zurück'}
      />
      {isError && <p role="alert">{en ? 'Could not load plans' : 'Pläne konnten nicht geladen werden'}</p>}
      <section className="ls-card p-4 space-y-3">
        <h2 className="font-bold">{en ? 'Free together' : 'Gemeinsam frei'}</h2>
        {!intervals.length ? (
          <p>
            {en
              ? 'Add your free time to find a match.'
              : 'Tragt beide eure freien Zeiten ein, um ein Zeitfenster zu finden.'}
          </p>
        ) : (
          <>
            <select
              aria-label={en ? 'Date idea' : 'Date-Idee'}
              className="ls-input"
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
            >
              <option value="">{en ? 'Choose a date idea' : 'Date-Idee auswählen'}</option>
              {dates.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            {intervals.map((i) => (
              <div key={i.start} className="rounded-2xl bg-[var(--mint)] p-3 space-y-2">
                {[data.me, data.partner].map(
                  (person) =>
                    person && (
                      <p key={person.id}>
                        <b>{person.displayName}</b>{' '}
                        {range(i.start, i.end, person.timezone || data.room.settings.timezone)}
                      </p>
                    ),
                )}
                <button
                  className="ls-btn-primary"
                  disabled={busy || !idea}
                  onClick={() =>
                    save(
                      { scheduledFor: new Date(Math.max(i.start, Date.now())).toISOString() },
                      undefined,
                      '/api/dates/' + idea,
                    )
                  }
                >
                  {en ? 'Plan at start of slot' : 'Zum Beginn einplanen'}
                </button>
              </div>
            ))}
          </>
        )}
        <button className="ls-btn-soft" onClick={() => setTogetherView('dates')}>
          {en ? 'Manage date ideas' : 'Date-Ideen verwalten'} →
        </button>
      </section>
      <form
        className="ls-card space-y-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const fields = new FormData(form);
          const start = new Date(String(fields.get('start'))),
            end = new Date(String(fields.get('end')));
          if (!(end > start) || end.getTime() <= Date.now()) {
            pushToast(en ? 'Choose a later end time' : 'Wähle ein späteres Ende', 'error');
            return;
          }
          void save({ kind: 'slot', start: start.toISOString(), end: end.toISOString() }, form);
        }}
      >
        <h2 className="font-bold">
          {en ? 'I’m free' : 'Ich habe Zeit'} · {Intl.DateTimeFormat().resolvedOptions().timeZone}
        </h2>
        <label className="block">
          {en ? 'From' : 'Von'}
          <input className="ls-input" name="start" type="datetime-local" required />
        </label>
        <label className="block">
          {en ? 'Until' : 'Bis'}
          <input className="ls-input" name="end" type="datetime-local" required />
        </label>
        <button disabled={busy} className="ls-btn-primary">
          {en ? 'Share time' : 'Zeit teilen'}
        </button>
      </form>
      {slots.map((s) => (
        <div key={s.id} className="flex items-center justify-between gap-2">
          <p>
            <b>{s.author === data.me.id ? data.me.displayName : data.partner?.displayName}</b>{' '}
            {range(Date.parse(s.start), Date.parse(s.end), Intl.DateTimeFormat().resolvedOptions().timeZone)}
          </p>
          {s.author === data.me.id && remove(s.id)}
        </div>
      ))}
      <section className="ls-card space-y-3 p-4">
        <h2 className="font-hand text-2xl">{en ? 'Our wish list' : 'Unsere Wunschliste'}</h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save({ kind: 'wish', title: new FormData(e.currentTarget).get('title') }, e.currentTarget);
          }}
        >
          <input
            required
            maxLength={80}
            name="title"
            className="ls-input min-w-0"
            placeholder={en ? 'Breakfast together…' : 'Zusammen frühstücken …'}
          />
          <button
            className="ls-btn-primary"
            disabled={busy}
            aria-label={en ? 'Add wish' : 'Wunsch hinzufügen'}
          >
            +
          </button>
        </form>
        {plans
          .filter((p) => p.kind === 'wish')
          .map((w) => (
            <div key={w.id} className="space-y-2 border-t border-[var(--border)] pt-3">
              <p className="break-words">{w.title}</p>
              <div className="flex gap-2">
                <button
                  className="ls-btn-soft"
                  disabled={busy}
                  onClick={() => save({ kind: 'complete', id: w.id })}
                >
                  ✓ {en ? 'Done · Add to album' : 'Erfüllt · Ins Album'}
                </button>
                {remove(w.id)}
              </div>
            </div>
          ))}
      </section>
    </div>
  );
}
