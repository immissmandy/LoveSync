import { useState } from 'react';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import atlas from 'world-atlas/land-110m.json';
import cities from '../lib/cities.json';
import { useWorld } from '../lib/world.js';
import { useDates } from './PlansView.js';
import { dateKeyInTimezone } from '@lovesync/shared';

const topology = atlas as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(topology, topology.objects.land)
  .features.flatMap(({ geometry: g }) =>
    g.type === 'MultiPolygon' ? g.coordinates.flat() : g.type === 'Polygon' ? g.coordinates : [],
  )
  .map(
    (ring) =>
      'M' + ring.map(([x = 0, y = 0]) => (180 + x).toFixed(1) + ',' + (90 - y).toFixed(1)).join('L') + 'Z',
  )
  .join('');
const cityList: Record<string, number[]> = cities;
function Distance() {
  const { world, data, en, save } = useWorld();
  const own = world.cities[data.me.id] ?? '',
    other = world.cities[data.partner?.id ?? ''] ?? '';
  const a = cityList[own],
    b = cityList[other];
  const rad = Math.PI / 180;
  const km =
    a && b
      ? Math.round(
          6371 *
            Math.acos(
              Math.min(
                1,
                Math.max(
                  -1,
                  Math.sin(a[0]! * rad) * Math.sin(b[0]! * rad) +
                    Math.cos(a[0]! * rad) * Math.cos(b[0]! * rad) * Math.cos((a[1]! - b[1]!) * rad),
                ),
              ),
            ),
        )
      : null;
  return (
    <section className="ls-card p-4 space-y-3">
      <h2>{en ? 'Between us' : 'Zwischen uns'}</h2>
      <select
        aria-label={en ? 'Share city' : 'Stadt teilen'}
        className="ls-input"
        value={own}
        onChange={(e) => save({ cities: { ...world.cities, [data.me.id]: e.target.value } })}
      >
        <option value="">{en ? 'No city shared' : 'Keine Stadt teilen'}</option>
        {Object.keys(cities).map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      <svg viewBox="0 0 360 180" className="w-full bg-[var(--lavender)] rounded-2xl">
        <path d={land} fill="var(--surface)" fillRule="evenodd" />
        {a && b && (
          <line
            x1={180 + a[1]!}
            y1={90 - a[0]!}
            x2={180 + b[1]!}
            y2={90 - b[0]!}
            stroke="var(--primary)"
            strokeDasharray="3 2"
          />
        )}
        {[a, b].map(
          (p, i) =>
            p && <circle key={i} cx={180 + p[1]!} cy={90 - p[0]!} r={3} fill="var(--primary-strong)" />,
        )}
      </svg>
      <b>
        {[own, other].filter(Boolean).join(' ↔ ')} {km !== null && ' · ' + km + ' km'}
      </b>
    </section>
  );
}
export function Journal() {
  const { en, data, world, save, info, saving } = useWorld();
  const dates = useDates(data);
  const key = (value: string) => dateKeyInTimezone(new Date(value), data.room.settings.timezone);
  const today = key(new Date().toISOString());
  const [month, setMonth] = useState(today.slice(0, 7));
  const events = [
    ...world.events,
    ...dates.flatMap((d) =>
      d.scheduledFor ? [{ id: d.id, name: d.title, date: key(d.scheduledFor), annual: false }] : [],
    ),
  ];
  const start = data.room.settings.relationshipStart;
  if (start)
    events.push({
      id: 'anniversary',
      name: en ? 'Anniversary' : 'Jahrestag',
      date: key(start),
      annual: true,
    });
  if (data.room.reunion)
    events.push({
      id: 'reunion',
      name: en ? 'Reunion' : 'Wiedersehen',
      date: key(data.room.reunion.targetDate),
      annual: false,
    });
  const visible = events
    .filter((e) =>
      e.annual
        ? e.date.slice(5, 7) === month.slice(5) && e.date.slice(0, 4) <= month.slice(0, 4)
        : e.date.startsWith(month),
    )
    .sort((a, b) => a.date.slice(-2).localeCompare(b.date.slice(-2)));
  const memories = info?.photos.filter((m) => key(m.occurredAt).startsWith(month)) ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl">{en ? 'Our year' : 'Unser Jahr'}</h1>
      <div className="ls-card grid grid-cols-3 text-center p-4">
        {[
          [info?.messages, en ? 'Messages' : 'Nachrichten'],
          [info?.hearts, en ? 'Hearts' : 'Herzen'],
          [info?.stars, en ? 'Stars' : 'Sterne'],
        ].map(([n, label]) => (
          <div key={label} className="text-xs">
            <strong className="block text-2xl text-[var(--primary)]">{n ?? '–'}</strong>
            {label}
          </div>
        ))}
      </div>
      <section className="ls-card space-y-3 p-4">
        <h2>{en ? 'Shared calendar' : 'Gemeinsamer Kalender'}</h2>
        <input
          aria-label={en ? 'Month' : 'Monat'}
          className="ls-input"
          type="month"
          value={month}
          onChange={(e) => {
            if (e.target.value) setMonth(e.target.value);
          }}
        />
        {visible.map((e) => (
          <div key={e.id} className="flex items-center gap-3">
            <b className="text-xl">{e.date.slice(-2)}</b>
            <span className="flex-1 break-words">
              {e.name} {e.annual && '↻'}
            </span>
            {world.events.some((event) => event.id === e.id) && (
              <button
                className="ls-chip"
                onClick={() => save({ events: world.events.filter((x) => x.id !== e.id) })}
              >
                ×
              </button>
            )}
          </div>
        ))}
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              fields = new FormData(form),
              date = String(fields.get('date'));
            if (
              await save({
                events: [
                  ...world.events,
                  {
                    id: crypto.randomUUID(),
                    date,
                    name: String(fields.get('title')),
                    annual: fields.has('annual'),
                  },
                ],
              })
            ) {
              form.reset();
              setMonth(date.slice(0, 7));
            }
          }}
        >
          <input
            className="ls-input"
            required
            name="title"
            placeholder={en ? 'Birthday, date…' : 'Geburtstag, Date …'}
            maxLength={80}
          />
          <input className="ls-input" required type="date" name="date" defaultValue={today} />
          <label className="block">
            <input type="checkbox" name="annual" /> {en ? 'Every year' : 'Jährlich'}
          </label>
          <button className="ls-btn-soft" disabled={saving}>
            {en ? 'Add event' : 'Termin hinzufügen'}
          </button>
        </form>
      </section>
      <section className="ls-card p-4 space-y-3">
        <h2 className="font-hand text-2xl">
          {en ? 'Our month' : 'Unser Monatsrückblick'} · {month}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {memories.map((m, i) => (
            <figure
              key={m.id}
              className={
                'rounded-2xl p-3 break-words ' +
                (i % 3 === 0 ? 'col-span-2 bg-[var(--lavender)]' : 'bg-[var(--bg)]')
              }
            >
              {m.attachment?.mimeType.startsWith('image/') && (
                <img
                  loading="lazy"
                  className="w-full rounded-xl object-cover max-h-60"
                  src={m.attachment.url}
                  alt=""
                />
              )}
              <figcaption className="font-bold mt-1">{m.title}</figcaption>
              <time className="text-xs">{key(m.occurredAt)}</time>
            </figure>
          ))}
        </div>
        {!memories.length && <p>{en ? 'No entries yet' : 'Noch keine Einträge'}</p>}
      </section>
      <Distance />
    </div>
  );
}
