import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Lock, Sparkles } from 'lucide-react';
import {
  PUZZLE_PRESETS,
  puzzleProgress,
  type BootstrapDTO,
  type PuzzlePresetId,
  type PuzzleSessionDTO,
} from '@lovesync/shared';
import { getPuzzlePresetDataUrl } from '../art/PuzzleArt.js';
import { SubpageHeader } from '../components/Ui.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

export function PuzzleView({
  data,
  dict,
  onBack,
}: {
  data: BootstrapDTO;
  dict: Dictionary;
  onBack: () => void;
}) {
  const { pushToast, triggerHeartBurst } = useUiStore();
  const [puzzles, setPuzzles] = useState<PuzzleSessionDTO[]>([]);
  const [active, setActive] = useState<PuzzleSessionDTO | null>(null);
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [size, setSize] = useState<3 | 4 | 5>(3);
  const [preset, setPreset] = useState<PuzzlePresetId>('starryCats');
  const [showCreate, setShowCreate] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    apiFetch<{ puzzles: PuzzleSessionDTO[] }>('/api/puzzles')
      .then((res) => {
        setPuzzles(res.puzzles);
        if (res.puzzles[0]) setActive(res.puzzles[0]);
        else setShowCreate(true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!active?.id) return;
    const socket = getSocket();
    const sessionId = active.id;
    socket.emit('puzzle:join', { sessionId });

    const onState = ({ puzzle }: { puzzle: PuzzleSessionDTO }) => {
      if (puzzle.id === sessionId) {
        setActive(puzzle);
      }
      setPuzzles((prev) => {
        const exists = prev.some((p) => p.id === puzzle.id);
        return exists ? prev.map((p) => (p.id === puzzle.id ? puzzle : p)) : [puzzle, ...prev];
      });
    };
    const onCompleted = ({ puzzle }: { puzzle: PuzzleSessionDTO }) => {
      if (puzzle.id === sessionId) {
        setActive(puzzle);
        setSelectedTileId(null);
        triggerHeartBurst();
        pushToast(dict.puzzle.completedTitle, 'success');
      }
    };

    socket.on('puzzle:state', onState);
    socket.on('puzzle:completed', onCompleted);
    return () => {
      socket.off('puzzle:state', onState);
      socket.off('puzzle:completed', onCompleted);
    };
  }, [active?.id, dict.puzzle.completedTitle, pushToast, triggerHeartBurst]);

  const startPuzzle = async (attachmentId?: string) => {
    const res = await apiFetch<{ puzzle: PuzzleSessionDTO }>('/api/puzzles', {
      method: 'POST',
      body: JSON.stringify({
        size,
        presetId: attachmentId ? undefined : preset,
        attachmentId,
        title: attachmentId ? dict.puzzle.uploadPhoto : dict.puzzle.presetNames[preset],
      }),
    });
    setPuzzles((prev) => [res.puzzle, ...prev]);
    setActive(res.puzzle);
    setSelectedTileId(null);
    setShowCreate(false);
  };

  const handleUploadPhoto = async (file: File) => {
    try {
      const up = await uploadPrivateImage(file, 'puzzle', file.name);
      await startPuzzle(up.attachment.id);
    } catch {
      pushToast(dict.chat.uploadFailed, 'error');
    }
  };

  const handleTileTap = (tileId: number, lockedBy: string | null) => {
    if (!active || active.status === 'completed') return;
    const socket = getSocket();
    if (lockedBy && lockedBy !== data.me.id) {
      pushToast(dict.puzzle.lockedByPartner, 'soft');
      return;
    }

    if (selectedTileId === null) {
      setSelectedTileId(tileId);
      socket.emit('puzzle:lock', { sessionId: active.id, tileId });
      return;
    }
    if (selectedTileId === tileId) {
      setSelectedTileId(null);
      socket.emit('puzzle:unlock', { sessionId: active.id, tileId });
      return;
    }

    const first = selectedTileId;
    setSelectedTileId(null);
    socket.emit('puzzle:swap', { sessionId: active.id, tileIdA: first, tileIdB: tileId }, (res) => {
      if (!res?.ok) {
        pushToast(dict.puzzle.lockedByPartner, 'soft');
      }
    });
  };

  const imgSrc = active
    ? active.attachment
      ? active.attachment.url
      : getPuzzlePresetDataUrl(active.presetId ?? 'starryCats')
    : null;

  const progress = active ? puzzleProgress(active.tiles) : null;

  return (
    <div className="space-y-4">
      <SubpageHeader
        title={dict.puzzle.title}
        onBack={onBack}
        backLabel={dict.common.back}
        action={
          <button type="button" className="ls-btn-soft text-xs min-h-[40px]" onClick={() => setShowCreate((s) => !s)}>
            <Plus className="h-4 w-4" />
            {dict.puzzle.newPuzzle}
          </button>
        }
      />

      {showCreate && (
        <section className="ls-card space-y-4 p-4">
          <div>
            <span className="mb-2 block text-xs font-bold text-[var(--text-muted)]">{dict.puzzle.difficulty}</span>
            <div className="flex gap-2">
              {([3, 4, 5] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSize(n)}
                  className="ls-chip"
                  data-active={size === n}
                >
                  {n}×{n}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold text-[var(--text-muted)]">{dict.puzzle.motif}</span>
            <div className="grid grid-cols-4 gap-2">
              {PUZZLE_PRESETS.map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setPreset(pid)}
                  className="overflow-hidden rounded-2xl border-2 transition-transform"
                  style={{ borderColor: preset === pid ? 'var(--primary)' : 'var(--border)' }}
                >
                  <img src={getPuzzlePresetDataUrl(pid)} alt={dict.puzzle.presetNames[pid]} className="aspect-square w-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" data-testid="puzzle-create-submit" className="ls-btn-primary flex-1" onClick={() => startPuzzle()}>
              {dict.puzzle.newPuzzle}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadPhoto(file);
                e.target.value = '';
              }}
            />
            <button type="button" className="ls-btn-secondary" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="h-4 w-4" />
              {dict.puzzle.uploadPhoto}
            </button>
          </div>
        </section>
      )}

      {puzzles.length > 1 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {puzzles.slice(0, 8).map((p) => (
            <button
              key={p.id}
              type="button"
              className="ls-chip shrink-0"
              data-active={active?.id === p.id}
              onClick={() => {
                setActive(p);
                setSelectedTileId(null);
              }}
            >
              {p.title} ({p.size}×{p.size})
            </button>
          ))}
        </div>
      )}

      {active && imgSrc && progress && (
        <div className="ls-card-elevated space-y-3 p-4">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>{active.moves} {dict.puzzle.moves}</span>
            <span>{progress.correct}/{progress.total} {dict.puzzle.progress} ({progress.percent}%)</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${progress.percent}%`, background: 'var(--primary)' }}
            />
          </div>

          <p className="text-center text-xs text-[var(--text-muted)]">{dict.puzzle.hint}</p>

          <div
            data-testid="puzzle-board"
            className="mx-auto grid aspect-square w-full max-w-[400px] gap-1 rounded-2xl bg-[var(--border)] p-1.5"
            style={{ gridTemplateColumns: `repeat(${active.size}, 1fr)` }}
          >
            {[...active.tiles]
              .sort((a, b) => a.position - b.position)
              .map((tile) => {
                const origRow = Math.floor(tile.tileId / active.size);
                const origCol = tile.tileId % active.size;
                const isSelected = selectedTileId === tile.tileId;
                const isPartnerLocked = Boolean(tile.lockedBy && tile.lockedBy !== data.me.id);
                const isRightPlace = tile.tileId === tile.position;

                return (
                  <button
                    key={tile.tileId}
                    type="button"
                    data-testid={`puzzle-tile-${tile.tileId}`}
                    onClick={() => handleTileTap(tile.tileId, tile.lockedBy)}
                    className="relative overflow-hidden rounded-xl border-2 transition-transform active:scale-95"
                    style={{
                      backgroundImage: `url("${imgSrc}")`,
                      backgroundSize: `${active.size * 100}% ${active.size * 100}%`,
                      backgroundPosition: `${(origCol / (active.size - 1)) * 100}% ${(origRow / (active.size - 1)) * 100}%`,
                      borderColor: isSelected
                        ? 'var(--primary)'
                        : isPartnerLocked
                          ? data.partner?.color ?? '#B9A5DF'
                          : isRightPlace
                            ? '#55A888'
                            : 'transparent',
                      transform: isSelected ? 'scale(0.95)' : undefined,
                    }}
                    aria-label={`Tile ${tile.tileId + 1}`}
                  >
                    {isPartnerLocked && (
                      <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/50 text-white">
                        <Lock className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          {active.status === 'completed' && (
            <div className="rounded-2xl bg-[var(--mint)] p-4 text-center" style={{ color: 'var(--mint-ink)' }}>
              <Sparkles className="mx-auto mb-1 h-5 w-5" />
              <div className="font-display text-lg font-extrabold">{dict.puzzle.completedTitle}</div>
              <p className="text-xs font-semibold">{dict.puzzle.completedSub}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
