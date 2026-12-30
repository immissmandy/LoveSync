import { useState } from 'react';
import type { Game } from '@lovesync/shared';
import { useWorld } from '../lib/world.js';
import { apiFetch } from '../lib/api.js';

type Mode = Game['mode'];
type Point = [number, number];
const prompts = {
  quiz: [
    ['Lieblingsessen', 'Traumziel', 'Lieblingsfarbe', 'Lieblingsfilm', 'Lieblingslied'],
    ['Favorite meal', 'Dream destination', 'Favorite color', 'Favorite movie', 'Favorite song'],
  ],
  either: [
    ['Strand|Berge', 'Film|Spiel', 'Sonnenaufgang|Sonnenuntergang', 'Pizza|Pasta', 'Kuscheln|Tanzen'],
    ['Beach|Mountains', 'Movie|Game', 'Sunrise|Sunset', 'Pizza|Pasta', 'Cuddle|Dance'],
  ],
  dare: [
    [
      'Was hat dich zuletzt glücklich gemacht?|Mach dein schönstes Tiergeräusch',
      'Was war dein erster Eindruck?|Male uns mit geschlossenen Augen',
      'Was vermisst du?|Schreib ein Gedicht mit vier Zeilen',
    ],
    [
      'What made you happy lately?|Imitate an animal',
      'First impression?|Draw us with your eyes closed',
      'What do you miss?|Write four lines of poetry',
    ],
  ],
  date: [
    [
      'Kocht dasselbe Rezept per Video',
      'Macht eine Foto-Safari in eurer Stadt',
      'Blindverkostung mit drei Snacks',
      'Schaut gemeinsam die Sterne an',
      'Frühstück im Schlafanzug',
      'Zeichnet euer Traumhaus',
    ],
    [
      'Cook the same recipe on video',
      'Go on a photo safari',
      'Blind taste three snacks',
      'Watch the stars together',
      'Breakfast in pajamas',
      'Draw your dream home',
    ],
  ],
};
function line(cells: string[], width: number, need: number, token: string) {
  return cells.some(
    (value, i) =>
      value === token &&
      [
        [1, 0],
        [0, 1],
        [1, 1],
        [-1, 1],
      ].some(([dx = 0, dy = 0]) => {
        for (let n = 1; n < need; n++) {
          const x = (i % width) + dx * n;
          if (x < 0 || x >= width || cells[i + n * (dx + dy * width)] !== token) return false;
        }
        return true;
      }),
  );
}
export function Playroom() {
  const { data, world, save, en, saving, info, pushToast } = useWorld();
  const me = data.me.id,
    other = data.partner?.id;
  const g = world.game;
  const [stroke, setStroke] = useState<Point[]>([]);
  const [answer, setAnswer] = useState('');
  const names: Record<Mode, string> = {
    three: 'Tic-Tac-Toe',
    four: en ? 'Four in a row' : 'Vier gewinnt',
    pairs: en ? 'Photo pairs' : 'Foto-Memory',
    quiz: en ? 'Know me?' : 'Wer kennt wen?',
    dare: en ? 'Truth or dare' : 'Wahrheit oder Pflicht',
    either: en ? 'This or that' : 'Entweder oder',
    draw: en ? 'Sketch & guess' : 'Montagsmaler',
    date: en ? 'Mystery date' : 'Überraschungs-Date',
  };
  function start(mode: Mode) {
    const photos = [
      ...new Set(
        info?.photos.flatMap((m) => (m.attachment?.mimeType.startsWith('image/') ? [m.attachment.id] : [])) ??
          [],
      ),
    ].slice(0, 6);
    const deck = [...photos, ...['🌙', '🌷', '🐾', '🍓', '☀️', '🦋'].slice(photos.length)];
    const cells =
      mode === 'pairs' ? [...deck, ...deck] : Array(mode === 'three' ? 9 : mode === 'four' ? 42 : 0).fill('');
    if (mode === 'pairs')
      for (let i = cells.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cells[i], cells[j]] = [cells[j], cells[i]];
      }
    setAnswer('');
    setStroke([]);
    void save({
      game: {
        mode,
        cells,
        turn: g?.mode === mode && other ? (g.turn === me ? other : me) : me,
        score: g?.mode === mode ? g.score : {},
        answers: {},
        face: [],
        winner: '',
        round: g?.mode === mode ? g.round + 1 : Math.floor(Math.random() * 60),
        lines: [],
      },
    });
  }
  const mine = g?.turn === me;
  const send = (patch: Partial<Game>) => g && save({ game: { ...g, ...patch } });
  function move(index: number) {
    if (!g || !mine || g.winner || !other || saving) return;
    const cells = [...g.cells];
    if (g.mode === 'pairs') {
      if (!cells[index] || (g.face.length === 1 && g.face[0] === index)) return;
      if (g.face.length !== 1) return send({ face: [index] });
      const first = g.face[0]!;
      if (cells[first] !== cells[index]) return send({ turn: other, face: [first, index] });
      cells[first] = cells[index] = '';
      const score = { ...g.score, [me]: (g.score[me] ?? 0) + 1 };
      return send({ cells, score, face: [], winner: cells.every((v) => !v) ? 'done' : '' });
    }
    const four = g.mode === 'four';
    if (four) {
      index = (index % 7) + 35;
      while (index >= 0 && cells[index]) index -= 7;
    }
    if (index < 0 || cells[index]) return;
    cells[index] = me;
    void send({
      cells,
      turn: other,
      winner: line(cells, four ? 7 : 3, four ? 4 : 3, me) ? me : cells.every(Boolean) ? 'draw' : '',
    });
  }
  const choices =
    g && ['quiz', 'either', 'dare', 'date'].includes(g.mode)
      ? prompts[g.mode as keyof typeof prompts][en ? 1 : 0]!
      : null;
  const prompt = choices && g ? choices[g.round % choices.length]!.split('|') : [];
  const who = (id: string) => (id === me ? data.me.displayName : data.partner?.displayName);
  const both = g && other && g.answers[me] && g.answers[other];
  function respond(value: string) {
    if (!g || !value.trim()) return;
    const answers = { ...g.answers, [me]: value.trim() };
    const score = { ...g.score };
    if (g.mode === 'quiz' && other && answers[other]?.toLowerCase() === value.trim().toLowerCase()) {
      const guesser = mine ? other : me;
      score[guesser] = (score[guesser] ?? 0) + 1;
    }
    void send({ answers, score });
    setAnswer('');
  }
  function point(e: React.PointerEvent<SVGSVGElement>): Point {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.round(Math.max(0, Math.min(100, v * 100)));
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
  }
  return (
    <details className="ls-card p-4">
      <summary className="font-bold cursor-pointer">
        {en ? 'Games for two' : 'Spiele für zwei'} {g ? '· ' + names[g.mode] : ''}
      </summary>
      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(names) as Mode[]).map((mode) => (
            <button
              key={mode}
              className="ls-chip"
              disabled={saving || mode === g?.mode}
              data-active={mode === g?.mode}
              onClick={() => start(mode)}
            >
              {names[mode]}
            </button>
          ))}
        </div>
        {g && (
          <>
            <h3>{names[g.mode]}</h3>
            {['three', 'four', 'pairs'].includes(g.mode) && (
              <>
                <p>
                  {!other
                    ? en
                      ? 'Waiting for partner'
                      : 'Warte auf dein Gegenüber'
                    : g.winner
                      ? g.winner === 'done'
                        ? '✓'
                        : g.winner === 'draw'
                          ? en
                            ? 'Draw'
                            : 'Unentschieden'
                          : '🏆 ' + who(g.winner)
                      : who(g.turn) + (en ? ' to play' : ' ist dran')}
                </p>
                <div
                  className="grid gap-1"
                  style={{
                    gridTemplateColumns:
                      'repeat(' + (g.mode === 'three' ? 3 : g.mode === 'four' ? 7 : 4) + ',minmax(0,1fr))',
                  }}
                >
                  {g.cells.map((cell, i) => (
                    <button
                      key={i}
                      aria-label={String(i + 1)}
                      disabled={!mine || saving || !!g.winner}
                      className="aspect-square rounded-xl bg-[var(--lavender)] text-xl font-bold overflow-hidden"
                      onClick={() => move(i)}
                    >
                      {g.mode === 'pairs' ? (
                        !cell ? (
                          '✓'
                        ) : !g.face.includes(i) ? (
                          '✦'
                        ) : cell.length > 10 ? (
                          <img
                            src={'/api/attachments/' + cell}
                            className="w-full h-full object-cover"
                            alt=""
                          />
                        ) : (
                          cell
                        )
                      ) : cell ? (
                        cell === me ? (
                          '♥'
                        ) : (
                          '★'
                        )
                      ) : (
                        ''
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
            {g.mode === 'date' && (
              <>
                <p>{prompt[0]}</p>
                <button
                  className="ls-btn-soft"
                  onClick={async () => {
                    try {
                      await apiFetch('/api/dates', {
                        method: 'POST',
                        body: JSON.stringify({ title: prompt[0] }),
                      });
                      pushToast('✓', 'success');
                    } catch {
                      pushToast('!', 'error');
                    }
                  }}
                >
                  {en ? 'Add date' : 'Date übernehmen'}
                </button>
              </>
            )}
            {g.mode === 'dare' && (
              <>
                <p>{who(g.turn)}</p>
                {g.answers[g.turn] ||
                  [en ? 'Truth' : 'Wahrheit', en ? 'Dare' : 'Pflicht'].map((t, i) => (
                    <button
                      disabled={!mine}
                      className="ls-chip mr-2"
                      key={t}
                      onClick={() => respond(prompt[i]!)}
                    >
                      {t}
                    </button>
                  ))}
              </>
            )}
            {g.mode === 'draw' && (
              <>
                <p>
                  {who(g.turn)} {en ? 'draws, the other guesses' : 'zeichnet, die andere Person rät'}
                </p>
                <svg
                  viewBox="0 0 100 100"
                  className="mx-auto max-w-xs w-full aspect-square bg-white rounded-xl touch-none"
                  onPointerDown={(e) => {
                    if (mine && !saving) {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setStroke([point(e)]);
                    }
                  }}
                  onPointerMove={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId) && stroke.length < 300)
                      setStroke([...stroke, point(e)]);
                  }}
                  onPointerCancel={() => setStroke([])}
                  onPointerUp={() => {
                    if (stroke.length) {
                      void send({ lines: [...g.lines, stroke].slice(-60) });
                      setStroke([]);
                    }
                  }}
                >
                  {[...g.lines, stroke].map((l, i) => (
                    <polyline
                      key={i}
                      fill="none"
                      stroke="#813658"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                      points={l.join(' ')}
                    />
                  ))}
                </svg>
                {!mine && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      respond(answer);
                    }}
                  >
                    <input
                      className="ls-input"
                      placeholder={en ? 'Guess' : 'Dein Tipp'}
                      maxLength={120}
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                    />
                    <button className="ls-btn-soft">{en ? 'Guess' : 'Raten'}</button>
                  </form>
                )}
                {g.answers[mine ? (other ?? '') : me]}{' '}
                {mine && other && g.answers[other] && (
                  <button className="ls-chip" onClick={() => send({ winner: other })}>
                    ✓ {en ? 'Correct' : 'Richtig'}
                  </button>
                )}
                {g.winner && '🎉'}
              </>
            )}
            {['quiz', 'either'].includes(g.mode) &&
              (both ? (
                <div>
                  {[me, other!].map((id) => (
                    <p key={id}>
                      {who(id)} · {g.answers[id]}
                    </p>
                  ))}
                </div>
              ) : g.answers[me] ? (
                <p>{en ? 'Waiting…' : 'Warte auf Antwort …'}</p>
              ) : g.mode === 'either' ? (
                prompt.map((t) => (
                  <button key={t} className="ls-chip mr-2" onClick={() => respond(t)}>
                    {t}
                  </button>
                ))
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    respond(answer);
                  }}
                >
                  <label>
                    {who(g.turn)} · {prompt[0]}
                    <input
                      maxLength={120}
                      required
                      className="ls-input"
                      value={answer}
                      onChange={(e) => setAnswer(e.target.value)}
                    />
                  </label>
                  <button className="ls-btn-soft">
                    {mine ? (en ? 'Answer' : 'Antworten') : en ? 'Guess' : 'Raten'}
                  </button>
                </form>
              ))}
            {['quiz', 'pairs'].includes(g.mode) && (
              <p>
                {data.me.displayName} {g.score[me] ?? 0} · {data.partner?.displayName}{' '}
                {g.score[other ?? ''] ?? 0}
              </p>
            )}
            <button className="ls-btn-secondary" disabled={saving} onClick={() => start(g.mode)}>
              {en ? 'Next round' : 'Neue Runde'}
            </button>
          </>
        )}
      </div>
    </details>
  );
}
