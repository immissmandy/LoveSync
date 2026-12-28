import { useEffect, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import type {
  BootstrapDTO,
  DailyQuestionArchiveItemDTO,
  DailyQuestionStateDTO,
} from '@lovesync/shared';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function DailyQuestionView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { language, pushToast } = useUiStore();
  const [question, setQuestion] = useState<DailyQuestionStateDTO | null>(null);
  const [archive, setArchive] = useState<DailyQuestionArchiveItemDTO[]>([]);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadAll = async () => {
    const [qRes, aRes] = await Promise.all([
      apiFetch<{ question: DailyQuestionStateDTO }>('/api/daily-question'),
      apiFetch<{ archive: DailyQuestionArchiveItemDTO[] }>('/api/daily-question/archive'),
    ]);
    setQuestion(qRes.question);
    setArchive(aRes.archive);
    if (qRes.question.myAnswer) setDraft(qRes.question.myAnswer);
  };

  useEffect(() => {
    loadAll().catch(() => {});
    const socket = getSocket();
    const onUpdated = () => {
      // Refetch under our own authenticated session so server enforces reveal rules strictly
      loadAll().catch(() => {});
    };
    socket.on('question:updated', onUpdated);
    return () => {
      socket.off('question:updated', onUpdated);
    };
  }, []);

  const submitAnswer = async (skip = false) => {
    if (!question) return;
    if (!skip && !draft.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ question: DailyQuestionStateDTO }>('/api/daily-question', {
        method: 'POST',
        body: JSON.stringify({
          dateKey: question.dateKey,
          answer: skip ? undefined : draft.trim(),
          skip,
        }),
      });
      setQuestion(res.question);
      if (res.question.revealed) {
        pushToast(dict.home.bothAnswered, 'success');
        const aRes = await apiFetch<{ archive: DailyQuestionArchiveItemDTO[] }>('/api/daily-question/archive');
        setArchive(aRes.archive);
      }
    } catch {
      pushToast(dict.common.unknownError, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <SubpageHeader title={dict.question.title} onBack={onBack} backLabel={dict.common.back} />

      {question && (
        <section className="ls-card-elevated space-y-4 p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--text-muted)]">
            <span>{question.dateKey}</span>
            <span>#{question.dayOfYear}/365</span>
          </div>
          <h2 className="font-display text-xl font-extrabold leading-snug">
            {language === 'en' ? question.questionEn : question.questionDe}
          </h2>

          {!question.revealed ? (
            <div className="space-y-3">
              {question.partnerAnswered && (
                <div className="flex items-center gap-2 rounded-2xl bg-[var(--mint)] px-3.5 py-2 text-xs font-bold" style={{ color: 'var(--mint-ink)' }}>
                  <Lock className="h-4 w-4" />
                  {data.partner?.displayName ?? 'Partner'} — {dict.home.partnerAnsweredHint}
                </div>
              )}

              <textarea
                rows={4}
                maxLength={1200}
                data-testid="daily-answer-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={dict.question.placeholder}
                className="ls-input resize-none"
              />

              {question.myAnswer && (
                <p className="text-xs font-semibold text-[var(--text-muted)]">
                  {dict.question.waitingPartner}
                </p>
              )}
              {question.mySkipped && (
                <p className="text-xs font-semibold text-[var(--text-muted)]">
                  {dict.question.skipped}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submitting || !draft.trim()}
                  data-testid="daily-answer-submit"
                  className="ls-btn-primary flex-1"
                  onClick={() => submitAnswer(false)}
                >
                  {dict.question.submit}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  className="ls-btn-secondary"
                  onClick={() => submitAnswer(true)}
                >
                  {dict.common.skip}
                </button>
              </div>
            </div>
          ) : (
            <div data-testid="daily-answers-revealed" className="space-y-3">
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--primary)]">
                <Sparkles className="h-4 w-4" />
                {dict.question.revealedTitle}
              </div>
              <div className="rounded-2xl bg-[var(--primary-soft)] p-3.5">
                <div className="text-xs font-extrabold">{data.me.displayName}</div>
                <p className="mt-1 text-sm">{question.myAnswer}</p>
              </div>
              <div className="rounded-2xl bg-[var(--lavender)]/60 p-3.5">
                <div className="text-xs font-extrabold">{data.partner?.displayName ?? 'Partner'}</div>
                <p className="mt-1 text-sm">{question.partnerAnswer}</p>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="space-y-2.5">
        <h3 className="px-1 text-sm font-extrabold">{dict.question.archiveTitle}</h3>
        {archive.length === 0 ? (
          <p className="ls-card p-4 text-sm text-[var(--text-muted)]">{dict.question.noArchive}</p>
        ) : (
          archive.map((item) => (
            <article key={item.dateKey} className="ls-card space-y-2 p-4">
              <div className="text-xs font-bold text-[var(--text-muted)]">{item.dateKey}</div>
              <h4 className="font-display text-sm font-extrabold">
                {language === 'en' ? item.questionEn : item.questionDe}
              </h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {item.answers.map((ans) => (
                  <div key={ans.participantId} className="rounded-xl bg-[var(--bg)] p-2.5 text-xs">
                    <div className="font-extrabold">
                      {ans.participantId === data.me.id ? data.me.displayName : (data.partner?.displayName ?? 'Partner')}
                    </div>
                    <p className="mt-0.5 text-[var(--text-muted)]">{ans.answer}</p>
                  </div>
                ))}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
