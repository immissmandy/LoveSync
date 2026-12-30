import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Link2, RefreshCw, Share2, KeyRound, Heart } from 'lucide-react';
import {
  MASCOT_ACCESSORIES,
  MASCOT_ANIMALS,
  PERSONAL_COLORS,
  normalizeInvitationCode,
  type MascotAccessory,
  type MascotAnimal,
  type PersonalColor,
  type PublicConfig,
} from '@lovesync/shared';
import { Mascot } from '../art/Mascot.js';
import { CosmosBannerIllustration } from '../art/Illustrations.js';
import { apiFetch, ApiClientError } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { useUiStore } from '../lib/store.js';

type Step = 'welcome' | 'create' | 'created' | 'join' | 'joined' | 'recover';

interface CreatedData {
  inviteCode: string;
  joinUrl: string;
  expiresAt: string;
  recoveryCodes: string[];
  myColor: PersonalColor;
  myMascot: MascotAnimal;
  myAccessory: MascotAccessory;
}

export function OnboardingView({
  config,
  dict,
  initialInviteCode,
  onComplete,
}: {
  config: PublicConfig;
  dict: Dictionary;
  initialInviteCode?: string;
  onComplete: () => void;
}) {
  const { pushToast, language, setLanguage } = useUiStore();
  const [step, setStep] = useState<Step>(initialInviteCode ? 'join' : 'welcome');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  // Form state
  const [displayName, setDisplayName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [relationshipStart, setRelationshipStart] = useState('');
  const [color, setColor] = useState<PersonalColor>(PERSONAL_COLORS[0]);
  const [mascot, setMascot] = useState<MascotAnimal>('cat');
  const [accessory, setAccessory] = useState<MascotAccessory>('none');
  const [inviteInput, setInviteInput] = useState(initialInviteCode ? normalizeInvitationCode(initialInviteCode) : '');
  const [recoverInput, setRecoverInput] = useState('');

  const [createdData, setCreatedData] = useState<CreatedData | null>(null);
  const [joinedRecoveryCodes, setJoinedRecoveryCodes] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      pushToast(dict.common.copied, 'success');
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      pushToast(text, 'soft');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!displayName.trim()) return;
    setLoading(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
      const res = await apiFetch<{
        invitation: { code: string; joinUrl: string; expiresAt: string };
        recoveryCodes: string[];
      }>('/api/rooms', {
        method: 'POST',
        body: JSON.stringify({
          displayName: displayName.trim(),
          color,
          mascot,
          accessory,
          roomName: roomName.trim() || undefined,
          relationshipStart: relationshipStart ? new Date(`${relationshipStart}T12:00:00Z`).toISOString() : undefined,
          timezone: tz,
          language,
        }),
      });
      setCreatedData({
        inviteCode: res.invitation.code,
        joinUrl: res.invitation.joinUrl,
        expiresAt: res.invitation.expiresAt,
        recoveryCodes: res.recoveryCodes,
        myColor: color,
        myMascot: mascot,
        myAccessory: accessory,
      });
      setStep('created');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : dict.common.unknownError);
    } finally {
      setLoading(false);
    }
  };

  const handleRotateInvite = async () => {
    if (!createdData) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ invitation: { code: string; joinUrl: string; expiresAt: string } }>(
        '/api/invitations/rotate',
        { method: 'POST' },
      );
      setCreatedData({
        ...createdData,
        inviteCode: res.invitation.code,
        joinUrl: res.invitation.joinUrl,
        expiresAt: res.invitation.expiresAt,
      });
      pushToast(dict.common.copied, 'soft');
    } catch {
      pushToast(dict.common.unknownError, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!displayName.trim() || !inviteInput.trim()) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ recoveryCodes: string[] }>('/api/rooms/join', {
        method: 'POST',
        body: JSON.stringify({
          code: inviteInput,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          displayName: displayName.trim(),
          color,
          mascot,
          accessory,
          language,
        }),
      });
      setJoinedRecoveryCodes(res.recoveryCodes);
      setStep('joined');
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'INVITE_EXPIRED') setError(dict.onboarding.expiredInvite);
        else if (err.code === 'INVITE_USED') setError(dict.onboarding.usedInvite);
        else if (err.code === 'ROOM_FULL') setError(dict.onboarding.roomFull);
        else setError(dict.onboarding.invalidInvite);
      } else {
        setError(dict.common.unknownError);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiFetch('/api/auth/recover', {
        method: 'POST',
        body: JSON.stringify({ recoveryCode: recoverInput }),
      });
      pushToast(dict.onboarding.welcomeJoined, 'success');
      onComplete();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : dict.common.unknownError);
    } finally {
      setLoading(false);
    }
  };

  const shareInvite = async () => {
    if (!createdData) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: config.appName,
          text: `${config.appName} — ${createdData.inviteCode}`,
          url: createdData.joinUrl,
        });
        return;
      } catch {
        // user cancelled share sheet
      }
    }
    await copyText(createdData.joinUrl, 'link');
  };

  return (
    <div className="ls-onboarding mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-center">
      {/* Subtle top language switch */}
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/icon.svg" alt="" className="h-8 w-8 rounded-xl border border-[var(--border)]" />
          <span className="font-display text-sm font-extrabold">{config.appName}</span>
        </div>
        <div className="flex gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
          {(['de', 'en'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              aria-pressed={language === lang} className="min-h-10 min-w-11 rounded-full px-3 text-sm font-extrabold uppercase"
              style={{
                background: language === lang ? 'var(--primary-soft)' : 'transparent',
                color: language === lang ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {step === 'welcome' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="ls-card-elevated overflow-hidden p-6 text-center"
        >
          <CosmosBannerIllustration className="mx-auto w-full max-w-[320px]" />

          {/* Two mascots drifting gently toward one another */}
          <div className="relative -mt-6 mb-5 flex items-center justify-center gap-2">
            <motion.div
              initial={{ x: -24 }}
              animate={{ x: 0 }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
            >
              <Mascot animal="cat" color="#C65D7B" pose="happy" size={88} label="Partner A mascot" />
            </motion.div>
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.9, type: 'spring', stiffness: 260 }}
              className="-mx-2 mb-6"
            >
              <Heart className="h-6 w-6 fill-[var(--primary)] text-[var(--primary)]" />
            </motion.div>
            <motion.div
              initial={{ x: 24 }}
              animate={{ x: 0 }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
            >
              <Mascot animal="cat" color="#B9A5DF" accessory="bow" pose="happy" size={88} label="Partner B mascot" />
            </motion.div>
          </div>

          <h1 className="text-balance text-[1.7rem] leading-tight font-extrabold">{dict.onboarding.heroLine}</h1>

          <p className="mt-3 text-pretty text-[15px] leading-relaxed text-[var(--text-muted)]">
            {dict.onboarding.heroSub}
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              data-testid="onboarding-create"
              className="ls-btn-primary w-full"
              onClick={() => {
                setError(null);
                setStep('create');
              }}
            >
              {dict.onboarding.createRoom}
            </button>
            <button
              type="button"
              data-testid="onboarding-join"
              className="ls-btn-secondary w-full"
              onClick={() => {
                setError(null);
                setStep('join');
              }}
            >
              {dict.onboarding.joinRoom}
            </button>
            <button
              type="button"
              className="min-h-11 inline-flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--text-muted)] hover:text-[var(--text)]"
              onClick={() => {
                setError(null);
                setStep('recover');
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
              {dict.onboarding.recoverDevice}
            </button>
          </div>
        </motion.div>
      )}

      {(step === 'create' || step === 'join') && (
        <motion.form
          onSubmit={step === 'create' ? handleCreate : handleJoin}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="ls-card-elevated p-6"
        >
          <button
            type="button"
            onClick={() => setStep('welcome')}
            className="mb-3 text-sm font-bold text-[var(--text-muted)]"
          >
            ← {dict.common.back}
          </button>

          <h1 className="text-xl font-extrabold">
            {step === 'create' ? dict.onboarding.createRoom : dict.onboarding.joinRoom}
          </h1>

          <div className="my-4 flex justify-center">
            <Mascot animal={mascot} color={color} accessory={accessory} pose="happy" size={96} />
          </div>

          {step === 'join' && (
            <label className="mb-5 block">
              <span className="mb-1.5 block text-sm font-bold">{dict.onboarding.inviteCode}</span>
              <input
                type="text"
                required
                data-testid="invite-code-input"
                value={inviteInput}
                onChange={(e) => setInviteInput(normalizeInvitationCode(e.target.value))}
                placeholder={dict.onboarding.invitePlaceholder}
                autoCapitalize="characters"
                autoComplete="off"
                className="ls-input text-center font-display text-lg font-extrabold tracking-widest uppercase"
              />
            </label>
          )}

          <label className="mb-5 block">
            <span className="mb-1.5 block text-sm font-bold">{dict.onboarding.displayName}</span>
            <input
              type="text"
              required
              maxLength={30}
              data-testid="display-name-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={dict.onboarding.displayNamePlaceholder}
              className="ls-input"
            />
          </label>

          <div className="mb-4">
            <span className="mb-2 block text-sm font-bold">{dict.onboarding.yourColor}</span>
            <div className="grid max-w-xs grid-cols-5 justify-items-center gap-y-3 py-1">
              {PERSONAL_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={hex}
                  aria-pressed={color === hex}
                  className="h-9 w-9 rounded-full border-2 transition-transform"
                  style={{
                    background: hex,
                    borderColor: color === hex ? 'var(--ink)' : 'transparent',
                    transform: color === hex ? 'scale(1.12)' : 'scale(1)',
                  }}
                />
              ))}
            </div>
          </div>

          <div className="mb-4">
            <span className="mb-2 block text-sm font-bold">{dict.onboarding.yourMascot}</span>
            <div className="flex flex-wrap gap-2">
              {MASCOT_ANIMALS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMascot(m)}
                  className="ls-chip"
                  data-active={mascot === m}
                >
                  {dict.mascots[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4">
            <span className="mb-2 block text-sm font-bold">{dict.onboarding.yourAccessory}</span>
            <div className="flex flex-wrap gap-2">
              {MASCOT_ACCESSORIES.map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => setAccessory(acc)}
                  className="ls-chip"
                  data-active={accessory === acc}
                >
                  {dict.accessories[acc]}
                </button>
              ))}
            </div>
          </div>

          {step === 'create' && (
            <>
              <label className="mb-5 block">
                <span className="mb-1.5 block text-sm font-bold">
                  {dict.onboarding.roomName}{' '}
                  <span className="font-normal text-[var(--text-muted)]">({dict.common.optional})</span>
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder={dict.onboarding.roomNamePlaceholder}
                  className="ls-input"
                />
              </label>

              <label className="mb-5 block">
                <span className="mb-1.5 block text-sm font-bold">
                  {dict.onboarding.relationshipStart}{' '}
                  <span className="font-normal text-[var(--text-muted)]">({dict.common.optional})</span>
                </span>
                <input
                  type="date"
                  value={relationshipStart}
                  onChange={(e) => setRelationshipStart(e.target.value)}
                  className="ls-input"
                />
              </label>
            </>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm font-semibold"
              style={{ color: 'var(--danger)' }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            data-testid={step === 'create' ? 'create-submit' : 'join-submit'}
            className="ls-btn-primary w-full"
          >
            {loading
              ? dict.common.loading
              : step === 'create'
                ? dict.onboarding.createSubmit
                : dict.onboarding.joinSubmit}
          </button>
        </motion.form>
      )}

      {step === 'created' && createdData && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ls-card-elevated space-y-5 p-6"
        >
          <div className="text-center">
            <Mascot animal={createdData.myMascot} color={createdData.myColor} accessory={createdData.myAccessory} pose="wave" size={88} className="mx-auto" />
            <h1 className="mt-2 text-xl font-extrabold">{dict.onboarding.inviteTitle}</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{dict.onboarding.inviteHint}</p>
          </div>

          <div className="rounded-2xl border-2 border-dashed border-[var(--primary)] bg-[var(--bg)] p-4 text-center">
            <div
              data-testid="generated-invite-code"
              className="font-display text-2xl font-extrabold tracking-widest select-all"
            >
              {createdData.inviteCode}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                className="ls-btn-soft text-xs"
                onClick={() => copyText(createdData.inviteCode, 'code')}
              >
                {copiedKey === 'code' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {dict.onboarding.copyCode}
              </button>
              <button
                type="button"
                className="ls-btn-soft text-xs"
                onClick={() => copyText(createdData.joinUrl, 'link')}
              >
                <Link2 className="h-4 w-4" />
                {dict.onboarding.copyLink}
              </button>
              <button
                type="button"
                className="ls-btn-soft text-xs"
                onClick={shareInvite}
              >
                <Share2 className="h-4 w-4" />
                {dict.onboarding.shareInvite}
              </button>
              <button
                type="button"
                className="ls-btn-secondary text-xs"
                onClick={handleRotateInvite}
                disabled={loading}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {dict.onboarding.rotateInvite}
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
            <h2 className="text-sm font-extrabold">{dict.onboarding.recoverySavedTitle}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {dict.onboarding.recoverySavedText}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-1.5 font-mono text-xs sm:grid-cols-2">
              {createdData.recoveryCodes.map((c) => (
                <div
                  key={c}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-center font-bold select-all"
                >
                  {c}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="ls-btn-secondary mt-3 w-full text-xs"
              onClick={() => copyText(createdData.recoveryCodes.join('\n'), 'recovery')}
            >
              <Copy className="h-3.5 w-3.5" />
              {dict.common.copy}
            </button>
          </div>

          <button
            type="button"
            data-testid="enter-home-btn"
            className="ls-btn-primary w-full"
            onClick={onComplete}
          >
            {dict.onboarding.recoveryAcknowledge} →
          </button>
        </motion.div>
      )}

      {step === 'joined' && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="ls-card-elevated space-y-5 p-6 text-center"
        >
          <div className="flex items-center justify-center gap-1">
            <motion.div initial={{ x: -30 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 180 }}>
              <Mascot animal="cat" color="#B9A5DF" pose="hug" size={82} />
            </motion.div>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.25, type: 'spring', stiffness: 300 }}
            >
              <Heart className="h-7 w-7 fill-[var(--primary)] text-[var(--primary)]" />
            </motion.div>
            <motion.div initial={{ x: 30 }} animate={{ x: 0 }} transition={{ type: 'spring', stiffness: 180 }}>
              <Mascot animal={mascot} color={color} accessory={accessory} pose="hug" size={82} />
            </motion.div>
          </div>

          <div>
            <h1 className="text-2xl font-extrabold">{dict.onboarding.welcomeJoined}</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{dict.onboarding.welcomeJoinedSub}</p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4 text-left">
            <h2 className="text-sm font-extrabold">{dict.onboarding.recoverySavedTitle}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {dict.onboarding.recoverySavedText}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-1.5 font-mono text-xs sm:grid-cols-2">
              {joinedRecoveryCodes.map((c) => (
                <div
                  key={c}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-center font-bold select-all"
                >
                  {c}
                </div>
              ))}
            </div>
            <button
              type="button"
              className="ls-btn-secondary mt-3 w-full text-xs"
              onClick={() => copyText(joinedRecoveryCodes.join('\n'), 'recovery')}
            >
              <Copy className="h-3.5 w-3.5" />
              {dict.common.copy}
            </button>
          </div>

          <button
            type="button"
            data-testid="enter-home-btn"
            className="ls-btn-primary w-full"
            onClick={onComplete}
          >
            {dict.onboarding.enterHome}
          </button>
        </motion.div>
      )}

      {step === 'recover' && (
        <motion.form
          onSubmit={handleRecover}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="ls-card-elevated p-6"
        >
          <button
            type="button"
            onClick={() => setStep('welcome')}
            className="mb-3 text-sm font-bold text-[var(--text-muted)]"
          >
            ← {dict.common.back}
          </button>
          <h1 className="text-xl font-extrabold">{dict.onboarding.recoverTitle}</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">{dict.onboarding.recoverHint}</p>

          <label className="mt-5 mb-4 block">
            <span className="mb-1.5 block text-sm font-bold">{dict.onboarding.recoverInput}</span>
            <input
              type="text"
              required
              value={recoverInput}
              onChange={(e) => setRecoverInput(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              autoComplete="off"
              className="ls-input text-center font-mono text-base font-bold tracking-wider"
            />
          </label>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-2xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-sm font-semibold"
              style={{ color: 'var(--danger)' }}
            >
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="ls-btn-primary w-full">
            {loading ? dict.common.loading : dict.onboarding.recoverSubmit}
          </button>
        </motion.form>
      )}
    </div>
  );
}
