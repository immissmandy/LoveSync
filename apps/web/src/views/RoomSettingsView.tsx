import {DeviceTools} from './DeviceTools.js';
import { useState } from 'react';
import {
  ChevronRight,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Smartphone,
  Trash2,
  Sun,
  Moon,
  Monitor,
  ShieldCheck,
} from 'lucide-react';
import {
  MASCOT_ACCESSORIES,
  MASCOT_ANIMALS,
  PERSONAL_COLORS,
  ROOM_DECORATIONS,
  type BootstrapDTO,
  type MascotAccessory,
  type MascotAnimal,
  type PersonalColor,
  type RoomDecoration,
  type ThemeChoice,
} from '@lovesync/shared';
import { Mascot } from '../art/Mascot.js';
import { ConfirmDialog, Sheet } from '../components/Ui.js';
import { apiFetch } from '../lib/api.js';
import {
  deriveE2eeKey,
  generateE2eeSalt,
  getActiveE2eeKey,
  setActiveE2eeKey,
} from '../lib/e2ee.js';
import type { Dictionary } from '../lib/i18n.js';
import { useUiStore } from '../lib/store.js';

export function RoomSettingsView({
  data,
  dict,
  onUpdated,
  onLeftOrDeleted,
  autoFocusReunion = false,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onUpdated: () => void;
  onLeftOrDeleted: () => void;
  autoFocusReunion?: boolean;
}) {
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    reducedMotion,
    setReducedMotion,
    pushToast,
    notifyE2eeChanged,
  } = useUiStore();

  const [displayName, setDisplayName] = useState(data.me.displayName);
  const [myTimezone, setMyTimezone] = useState(data.me.timezone || data.room.settings.timezone);
  const [color, setColor] = useState<PersonalColor>(data.me.color as PersonalColor);
  const [mascot, setMascot] = useState<MascotAnimal>(data.me.mascot);
  const [accessory, setAccessory] = useState<MascotAccessory>(data.me.accessory);
  const [e2eePass, setE2eePass] = useState('');
  const [e2eeBusy, setE2eeBusy] = useState(false);

  const [roomName, setRoomName] = useState(data.room.settings.roomName ?? '');
  const [relStart, setRelStart] = useState(
    data.room.settings.relationshipStart ? data.room.settings.relationshipStart.slice(0, 10) : '',
  );
  const [timezone, setTimezone] = useState(data.room.settings.timezone);
  const [decoration, setDecoration] = useState<RoomDecoration>(data.room.settings.decoration);

  const [reunionLabel, setReunionLabel] = useState(data.room.reunion?.label ?? '');
  const [reunionDate, setReunionDate] = useState(
    data.room.reunion ? data.room.reunion.targetDate.slice(0, 16) : '',
  );

  const [installOpen, setInstallOpen] = useState(false);
  const [codesModal, setCodesModal] = useState<string[] | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const saveProfile = async () => {
    await apiFetch('/api/me', {
      method: 'PATCH',
      body: JSON.stringify({
        displayName: displayName.trim() || data.me.displayName,
        color,
        mascot,
        accessory,
        language,
        theme,
        reducedMotion,
        timezone: myTimezone.trim() || 'Europe/Berlin',
      }),
    });
    pushToast(dict.common.save, 'success');
    onUpdated();
  };

  const e2eeActive = Boolean(data.room.settings.e2eeEnabled && data.room.settings.e2eeSalt);
  const e2eeUnlocked = Boolean(getActiveE2eeKey(data.room.id));

  const enableE2ee = async () => {
    if (e2eePass.length < 8) return;
    setE2eeBusy(true);
    try {
      const salt = generateE2eeSalt();
      const key = await deriveE2eeKey(e2eePass, salt);
      await apiFetch('/api/room', {
        method: 'PATCH',
        body: JSON.stringify({ e2eeEnabled: true, e2eeSalt: salt }),
      });
      setActiveE2eeKey(data.room.id, key);
      notifyE2eeChanged();
      setE2eePass('');
      pushToast(dict.room.e2eeStatusOn, 'success');
      onUpdated();
    } finally {
      setE2eeBusy(false);
    }
  };

  const unlockE2ee = async () => {
    if (!data.room.settings.e2eeSalt || e2eePass.length < 1) return;
    setE2eeBusy(true);
    try {
      const key = await deriveE2eeKey(e2eePass, data.room.settings.e2eeSalt);
      setActiveE2eeKey(data.room.id, key);
      notifyE2eeChanged();
      setE2eePass('');
      pushToast(dict.room.e2eeStatusOn, 'success');
    } finally {
      setE2eeBusy(false);
    }
  };

  const lockE2ee = () => {
    setActiveE2eeKey(data.room.id, null);
    notifyE2eeChanged();
    pushToast(dict.room.e2eeStatusLocked, 'soft');
  };

  const disableE2ee = async () => {
    await apiFetch('/api/room', {
      method: 'PATCH',
      body: JSON.stringify({ e2eeEnabled: false }),
    });
    setActiveE2eeKey(data.room.id, null);
    notifyE2eeChanged();
    pushToast(dict.room.e2eeStatusOff, 'soft');
    onUpdated();
  };

  const changeTheme = async (choice: ThemeChoice) => {
    setTheme(choice);
    apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ theme: choice }) }).catch(() => {});
  };

  const changeLanguage = async (lang: 'de' | 'en') => {
    setLanguage(lang);
    apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ language: lang }) }).catch(() => {});
  };

  const changeReducedMotion = async (val: boolean) => {
    setReducedMotion(val);
    apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ reducedMotion: val }) }).catch(() => {});
  };

  const saveRoomAndReunion = async () => {
    await apiFetch('/api/room', {
      method: 'PATCH',
      body: JSON.stringify({
        roomName: roomName.trim() || null,
        relationshipStart: relStart ? new Date(`${relStart}T12:00:00Z`).toISOString() : null,
        timezone: timezone.trim() || 'Europe/Berlin',
        decoration,
      }),
    });
    if (!reunionDate) {
      await apiFetch('/api/reunion', { method: 'DELETE' });
    } else {
      await apiFetch('/api/reunion', {
        method: 'PUT',
        body: JSON.stringify({
          label: reunionLabel.trim() || undefined,
          targetDate: new Date(reunionDate).toISOString(),
        }),
      });
    }
    pushToast(dict.common.save, 'success');
    onUpdated();
  };

  const regenerateCodes = async () => {
    const res = await apiFetch<{ recoveryCodes: string[] }>('/api/recovery/regenerate', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setCodesModal(res.recoveryCodes);
  };

  const leaveRoom = async () => {
    await apiFetch('/api/room/leave', { method: 'POST', body: JSON.stringify({}) });
    setLeaveOpen(false);
    onLeftOrDeleted();
  };

  const deleteRoom = async () => {
    if (deleteConfirm !== 'DELETE') return;
    await apiFetch('/api/room', { method: 'DELETE', body: JSON.stringify({ confirm: 'DELETE' }) });
    setDeleteOpen(false);
    onLeftOrDeleted();
  };

  return (
    <div className="space-y-6">
      <header className="px-1 pt-1">
        <p className="font-hand text-2xl leading-none text-[var(--primary)]">
          {data.room.settings.roomName || 'LoveSync'}
        </p>
        <h1 className="mt-0.5 text-[28px] font-extrabold tracking-tight">{dict.room.title}</h1>
      </header>
      <DeviceTools/>

      {/* --- Profile Folio (Mascot Portrait + inline customization) --- */}
      <section className="ls-folio">
        <div
          className="paper-dots flex items-center gap-4 px-5 py-5"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div
            className="grid h-24 w-24 shrink-0 place-items-center rounded-full border-2 bg-[var(--surface)]"
            style={{ borderColor: color }}
          >
            <Mascot animal={mascot} color={color} accessory={accessory} pose="happy" size={82} />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {dict.room.profileSection}
            </span>
            <input
              type="text"
              maxLength={30}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="ls-input min-h-[42px] bg-[var(--surface)]"
              aria-label={dict.onboarding.displayName}
            />
          </div>
        </div>

        <div className="ls-folio-row space-y-2.5">
          <div className="grid w-fit grid-cols-5 gap-2.5">
            {PERSONAL_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                className="h-7 w-7 rounded-full border-2 transition-transform"
                style={{
                  background: hex,
                  borderColor: color === hex ? 'var(--ink)' : 'transparent',
                  transform: color === hex ? 'scale(1.15)' : undefined,
                }}
                aria-label={hex}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2 py-0.5">
            {MASCOT_ANIMALS.map((m) => (
              <button key={m} type="button" className="ls-chip shrink-0" data-active={mascot === m} onClick={() => setMascot(m)}>
                {dict.mascots[m]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 py-0.5">
            {MASCOT_ACCESSORIES.map((a) => (
              <button key={a} type="button" className="ls-chip shrink-0" data-active={accessory === a} onClick={() => setAccessory(a)}>
                {dict.accessories[a]}
              </button>
            ))}
          </div>
          <label className="block pt-1">
            <span className="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">{dict.room.myTimezoneLabel}</span>
            <input
              type="text"
              value={myTimezone}
              onChange={(e) => setMyTimezone(e.target.value)}
              className="ls-input min-h-[40px]"
            />
          </label>
        </div>

        <div className="ls-folio-row flex justify-end bg-[var(--bg-subtle)]/60">
          <button type="button" className="ls-btn-primary min-h-[40px] px-5 text-sm" onClick={saveProfile}>
            {dict.common.save}
          </button>
        </div>
      </section>

      {/* --- Appearance & Language Folio --- */}
      <section className="space-y-2">
        <h2 className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {dict.room.appearanceSection}
        </h2>
        <div className="ls-folio">
          <div className="ls-folio-row">
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--bg)] p-1 border border-[var(--border)]">
              {(
                [
                  { id: 'light', label: dict.room.themeLight, icon: Sun },
                  { id: 'dark', label: dict.room.themeDark, icon: Moon },
                  { id: 'system', label: dict.room.themeSystem, icon: Monitor },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`theme-${opt.id}`}
                    onClick={() => changeTheme(opt.id)}
                    className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors"
                    style={{
                      background: active ? 'var(--primary-soft)' : 'transparent',
                      color: active ? 'var(--text)' : 'var(--text-muted)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ls-folio-row flex items-center justify-between gap-3">
            <span className="text-sm font-bold">{dict.room.languageLabel}</span>
            <div className="flex gap-1.5">
              <button type="button" className="ls-chip" data-active={language === 'de'} onClick={() => changeLanguage('de')}>
                Deutsch
              </button>
              <button type="button" className="ls-chip" data-active={language === 'en'} onClick={() => changeLanguage('en')}>
                English
              </button>
            </div>
          </div>

          <label className="ls-folio-row flex cursor-pointer items-center justify-between gap-3">
            <span className="text-sm font-bold">{dict.room.reducedMotion}</span>
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(e) => changeReducedMotion(e.target.checked)}
              className="h-5 w-5 accent-[var(--primary)]"
            />
          </label>
        </div>
      </section>

      {/* --- Shared Room & Reunion Folio --- */}
      <section className="space-y-2" id="reunion-section">
        <h2 className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {dict.room.roomSection} &amp; {dict.home.reunionTitle}
        </h2>
        <div className="ls-folio">
          <div className="ls-folio-row space-y-2.5">
            <input
              type="text"
              maxLength={40}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder={dict.onboarding.roomName}
              className="ls-input"
            />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">{dict.onboarding.relationshipStart}</span>
                <input type="date" value={relStart} onChange={(e) => setRelStart(e.target.value)} className="ls-input" />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[var(--text-muted)]">{dict.room.timezoneLabel}</span>
                <input type="text" value={timezone} onChange={(e) => setTimezone(e.target.value)} className="ls-input" />
              </label>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {ROOM_DECORATIONS.map((dec) => (
                <button key={dec} type="button" className="ls-chip shrink-0" data-active={decoration === dec} onClick={() => setDecoration(dec)}>
                  {dict.decorations[dec]}
                </button>
              ))}
            </div>
          </div>

          <div className="ls-folio-row space-y-2.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {dict.room.reunionSection}
            </span>
            <input
              type="text"
              maxLength={60}
              value={reunionLabel}
              onChange={(e) => setReunionLabel(e.target.value)}
              placeholder={dict.room.reunionLabel}
              className="ls-input"
            />
            <input
              type="datetime-local"
              autoFocus={autoFocusReunion}
              value={reunionDate}
              onChange={(e) => setReunionDate(e.target.value)}
              className="ls-input"
            />
          </div>

          <div className="ls-folio-row flex justify-end bg-[var(--bg-subtle)]/60">
            <button type="button" className="ls-btn-primary min-h-[40px] px-5 text-sm" onClick={saveRoomAndReunion}>
              {dict.common.save}
            </button>
          </div>
        </div>
      </section>

      {/* --- Optional Client-Side E2EE Folio --- */}
      <section className="space-y-2">
        <h2 className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {dict.room.e2eeTitle}
        </h2>
        <div className="ls-folio">
          <div className="ls-folio-row space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-muted)]">{dict.room.e2eeDesc}</span>
            </div>
            <span
              className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold"
              style={{
                background: e2eeActive ? (e2eeUnlocked ? 'var(--mint)' : 'var(--butter)') : 'var(--bg)',
                color: e2eeActive ? (e2eeUnlocked ? 'var(--mint-ink)' : 'var(--butter-ink)') : 'var(--text-muted)',
              }}
            >
              {e2eeActive
                ? e2eeUnlocked
                  ? dict.room.e2eeStatusOn
                  : dict.room.e2eeStatusLocked
                : dict.room.e2eeStatusOff}
            </span>

            {(!e2eeActive || !e2eeUnlocked) && (
              <input
                type="password"
                value={e2eePass}
                onChange={(e) => setE2eePass(e.target.value)}
                placeholder={dict.room.e2eePassphrasePlaceholder}
                autoComplete="off"
                className="ls-input"
              />
            )}

            <div className="flex flex-wrap gap-2">
              {!e2eeActive && (
                <button
                  type="button"
                  disabled={e2eeBusy || e2eePass.length < 8}
                  className="ls-btn-primary text-xs min-h-[40px]"
                  onClick={enableE2ee}
                >
                  {dict.room.e2eeEnable}
                </button>
              )}
              {e2eeActive && !e2eeUnlocked && (
                <button
                  type="button"
                  disabled={e2eeBusy || e2eePass.length < 1}
                  className="ls-btn-primary text-xs min-h-[40px]"
                  onClick={unlockE2ee}
                >
                  {dict.room.e2eeUnlock}
                </button>
              )}
              {e2eeActive && e2eeUnlocked && (
                <button type="button" className="ls-btn-secondary text-xs min-h-[40px]" onClick={lockE2ee}>
                  {dict.room.e2eeLock}
                </button>
              )}
              {e2eeActive && (
                <button type="button" className="ls-btn-secondary text-xs min-h-[40px]" onClick={disableE2ee}>
                  {dict.room.e2eeDisable}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* --- Quiet Utilities & Privacy Folio --- */}
      <section className="space-y-2">
        <h2 className="px-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {dict.room.securitySection}
        </h2>
        <div className="ls-folio">
          <button
            type="button"
            onClick={() => setInstallOpen(true)}
            className="ls-folio-row flex w-full items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <span className="flex items-center gap-3 text-sm font-bold">
              <Smartphone className="h-4 w-4 text-[var(--primary)]" />
              {dict.room.installTitle}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          </button>

          <button
            type="button"
            onClick={regenerateCodes}
            className="ls-folio-row flex w-full items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <span className="flex items-center gap-3 text-sm font-bold">
              <KeyRound className="h-4 w-4 text-[var(--text-muted)]" />
              {dict.room.regenerateCodes}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          </button>

          <a
            href="/api/room/export"
            className="ls-folio-row flex w-full items-center justify-between gap-3 text-left no-underline transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: 'var(--text)' }}
          >
            <span className="flex items-center gap-3 text-sm font-bold">
              <Download className="h-4 w-4 text-[var(--text-muted)]" />
              {dict.room.exportData}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          </a>

          <button
            type="button"
            onClick={() => setLeaveOpen(true)}
            className="ls-folio-row flex w-full items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <span className="flex items-center gap-3 text-sm font-bold">
              <LogOut className="h-4 w-4 text-[var(--text-muted)]" />
              {dict.room.leaveRoom}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          </button>

          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="ls-folio-row flex w-full items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--danger-soft)]/50"
            style={{ color: 'var(--danger)' }}
          >
            <span className="flex items-center gap-3 text-sm font-bold">
              <Trash2 className="h-4 w-4" />
              {dict.room.deleteRoom}
            </span>
            <ChevronRight className="h-4 w-4 opacity-70" />
          </button>
        </div>

        <p className="flex items-start gap-2 px-2 pt-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
          <span>{dict.room.securityNote} {dict.room.noPushNote}</span>
        </p>
      </section>

      {/* Modals */}
      <Sheet open={installOpen} onClose={() => setInstallOpen(false)} title={dict.room.installTitle}>
        <ol className="list-decimal space-y-3 pl-5 text-sm">
          {dict.room.installSteps.map((s) => (
            <li key={s} className="leading-relaxed">{s}</li>
          ))}
        </ol>
      </Sheet>

      <Sheet open={Boolean(codesModal)} onClose={() => setCodesModal(null)} title={dict.onboarding.recoverySavedTitle}>
        <p className="mb-3 text-xs text-[var(--text-muted)]">{dict.onboarding.recoverySavedText}</p>
        <div className="grid grid-cols-1 gap-2 font-mono text-xs sm:grid-cols-2">
          {codesModal?.map((c) => (
            <div key={c} className="select-all rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-center font-bold">
              {c}
            </div>
          ))}
        </div>
        <button
          type="button"
          className="ls-btn-primary mt-4 w-full"
          onClick={() => {
            if (codesModal) {
              navigator.clipboard?.writeText(codesModal.join('\n')).then(() => pushToast(dict.common.copied, 'success'));
            }
          }}
        >
          <Copy className="h-4 w-4" />
          {dict.common.copy}
        </button>
      </Sheet>

      <ConfirmDialog
        open={leaveOpen}
        title={dict.room.leaveRoom}
        description={dict.room.leaveConfirm}
        confirmLabel={dict.common.confirm}
        cancelLabel={dict.common.cancel}
        danger
        onCancel={() => setLeaveOpen(false)}
        onConfirm={leaveRoom}
      />

      <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title={dict.room.deleteRoom}>
        <p className="mb-3 text-sm text-[var(--text-muted)]">{dict.room.deleteConfirmText}</p>
        <input
          type="text"
          value={deleteConfirm}
          onChange={(e) => setDeleteConfirm(e.target.value)}
          placeholder="DELETE"
          className="ls-input mb-4 font-mono font-bold"
        />
        <div className="flex justify-end gap-2">
          <button type="button" className="ls-btn-secondary" onClick={() => setDeleteOpen(false)}>
            {dict.common.cancel}
          </button>
          <button
            type="button"
            disabled={deleteConfirm !== 'DELETE'}
            className="ls-btn-primary"
            style={{ background: 'var(--danger)', color: '#FFFFFF' }}
            onClick={deleteRoom}
          >
            {dict.common.delete}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
