import {useState} from 'react';
import {useUiStore} from '../lib/store.js';
import { useQuery } from '@tanstack/react-query';
import type { BootstrapDTO, DailyQuestionStateDTO } from '@lovesync/shared';
import {
  DailyQuestionSpotArt,
  DateIdeasSpotArt,
  DrawingSpotArt,
  EveningRitualSpotArt,
  HighFiveSpotArt,
  LiveTouchSpotArt,
  OpenWhenSpotArt,
  PuzzleSpotArt,
  StarJarSpotArt,
  TimeCapsuleSpotArt,
} from '../art/ActivityArt.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import type { TogetherSubRoute } from '../lib/store.js';

export function TogetherHubView({
  data,
  dict,
  onSelect,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onSelect: (view: TogetherSubRoute) => void;
}) {
  const en=useUiStore(state=>state.language)==='en';
  const labels:Record<Exclude<TogetherSubRoute,'hub'>,string>={
    plans:en?'Free time & wishes':'Freie Zeit & Wünsche',touch:dict.together.liveTouch,draw:dict.together.drawing,highfive:dict.together.highFive,puzzle:dict.together.puzzle,question:dict.together.question,ritual:dict.together.ritual,dates:dict.together.dates,openwhen:dict.together.openWhen,capsules:dict.together.capsules,stars:dict.together.stars
  };
  type Activity=keyof typeof labels;
  const key='lovesync.favorites.'+data.me.id;
  const [pins,setPins]=useState<Activity[]>(()=> (localStorage.getItem(key)??'').split(',').filter((id):id is Activity=>Object.hasOwn(labels,id)).slice(0,2));
  function pin(id:Activity){
    const next=pins.includes(id)?pins.filter(p=>p!==id):[...pins,id].slice(-2);
    localStorage.setItem(key,next.join(','));
    setPins(next);
  }
  const qQuery = useQuery({
    queryKey: ['daily-question'],
    queryFn: () => apiFetch<{ question: DailyQuestionStateDTO }>('/api/daily-question'),
  });
  const q = qQuery.data?.question;
  const partnerOnline = Boolean(data.partner?.isOnline);

  return (
    <div className="space-y-6">
      {/* Editorial header */}
      <header className="px-1 pt-1">
        <h1 className="mt-0.5 text-[28px] font-extrabold tracking-tight">
          {dict.together.title}
        </h1>
      </header>
      <div className="space-y-2">
        <div className="flex gap-2 flex-wrap">{pins.map(id=><button key={id} className="ls-btn-soft" onClick={()=>onSelect(id)}>★ {labels[id]}</button>)}</div>
        <details><summary className="cursor-pointer font-bold">{en?'Choose favorites':'Favoriten wählen'} · {pins.length}/2</summary>
          <div className="flex flex-wrap gap-2 pt-2">{(Object.keys(labels) as Activity[]).map(id=><button key={id} className="ls-btn-secondary" aria-pressed={pins.includes(id)} disabled={pins.length===2&&!pins.includes(id)} onClick={()=>pin(id)}>{pins.includes(id)?'★':'☆'} {labels[id]}</button>)}</div>
        </details>
      </div>

      <h2 className="font-hand text-2xl font-bold text-[var(--primary)]">{en?'Together now':'Jetzt gemeinsam'}</h2>
      <section className="space-y-3">
        {/* Featured Live Touch ticket */}
        <button
          type="button"
          data-testid="together-touch"
          onClick={() => onSelect('touch')}
          className="group relative flex w-full items-center justify-between gap-4 overflow-hidden rounded-[26px] border border-[var(--border-strong)] p-5 text-left transition-transform active:scale-[0.985]"
          style={{
            background:
              'linear-gradient(125deg, color-mix(in srgb, var(--primary-soft) 92%, var(--surface)) 0%, color-mix(in srgb, var(--lavender) 52%, var(--surface)) 100%)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          {/* Decorative stitched inner corner */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-3 rounded-full border border-dashed border-[var(--ink)]/25 px-2.5 py-0.5 text-[10px] font-bold tracking-wide"
            style={{ color: 'var(--text)' }}
          >
            {partnerOnline ? `● ${data.partner?.displayName}` : '5s Hold'}
          </span>

          <div className="min-w-0 flex-1 pr-2">
            <h2 className="font-display text-xl font-extrabold">{dict.together.liveTouch}</h2>
            <p className="mt-1 max-w-[215px] text-[13px] leading-snug text-[var(--text-muted)]">
              {dict.together.liveTouchDesc}
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 font-hand text-xl font-bold text-[var(--primary)]">
              {dict.together.liveTouch} →
            </span>
          </div>

          <div className="shrink-0 pt-3 transition-transform duration-300 group-hover:scale-105">
            <LiveTouchSpotArt size={82} />
          </div>
        </button>

        {/* Playful 2-column Bento pair */}
        <div className="grid grid-cols-2 gap-3">
          {/* Shared Drawing — dot-grid sketchbook */}
          <button
            type="button"
            data-testid="together-draw"
            onClick={() => onSelect('draw')}
            className="paper-dots group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[24px] border border-[var(--border-strong)] p-4 text-left transition-transform active:scale-[0.98]"
            style={{ boxShadow: 'var(--shadow-soft)' }}
          >
            <span
              aria-hidden="true"
              className="washi-strip absolute -top-2 right-4 -rotate-3"
              style={{ background: 'var(--lavender)' }}
            />
            <div className="transition-transform duration-200 group-hover:-rotate-2">
              <DrawingSpotArt size={62} />
            </div>
            <div>
              <h2 className="font-display text-[15px] font-extrabold leading-tight">
                {dict.together.drawing}
              </h2>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-muted)]">
                {dict.together.drawingDesc}
              </p>
            </div>
          </button>

          {/* Virtual High-Five — mint stamp card */}
          <button
            type="button"
            data-testid="together-highfive"
            onClick={() => onSelect('highfive')}
            className="group relative flex min-h-[168px] flex-col justify-between overflow-hidden rounded-[24px] border border-[var(--border-strong)] p-4 text-left transition-transform active:scale-[0.98]"
            style={{
              background: 'color-mix(in srgb, var(--mint) 40%, var(--surface))',
              boxShadow: 'var(--shadow-soft)',
            }}
          >
            <span
              aria-hidden="true"
              className="washi-strip absolute -top-2 left-4 rotate-2"
              style={{ background: 'var(--butter)' }}
            />
            <div className="transition-transform duration-200 group-hover:scale-105">
              <HighFiveSpotArt size={62} />
            </div>
            <div>
              <h2 className="font-display text-[15px] font-extrabold leading-tight">
                {dict.together.highFive}
              </h2>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-muted)]">
                {dict.together.highFiveDesc}
              </p>
            </div>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">          {/* Graph-paper Puzzle */}
          <button
            type="button"
            data-testid="together-puzzle"
            onClick={() => onSelect('puzzle')}
            className="paper-grid group flex min-h-[154px] flex-col justify-between rounded-[24px] border border-[var(--border-strong)] p-4 text-left transition-transform active:scale-[0.98]"
            style={{ boxShadow: 'var(--shadow-soft)' }}
          >
            <div className="transition-transform group-hover:rotate-3">
              <PuzzleSpotArt size={58} />
            </div>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">
                {dict.together.puzzle}
              </h3>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-muted)]">
                {dict.together.puzzleDesc}
              </p>
            </div>
          </button>

          {/* Star Jar Keepsake showing real count */}
          <button
            type="button"
            data-testid="together-stars"
            onClick={() => onSelect('stars')}
            className="group relative flex min-h-[154px] flex-col justify-between overflow-hidden rounded-[24px] border border-[var(--border-strong)] p-4 text-left transition-transform active:scale-[0.98]"
            style={{
              background: 'color-mix(in srgb, var(--primary-soft) 45%, var(--surface))',
              boxShadow: 'var(--shadow-soft)',
            }}
          >
            <span
              className="absolute right-3.5 top-3.5 font-display text-lg font-extrabold text-[var(--primary)]"
              aria-label={`${data.starsCount} stars`}
            >
              {data.starsCount} ★
            </span>
            <div className="transition-transform group-hover:-translate-y-0.5">
              <StarJarSpotArt size={58} />
            </div>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">
                {dict.together.stars}
              </h3>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-muted)]">
                {dict.together.starsDesc}
              </p>
            </div>
          </button>
</div>
      </section>

      <hr className="stitched-divider" />

      {/* --- CHAPTER 2: Quiet rituals --- */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="font-hand text-2xl font-bold text-[var(--primary)]">
            {en?'Our rituals':'Unsere Rituale'}
          </h2>
          <span className="text-[11px] font-bold tracking-wider uppercase text-[var(--text-muted)]">
            {q ? `#${q.dayOfYear}/365` : ''}
          </span>
        </div>

        {/* Lined notebook Daily Question slip */}
        <button
          type="button"
          data-testid="together-question"
          onClick={() => onSelect('question')}
          className="paper-lines group relative flex w-full items-center gap-3.5 rounded-[22px] border border-[var(--border-strong)] p-4 text-left transition-transform active:scale-[0.985]"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="shrink-0 transition-transform group-hover:rotate-3">
            <DailyQuestionSpotArt size={62} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-extrabold">{dict.together.question}</h3>
              {q?.partnerAnswered && !q.revealed && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                  style={{ background: 'var(--mint)', color: 'var(--mint-ink)' }}
                >
                  {data.partner?.displayName ?? '✓'}
                </span>
              )}
            </div>
            <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-[var(--text-muted)]">
              {q
                ? q.revealed
                  ? dict.home.bothAnswered
                  : q.myAnswer
                    ? dict.home.youAnswered
                    : dict.together.questionDesc
                : dict.together.questionDesc}
            </p>
          </div>
        </button>


        <div className="grid grid-cols-12 gap-3">
          <button
            type="button"
            data-testid="together-ritual"
            onClick={() => onSelect('ritual')}
            className="group col-span-12 flex min-h-[196px] flex-col justify-between overflow-hidden rounded-[24px] border border-[#3B3444] p-4 text-left transition-transform active:scale-[0.98]"
            style={{
              background: 'linear-gradient(160deg, #2B2240 0%, #171322 100%)',
              color: '#F6EDF4',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="transition-transform duration-300 group-hover:scale-105">
              <EveningRitualSpotArt size={64} />
            </div>
            <div>
              <h3 className="font-display text-[15px] font-extrabold leading-tight">
                {dict.together.ritual}
              </h3>
              <p className="mt-1 text-[11.5px] leading-snug opacity-75">
                {dict.together.ritualDesc}
              </p>
            </div>
          </button>

        </div></section>
        <section className="space-y-3">
          <h2 className="font-hand text-2xl font-bold text-[var(--primary)]">{en?'For later':'Für später'}</h2>
          <button className="ls-btn-primary w-full" data-testid="together-plans" onClick={()=>onSelect('plans')}>{labels.plans} →</button>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              data-testid="together-capsules"
              onClick={() => onSelect('capsules')}
              className="group flex flex-1 items-center gap-2.5 rounded-[22px] border border-[var(--border-strong)] p-3 text-left transition-transform active:scale-[0.98]"
              style={{
                background: 'color-mix(in srgb, var(--lavender) 32%, var(--surface))',
                boxShadow: 'var(--shadow-soft)',
              }}
            >
              <div className="shrink-0">
                <TimeCapsuleSpotArt size={44} />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-extrabold leading-tight">
                  {dict.together.capsules}
                </h3>
                <p className="mt-0.5 text-[11px] leading-tight text-[var(--text-muted)]">
                  {dict.together.capsulesShort}
                </p>
              </div>
            </button>

            <button
              type="button"
              data-testid="together-dates"
              onClick={() => onSelect('dates')}
              className="group flex flex-1 items-center gap-2.5 rounded-[22px] border border-dashed border-[var(--primary)]/55 bg-[var(--surface)] p-3 text-left transition-transform active:scale-[0.98]"
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              <div className="shrink-0">
                <DateIdeasSpotArt size={44} />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-extrabold leading-tight">
                  {dict.together.dates}
                </h3>
                <p className="mt-0.5 text-[11px] leading-tight text-[var(--text-muted)]">
                  {dict.together.datesShort}
                </p>
              </div>
            </button>
          </div>

        {/* Open When letters banner */}
        <button
          type="button"
          data-testid="together-openwhen"
          onClick={() => onSelect('openwhen')}
          className="paper-dots group flex w-full items-center gap-3.5 rounded-[22px] border border-[var(--border-strong)] p-3.5 text-left transition-transform active:scale-[0.985]"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          <div className="shrink-0 transition-transform group-hover:-rotate-3">
            <OpenWhenSpotArt size={52} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-[15px] font-extrabold leading-tight">
              {dict.together.openWhen}
            </h3>
            <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">
              {dict.together.openWhenDesc}
            </p>
          </div>
        </button>
      </section>

      <hr className="stitched-divider" />


    </div>
  );
}
