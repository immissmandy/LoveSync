import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Heart,
  Sparkles,
  HelpCircle,
  Copy,
  RefreshCw,
  Sun,
  Moon,
  Music2,
  ExternalLink,
} from 'lucide-react';
import {
  DateIdeasSpotArt,
  DrawingSpotArt,
  EveningRitualSpotArt,
  HighFiveSpotArt,
  LiveTouchSpotArt,
  PuzzleSpotArt,
} from '../art/ActivityArt.js';
import {
  MOOD_OPTIONS,
  activeMilestoneDays,
  calculateCountdown,
  calculateRelationshipDuration,
  localTimeInTimezone,
  type BootstrapDTO,
  type DailyQuestionStateDTO,
  type DailySurpriseDTO,
  type MemoryStarDTO,
  type MessageDTO,
  type MoodType,
  type PublicConfig,
} from '@lovesync/shared';
import { Mascot } from '../art/Mascot.js';
import { StarJar } from '../art/StarJar.js';
import { ScratchCard } from '../components/ScratchCard.js';
import { Sheet } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { useUiStore } from '../lib/store.js';

const MOOD_COLORS: Record<MoodType, string> = {
  happy: '#F4CE86',
  tired: '#B9A5DF',
  cuddly: '#F2A5BE',
  stressed: '#DC7E58',
  sad: '#6E9EC9',
  excited: '#E3A643',
  missYou: '#C65D7B',
  needSpace: '#9CCBB7',
};

export function HomeView({
  data,
  config,
  dict,
  onOpenReunionSettings,
}: {
  data: BootstrapDTO;
  config: PublicConfig;
  dict: Dictionary;
  onOpenReunionSettings: () => void;
}) {
  const qc = useQueryClient();
  const { language, setTab, setTogetherView, pushToast, triggerHeartBurst } = useUiStore();
  const [now, setNow] = useState(() => new Date());
  const [heartNote, setHeartNote] = useState('');
  const [sendingHeart, setSendingHeart] = useState(false);
  const [moodSheetOpen, setMoodSheetOpen] = useState(false);
  const [moodNote, setMoodNote] = useState('');
  const [newInviteCode, setNewInviteCode] = useState<string | null>(null);
  const [surpriseOpen, setSurpriseOpen] = useState(false);
  const [customSurprise, setCustomSurprise] = useState('');
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [npTitle, setNpTitle] = useState(data.room.settings.nowPlayingTitle ?? '');
  const [npArtist, setNpArtist] = useState(data.room.settings.nowPlayingArtist ?? '');
  const [npUrl, setNpUrl] = useState(data.room.settings.nowPlayingUrl ?? '');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const starsQuery = useQuery({
    queryKey: ['stars'],
    queryFn: () => apiFetch<{ stars: MemoryStarDTO[] }>('/api/stars'),
  });

  const questionQuery = useQuery({
    queryKey: ['daily-question'],
    queryFn: () => apiFetch<{ question: DailyQuestionStateDTO }>('/api/daily-question'),
  });

  const latestMsgQuery = useQuery({
    queryKey: ['messages-preview'],
    queryFn: () => apiFetch<{ messages: MessageDTO[] }>('/api/messages?limit=3'),
  });

  const surpriseQuery = useQuery({
    queryKey: ['surprise-today'],
    queryFn: () => apiFetch<{ surprise: DailySurpriseDTO }>('/api/surprise/today'),
  });

  const myMood = data.moods.find((m) => m.participantId === data.me.id) ?? null;
  const partnerMood = data.partner
    ? data.moods.find((m) => m.participantId === data.partner!.id) ?? null
    : null;

  const duration = data.room.settings.relationshipStart
    ? calculateRelationshipDuration(data.room.settings.relationshipStart, now)
    : null;
  const milestoneDays = duration ? activeMilestoneDays(duration.totalDays) : null;
  const myLocal = localTimeInTimezone(data.me.timezone || data.room.settings.timezone, now);
  const partnerLocal = data.partner
    ? localTimeInTimezone(data.partner.timezone || data.room.settings.timezone, now)
    : null;

  const periodLabel = (p: 'morning' | 'afternoon' | 'evening' | 'night') =>
    p === 'morning'
      ? dict.home.periodMorning
      : p === 'afternoon'
        ? dict.home.periodAfternoon
        : p === 'evening'
          ? dict.home.periodEvening
          : dict.home.periodNight;

  const saveNowPlaying = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/room', {
        method: 'PATCH',
        body: JSON.stringify({
          nowPlayingTitle: npTitle.trim() || null,
          nowPlayingArtist: npArtist.trim() || null,
          nowPlayingUrl: npUrl.trim() || null,
        }),
      });
      setNowPlayingOpen(false);
      pushToast(dict.common.save, 'success');
      qc.invalidateQueries({ queryKey: ['bootstrap'] });
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
  };

  const countdown = data.room.reunion
    ? calculateCountdown(data.room.reunion.targetDate, now, data.room.reunion.startedAt)
    : null;

  const sendHeart = async () => {
    setSendingHeart(true);
    try {
      await apiFetch('/api/hearts', {
        method: 'POST',
        body: JSON.stringify({ note: heartNote.trim() || undefined }),
      });
      setHeartNote('');
      triggerHeartBurst();
      pushToast(dict.home.heartSent, 'success');
    } catch {
      pushToast(dict.common.unknownError, 'error');
    } finally {
      setSendingHeart(false);
    }
  };

  const markHeartsSeen = async () => {
    await apiFetch('/api/hearts/seen', { method: 'POST', body: JSON.stringify({}) });
    qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const setMood = async (mood: MoodType | null) => {
    await apiFetch('/api/mood', {
      method: 'PUT',
      body: JSON.stringify({ mood, note: mood ? moodNote.trim() || undefined : undefined }),
    });
    setMoodNote('');
    setMoodSheetOpen(false);
    qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const reactPartnerMood = async (moodId: string, emoji: string) => {
    await apiFetch('/api/mood/react', {
      method: 'POST',
      body: JSON.stringify({ moodId, emoji }),
    });
    qc.invalidateQueries({ queryKey: ['bootstrap'] });
  };

  const rotateInvite = async () => {
    try {
      const res = await apiFetch<{ invitation: { code: string } }>('/api/invitations/rotate', {
        method: 'POST',
      });
      setNewInviteCode(res.invitation.code);
      try {
        await navigator.clipboard.writeText(res.invitation.code);
        pushToast(dict.common.copied, 'success');
      } catch {}
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
  };

  const revealSurprise = async () => {
    if (!surpriseQuery.data) return;
    const res = await apiFetch<{ surprise: DailySurpriseDTO }>('/api/surprise/reveal', {
      method: 'POST',
      body: JSON.stringify({ dateKey: surpriseQuery.data.surprise.dateKey }),
    });
    qc.setQueryData(['surprise-today'], res);
  };

  const leaveCustomSurprise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSurprise.trim()) return;
    await apiFetch('/api/surprise/custom', {
      method: 'POST',
      body: JSON.stringify({ content: customSurprise.trim() }),
    });
    setCustomSurprise('');
    setSurpriseOpen(false);
    pushToast(dict.common.save, 'success');
    qc.invalidateQueries({ queryKey: ['surprise-today'] });
  };

  const q = questionQuery.data?.question;
  const surprise = surpriseQuery.data?.surprise;
  const decorClass = `decor-${data.room.settings.decoration}`;

  return (
    <div className="space-y-4">
      {/* Top cozy couple sanctuary card */}
      <section className={`ls-card-elevated overflow-hidden p-5 ${decorClass}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-hand text-xl leading-none text-[var(--primary)]">{config.tagline}</p>
            <h1 className="mt-0.5 text-2xl font-extrabold">
              {data.room.settings.roomName || config.appName}
            </h1>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-bold">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{
                background: data.partner?.isOnline ? '#55A888' : 'var(--border-strong)',
              }}
            />
            {data.partner
              ? data.partner.isOnline
                ? dict.common.partnerOnline
                : dict.common.partnerOffline
              : dict.home.waitingTitle}
          </span>
        </div>

        {/* Both mascots side by side */}
        <div className="mt-4 flex items-center justify-around gap-3 py-2">
          <div className="flex flex-col items-center gap-1 text-center">
            <Mascot
              animal={data.me.mascot}
              color={data.me.color}
              accessory={data.me.accessory}
              pose="happy"
              size={84}
              label={data.me.displayName}
            />
            <span className="font-display text-sm font-extrabold">{data.me.displayName}</span>
            {myMood && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold border border-[var(--border)]">
                <span className="h-2 w-2 rounded-full" style={{ background: MOOD_COLORS[myMood.mood] }} />
                {dict.moods[myMood.mood]}
              </span>
            )}
          </div>

          <div className="flex flex-col items-center gap-1">
            {duration && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-center">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  {dict.home.togetherFor}
                </div>
                <div className="font-display text-lg font-extrabold leading-tight">
                  {duration.totalDays} {dict.home.days}
                </div>
              </div>
            )}
            <Heart className="h-5 w-5 fill-[var(--primary)] text-[var(--primary)] animate-pulse-soft" />
          </div>

          {data.partner ? (
            <div className="flex flex-col items-center gap-1 text-center">
              <Mascot
                animal={data.partner.mascot}
                color={data.partner.color}
                accessory={data.partner.accessory}
                pose={data.partner.isOnline ? 'happy' : (partnerLocal?.isNight ? 'sleepy' : 'idle')}
                size={84}
                label={data.partner.displayName}
              />
              <span className="font-display text-sm font-extrabold">{data.partner.displayName}</span>
              {partnerMood && (
                <button
                  type="button"
                  onClick={() => reactPartnerMood(partnerMood.id, '❤️')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold border border-[var(--border)]"
                  title={partnerMood.note ?? undefined}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: MOOD_COLORS[partnerMood.mood] }} />
                  {dict.moods[partnerMood.mood]}
                  {partnerMood.reactionEmoji ? ` ${partnerMood.reactionEmoji}` : ''}
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-center opacity-80">
              <div className="grid h-[84px] w-[84px] place-items-center rounded-full border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg)]">
                <Sparkles className="h-7 w-7 text-[var(--text-muted)]" />
              </div>
              <span className="text-xs font-bold text-[var(--text-muted)]">{dict.home.waitingTitle}</span>
            </div>
          )}
        </div>

        {/* If partner hasn't joined yet, show gentle invite reminder */}
        {!data.partner && data.room.status === 'OPEN' && (
          <div className="mt-3 rounded-2xl border border-dashed border-[var(--primary)] bg-[var(--bg)] p-3.5 text-center">
            <p className="text-xs text-[var(--text-muted)]">{dict.home.waitingDesc}</p>
            {newInviteCode && (
              <div className="mt-2 font-display text-xl font-extrabold tracking-widest select-all">
                {newInviteCode}
              </div>
            )}
            <div className="mt-2.5 flex justify-center gap-2">
              <button type="button" className="ls-btn-soft text-xs" onClick={rotateInvite}>
                <RefreshCw className="h-3.5 w-3.5" />
                {dict.onboarding.rotateInvite}
              </button>
              {newInviteCode && (
                <button
                  type="button"
                  className="ls-btn-secondary text-xs"
                  onClick={() => navigator.clipboard?.writeText(newInviteCode).then(() => pushToast(dict.common.copied, 'success'))}
                >
                  <Copy className="h-3.5 w-3.5" />
                  {dict.common.copy}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Milestone celebration card (quiet, zero guilt) */}
      {milestoneDays && (
        <section
          className="ls-card flex items-center justify-between gap-3 p-4"
          style={{ background: 'linear-gradient(120deg, var(--primary-soft), var(--butter))' }}
        >
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
              {dict.home.milestoneTitle}
            </div>
            <div className="font-display text-lg font-extrabold" style={{ color: '#382D35' }}>
              {milestoneDays} {dict.home.milestoneDays} ✦
            </div>
          </div>
          <Sparkles className="h-6 w-6 text-[var(--primary)]" />
        </section>
      )}

      {/* Pending offline heart greetings */}
      {data.pendingHearts.length > 0 && (
        <section className="ls-card flex items-center justify-between gap-3 border-[var(--primary)]/40 bg-[var(--primary-soft)] p-4">
          <div className="flex items-center gap-3 min-w-0">
            <Heart className="h-6 w-6 shrink-0 fill-[var(--primary)] text-[var(--primary)]" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold">
                {data.pendingHearts.length}× {dict.home.pendingHearts}
              </div>
              {data.pendingHearts[0]?.note && (
                <p className="truncate text-xs text-[var(--text-muted)]">
                  „{data.pendingHearts[0].note}“
                </p>
              )}
            </div>
          </div>
          <button type="button" className="ls-btn-secondary shrink-0 text-xs min-h-[38px] px-3" onClick={markHeartsSeen}>
            {dict.home.markSeen}
          </button>
        </section>
      )}

      {/* Big tactile Heart Button */}
      <section className="ls-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            maxLength={80}
            value={heartNote}
            onChange={(e) => setHeartNote(e.target.value)}
            placeholder={dict.home.heartNotePlaceholder}
            className="ls-input flex-1"
            aria-label={dict.home.heartNotePlaceholder}
          />
          <button
            type="button"
            data-testid="send-heart-btn"
            disabled={sendingHeart}
            onClick={sendHeart}
            className="ls-btn-primary min-h-[52px] shrink-0 px-6 text-base"
            style={{ boxShadow: 'var(--shadow-heart)' }}
          >
            <Heart className="h-5 w-5 fill-current" />
            {dict.home.sendHeart}
          </button>
        </div>
      </section>

      {/* Local times (no GPS!) & Now Playing */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="ls-card p-4">
          <h2 className="mb-2.5 text-sm font-extrabold">{dict.home.localTimesTitle}</h2>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-[var(--text-muted)]">
                {myLocal.isNight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                {data.me.displayName}
              </div>
              <div className="mt-0.5 font-display text-xl font-extrabold tabular-nums">
                {myLocal.formatted}
              </div>
              <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                {periodLabel(myLocal.period)}
              </div>
            </div>
            {data.partner && partnerLocal ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-2.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-[var(--text-muted)]">
                  {partnerLocal.isNight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                  {data.partner.displayName}
                </div>
                <div className="mt-0.5 font-display text-xl font-extrabold tabular-nums">
                  {partnerLocal.formatted}
                </div>
                <div className="text-[10px] font-semibold text-[var(--text-muted)]">
                  {periodLabel(partnerLocal.period)}
                </div>
              </div>
            ) : (
              <div className="grid place-items-center rounded-2xl border border-dashed border-[var(--border-strong)] p-2 text-[11px] text-[var(--text-muted)]">
                —
              </div>
            )}
          </div>
        </section>

        <section className="ls-card flex flex-col justify-between p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold">
              <Music2 className="h-4 w-4 text-[var(--primary)]" />
              {dict.home.nowPlayingTitle}
            </h2>
            <button
              type="button"
              onClick={() => {
                setNpTitle(data.room.settings.nowPlayingTitle ?? '');
                setNpArtist(data.room.settings.nowPlayingArtist ?? '');
                setNpUrl(data.room.settings.nowPlayingUrl ?? '');
                setNowPlayingOpen(true);
              }}
              className="text-xs font-bold text-[var(--primary)] hover:underline"
            >
              {dict.common.edit}
            </button>
          </div>
          {data.room.settings.nowPlayingTitle ? (
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-extrabold">
                  {data.room.settings.nowPlayingTitle}
                </div>
                {data.room.settings.nowPlayingArtist && (
                  <div className="truncate text-xs text-[var(--text-muted)]">
                    {data.room.settings.nowPlayingArtist}
                  </div>
                )}
              </div>
              {data.room.settings.nowPlayingUrl && (
                <a
                  href={data.room.settings.nowPlayingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open link"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              className="mt-2.5 w-full rounded-2xl border border-dashed border-[var(--border-strong)] py-4 text-xs font-bold text-[var(--text-muted)] hover:bg-[var(--bg)]"
            >
              + {dict.home.nowPlayingEmpty}
            </button>
          )}
        </section>
      </div>

      {/* Reunion Countdown + Mood Lights grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="ls-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">{dict.home.reunionTitle}</h2>
            <button
              type="button"
              onClick={onOpenReunionSettings}
              className="text-xs font-bold text-[var(--primary)] hover:underline"
            >
              {data.room.reunion ? dict.common.edit : dict.home.reunionEmpty}
            </button>
          </div>
          {countdown ? (
            countdown.isPast ? (
              <p className="mt-3 font-hand text-2xl text-[var(--primary)]">{dict.home.reunionArrived}</p>
            ) : (
              <>
                <div className="mt-3 grid grid-cols-4 gap-1.5 text-center">
                  {[
                    { v: countdown.days, l: dict.home.days },
                    { v: countdown.hours, l: dict.home.hours },
                    { v: countdown.minutes, l: dict.home.minutes },
                    { v: countdown.seconds, l: dict.home.seconds },
                  ].map((item) => (
                    <div key={item.l} className="rounded-2xl bg-[var(--bg)] py-2 border border-[var(--border)]">
                      <div className="font-display text-xl font-extrabold tabular-nums">{item.v}</div>
                      <div className="text-[10px] font-bold text-[var(--text-muted)]">{item.l}</div>
                    </div>
                  ))}
                </div>
                {data.room.reunion?.label && (
                  <p className="mt-2 text-xs font-semibold text-[var(--text-muted)]">{data.room.reunion.label}</p>
                )}
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--border)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.round(countdown.progress * 100)}%`, background: 'var(--primary)' }}
                  />
                </div>
              </>
            )
          ) : (
            <button
              type="button"
              onClick={onOpenReunionSettings}
              className="mt-3 w-full rounded-2xl border border-dashed border-[var(--border-strong)] py-5 text-sm font-bold text-[var(--text-muted)] hover:bg-[var(--bg)]"
            >
              + {dict.home.reunionEmpty}
            </button>
          )}
        </section>

        <section className="ls-card p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">{dict.home.moodTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setMoodNote(myMood?.note ?? '');
                setMoodSheetOpen(true);
              }}
              className="text-xs font-bold text-[var(--primary)] hover:underline"
            >
              {dict.common.edit}
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            <button
              type="button"
              onClick={() => setMoodSheetOpen(true)}
              className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3 text-left"
            >
              <span
                className="h-5 w-5 shrink-0 rounded-full"
                style={{
                  background: myMood ? MOOD_COLORS[myMood.mood] : 'var(--border-strong)',
                  boxShadow: myMood ? `0 0 12px ${MOOD_COLORS[myMood.mood]}` : undefined,
                }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold">{data.me.displayName}</div>
                <div className="truncate text-sm font-semibold text-[var(--text-muted)]">
                  {myMood ? dict.moods[myMood.mood] : dict.home.moodPrompt}
                </div>
              </div>
            </button>
            {data.partner && partnerMood && (
              <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3">
                <span
                  className="h-5 w-5 shrink-0 rounded-full"
                  style={{
                    background: MOOD_COLORS[partnerMood.mood],
                    boxShadow: `0 0 12px ${MOOD_COLORS[partnerMood.mood]}`,
                  }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold">{data.partner.displayName}</div>
                  <div className="truncate text-sm font-semibold">{dict.moods[partnerMood.mood]}</div>
                  {partnerMood.note && (
                    <div className="truncate text-xs text-[var(--text-muted)]">„{partnerMood.note}“</div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Send love to mood"
                  onClick={() => reactPartnerMood(partnerMood.id, '❤️')}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]"
                >
                  {partnerMood.reactionEmoji || '♡'}
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Daily Scratch Surprise */}
      {surprise && (
        <section className="ls-card p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">{dict.home.surpriseTitle}</h2>
            <button
              type="button"
              className="text-xs font-bold text-[var(--primary)] hover:underline"
              onClick={() => setSurpriseOpen(true)}
            >
              {dict.home.leaveSurprise}
            </button>
          </div>
          <ScratchCard
            revealed={surprise.revealed}
            content={language === 'en' ? surprise.contentEn : surprise.contentDe}
            hint={dict.home.scratchCanvasLabel}
            accessibleButtonLabel={dict.home.revealAccessible}
            onReveal={revealSurprise}
          />
        </section>
      )}

      {/* Daily Question & Mini Star Jar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <section className="ls-card flex flex-col justify-between p-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--primary)]">
              <HelpCircle className="h-4 w-4" />
              {dict.home.dailyQuestion}
            </div>
            <p className="mt-2 font-display text-base font-extrabold leading-snug">
              {q ? (language === 'en' ? q.questionEn : q.questionDe) : dict.common.loading}
            </p>
            {q && (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                {q.revealed
                  ? dict.home.bothAnswered
                  : q.myAnswer
                    ? dict.home.youAnswered
                    : q.partnerAnswered
                      ? `${data.partner?.displayName ?? ''} — ${dict.home.partnerAnsweredHint}`
                      : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setTogetherView('question')}
            className="ls-btn-soft mt-4 w-full text-sm"
          >
            {dict.home.answerNow}
          </button>
        </section>

        <section
          className="ls-card flex cursor-pointer items-center gap-3 p-4"
          onClick={() => setTogetherView('stars')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setTogetherView('stars');
          }}
        >
          <StarJar stars={starsQuery.data?.stars ?? []} compact />
          <div>
            <h2 className="text-sm font-extrabold">{dict.home.starJar}</h2>
            <div className="font-display text-3xl font-extrabold text-[var(--primary)]">
              {starsQuery.data?.stars.length ?? data.starsCount}
            </div>
            <p className="text-xs text-[var(--text-muted)]">{dict.home.starsCollected}</p>
          </div>
        </section>
      </div>

      {/* Latest Messages Preview */}
      <section className="ls-card p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-sm font-extrabold">{dict.home.latestMessages}</h2>
          <button type="button" onClick={() => setTab('chat')} className="text-xs font-bold text-[var(--primary)] hover:underline">
            {dict.home.openChat}
          </button>
        </div>
        {(latestMsgQuery.data?.messages.length ?? 0) === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">{dict.home.noMessagesYet}</p>
        ) : (
          <div className="space-y-2">
            {latestMsgQuery.data!.messages.slice(-3).map((m) => (
              <div key={m.id} className="flex items-baseline justify-between gap-2 rounded-2xl bg-[var(--bg)] px-3 py-2 text-sm">
                <span className="font-bold shrink-0">
                  {m.senderId === data.me.id ? data.me.displayName : (data.partner?.displayName ?? '')}:
                </span>
                <span className="flex-1 truncate text-[var(--text-muted)]">
                  {m.deletedAt ? dict.chat.deleted : m.stickerId ? '✦ Sticker' : m.attachment ? '📷' : m.text}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Activity Shortcuts */}
      <section>
        <h2 className="mb-2.5 px-1 text-sm font-extrabold">{dict.home.quickActivities}</h2>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {[
            { id: 'touch', label: dict.together.liveTouch, art: <LiveTouchSpotArt size={44} /> },
            { id: 'draw', label: dict.together.drawing, art: <DrawingSpotArt size={44} /> },
            { id: 'highfive', label: 'High-Five', art: <HighFiveSpotArt size={44} /> },
            { id: 'puzzle', label: 'Puzzle', art: <PuzzleSpotArt size={44} /> },
            { id: 'dates', label: 'Dates', art: <DateIdeasSpotArt size={44} /> },
            { id: 'ritual', label: dict.together.ritual, art: <EveningRitualSpotArt size={44} /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTogetherView(item.id as Parameters<typeof setTogetherView>[0])}
              className="ls-card flex min-h-[86px] flex-col items-center justify-center gap-1 p-2 text-center transition-transform hover:-translate-y-0.5 active:scale-95"
            >
              {item.art}
              <span className="text-[11px] font-bold leading-tight">{item.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Mood Picker Bottom Sheet */}
      <Sheet open={moodSheetOpen} onClose={() => setMoodSheetOpen(false)} title={dict.home.moodTitle}>
        <div className="grid grid-cols-2 gap-2">
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMood(m)}
              className="flex min-h-[48px] items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-3 text-left text-sm font-bold hover:border-[var(--primary)]"
            >
              <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: MOOD_COLORS[m] }} />
              {dict.moods[m]}
            </button>
          ))}
        </div>
        <input
          type="text"
          maxLength={140}
          value={moodNote}
          onChange={(e) => setMoodNote(e.target.value)}
          placeholder={dict.home.moodNotePlaceholder}
          className="ls-input mt-4"
        />
        {myMood && (
          <button
            type="button"
            className="ls-btn-secondary mt-3 w-full"
            onClick={() => setMood(null)}
          >
            {dict.home.moodClear}
          </button>
        )}
      </Sheet>

      {/* Leave custom surprise sheet */}
      <Sheet open={surpriseOpen} onClose={() => setSurpriseOpen(false)} title={dict.home.leaveSurprise}>
        <form onSubmit={leaveCustomSurprise} className="space-y-4">
          <textarea
            rows={3}
            maxLength={300}
            value={customSurprise}
            onChange={(e) => setCustomSurprise(e.target.value)}
            placeholder={dict.home.leaveSurprisePlaceholder}
            className="ls-input resize-none"
          />
          <button type="submit" className="ls-btn-primary w-full">
            {dict.common.save}
          </button>
        </form>
      </Sheet>

      {/* Now Playing sheet */}
      <Sheet open={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} title={dict.home.nowPlayingTitle}>
        <form onSubmit={saveNowPlaying} className="space-y-3">
          <input
            type="text"
            maxLength={80}
            value={npTitle}
            onChange={(e) => setNpTitle(e.target.value)}
            placeholder={dict.home.nowPlayingNamePlaceholder}
            className="ls-input"
          />
          <input
            type="text"
            maxLength={80}
            value={npArtist}
            onChange={(e) => setNpArtist(e.target.value)}
            placeholder={dict.home.nowPlayingArtistPlaceholder}
            className="ls-input"
          />
          <input
            type="url"
            maxLength={300}
            value={npUrl}
            onChange={(e) => setNpUrl(e.target.value)}
            placeholder={dict.home.nowPlayingUrlPlaceholder}
            className="ls-input"
          />
          <button type="submit" className="ls-btn-primary w-full">
            {dict.common.save}
          </button>
        </form>
      </Sheet>
    </div>
  );
}
