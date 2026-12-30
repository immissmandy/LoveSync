import type {
  Attachment,
  Drawing,
  DrawingOperation,
  EveningContribution,
  EveningRitual,
  GameSession,
  HeartSignal,
  Memory,
  MemoryStar,
  Message,
  MessageReaction,
  Mood,
  OpenWhenLetter,
  Participant,
  ParticipantSettings,
  ReunionCountdown,
  RoomSettings,
  TimeCapsule,
  DateIdea,
  DateVote,
} from '@prisma/client';
import type {
  AttachmentDTO,
  DateIdeaDTO,
  DrawingDetailDTO,
  DrawingOpDTO,
  DrawingSummaryDTO,
  EveningContributionDTO,
  EveningRitualDTO,
  EveningSymbol,
  HeartSignalDTO,
  Language,
  MascotAccessory,
  MascotAnimal,
  MemoryDTO,
  MemoryKind,
  MemoryStarDTO,
  MessageDTO,
  MoodDTO,
  MoodType,
  OpenWhenCategory,
  OpenWhenLetterDTO,
  ParticipantDTO,
  PuzzlePresetId,
  PuzzleSessionDTO,
  ReunionDTO,
  RoomDecoration,
  RoomSettingsDTO,
  StarSource,
  StickerId,
  ThemeChoice,
  TimeCapsuleDTO,
} from '@lovesync/shared';
import type { PuzzleTileState } from '@lovesync/shared';

export function moodEnumToKey(value: Mood['mood']): MoodType {
  switch (value) {
    case 'HAPPY': return 'happy';
    case 'TIRED': return 'tired';
    case 'CUDDLY': return 'cuddly';
    case 'STRESSED': return 'stressed';
    case 'SAD': return 'sad';
    case 'EXCITED': return 'excited';
    case 'MISS_YOU': return 'missYou';
    case 'NEED_SPACE': return 'needSpace';
  }
}

export function moodKeyToEnum(value: MoodType): Mood['mood'] {
  switch (value) {
    case 'happy': return 'HAPPY';
    case 'tired': return 'TIRED';
    case 'cuddly': return 'CUDDLY';
    case 'stressed': return 'STRESSED';
    case 'sad': return 'SAD';
    case 'excited': return 'EXCITED';
    case 'missYou': return 'MISS_YOU';
    case 'needSpace': return 'NEED_SPACE';
  }
}

export function memoryKindToEnum(kind: MemoryKind): Memory['kind'] {
  return kind.toUpperCase() as Memory['kind'];
}

export function memoryEnumToKind(kind: Memory['kind']): MemoryKind {
  return kind.toLowerCase() as MemoryKind;
}

export function starEnumToSource(source: MemoryStar['source']): StarSource {
  switch (source) {
    case 'LIVE_TOUCH': return 'liveTouch';
    case 'PUZZLE': return 'puzzle';
    case 'DRAWING': return 'drawing';
    case 'EVENING_RITUAL': return 'eveningRitual';
    case 'DAILY_QUESTION': return 'dailyQuestion';
    case 'HIGH_FIVE': return 'highFive';
    case 'CAPSULE': return 'capsule';
    case 'DATE_MATCH': return 'dateMatch';
  }
}

export function mapAttachment(a: Attachment | null | undefined): AttachmentDTO | null {
  if (!a) return null;
  return {
    id: a.id,
    mimeType: a.mimeType,
    sizeBytes: a.sizeBytes,
    width: a.width,
    height: a.height,
    durationSec: a.durationSec ?? null,
    url: `/api/attachments/${a.id}`,
    createdAt: a.createdAt.toISOString(),
  };
}

export function mapOpenWhen(l: OpenWhenLetter): OpenWhenLetterDTO {
  const isOpen = Boolean(l.openedAt);
  return {
    id: l.id,
    createdById: l.createdById,
    category: (l.category ?? 'custom') as OpenWhenCategory,
    prompt: l.prompt,
    design: l.design,
    isOpen,
    openedAt: l.openedAt ? l.openedAt.toISOString() : null,
    message: isOpen ? l.message : null,
    createdAt: l.createdAt.toISOString(),
  };
}

export function mapParticipant(
  p: Participant & { settings?: ParticipantSettings | null },
  onlineIds: Set<string>,
): ParticipantDTO {
  return {
    id: p.id,
    role: p.role === 'CREATOR' ? 'creator' : 'joiner',
    displayName: p.displayName,
    color: p.color,
    mascot: p.mascot as MascotAnimal,
    accessory: p.accessory as MascotAccessory,
    avatarFrame: p.avatarFrame,
    language: (p.settings?.language === 'en' ? 'en' : 'de') as Language,
    theme: (p.settings?.theme === 'dark' || p.settings?.theme === 'light'
      ? p.settings.theme
      : 'system') as ThemeChoice,
    reducedMotion: p.settings?.reducedMotion ?? false,
    timezone: p.timezone ?? 'Europe/Berlin',
    isOnline: onlineIds.has(p.id),
    lastSeenAt: p.lastSeenAt ? p.lastSeenAt.toISOString() : null,
    leftAt: p.leftAt ? p.leftAt.toISOString() : null,
  };
}

export function mapRoomSettings(s: RoomSettings | null | undefined): RoomSettingsDTO {
  return {
    roomName: s?.roomName ?? null,
    relationshipStart: s?.relationshipStart ? s.relationshipStart.toISOString() : null,
    timezone: s?.timezone ?? 'Europe/Berlin',
    decoration: (s?.decoration ?? 'starlight') as RoomDecoration,
    nowPlayingTitle: s?.nowPlayingTitle ?? null,
    nowPlayingArtist: s?.nowPlayingArtist ?? null,
    nowPlayingUrl: s?.nowPlayingUrl ?? null,
    e2eeEnabled: s?.e2eeEnabled ?? false,
    e2eeSalt: s?.e2eeSalt ?? null,
  };
}

export function mapReunion(r: ReunionCountdown | null | undefined): ReunionDTO | null {
  if (!r) return null;
  return {
    id: r.id,
    label: r.label,
    targetDate: r.targetDate.toISOString(),
    startedAt: r.startedAt.toISOString(),
  };
}

export function mapMood(m: Mood): MoodDTO {
  return {
    id: m.id,
    participantId: m.participantId,
    mood: moodEnumToKey(m.mood),
    note: m.note,
    reactionEmoji: m.reactionEmoji,
    reactionById: m.reactionById,
    updatedAt: m.updatedAt.toISOString(),
  };
}

export function mapHeart(h: HeartSignal): HeartSignalDTO {
  return {
    id: h.id,
    senderId: h.senderId,
    note: h.note,
    createdAt: h.createdAt.toISOString(),
    seenAt: h.seenAt ? h.seenAt.toISOString() : null,
  };
}

export function mapMessage(
  m: Message & {
    attachment?: Attachment | null;
    replyTo?: Message | null;
    reactions?: MessageReaction[];
  },
): MessageDTO {
  const isDeleted = m.deletedAt !== null;
  return {
    id: m.id,
    roomId: m.roomId,
    senderId: m.senderId,
    text: isDeleted ? null : m.text,
    stickerId: isDeleted ? null : (m.stickerId as StickerId | null),
    attachment: isDeleted ? null : mapAttachment(m.attachment),
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          senderId: m.replyTo.senderId,
          text: m.replyTo.deletedAt ? null : m.replyTo.text,
          stickerId: m.replyTo.deletedAt ? null : (m.replyTo.stickerId as StickerId | null),
          hasAttachment: Boolean(m.replyTo.attachmentId && !m.replyTo.deletedAt),
          deletedAt: m.replyTo.deletedAt ? m.replyTo.deletedAt.toISOString() : null,
        }
      : null,
    reactions: (m.reactions ?? []).map((r) => ({
      id: r.id,
      participantId: r.participantId,
      emoji: r.emoji,
    })),
    readByPartnerAt: m.readByPartnerAt ? m.readByPartnerAt.toISOString() : null,
    editedAt: m.editedAt ? m.editedAt.toISOString() : null,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
    createdAt: m.createdAt.toISOString(),
  };
}

export function mapDrawingOp(op: DrawingOperation): DrawingOpDTO {
  return {
    id: op.id,
    opId: op.opId,
    seq: op.seq,
    participantId: op.participantId,
    tool: op.tool.toLowerCase() as 'pen' | 'eraser' | 'stamp',
    color: op.color,
    size: op.size,
    stamp: op.stamp as DrawingOpDTO['stamp'],
    points: op.points as DrawingOpDTO['points'],
    undone: op.undone,
    createdAt: op.createdAt.toISOString(),
  };
}

export function mapDrawingSummary(d: Drawing, opCount: number): DrawingSummaryDTO {
  return {
    id: d.id,
    title: d.title,
    background: d.background.toLowerCase() as DrawingSummaryDTO['background'],
    opCount,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

export function mapDrawingDetail(d: Drawing & { operations: DrawingOperation[] }): DrawingDetailDTO {
  return {
    ...mapDrawingSummary(d, d.operations.length),
    operations: d.operations.map(mapDrawingOp),
  };
}

export function mapPuzzle(g: GameSession & { attachment?: Attachment | null }): PuzzleSessionDTO {
  return {
    id: g.id,
    title: g.title,
    size: (g.size === 4 || g.size === 5 ? g.size : 3) as 3 | 4 | 5,
    presetId: g.presetId as PuzzlePresetId | null,
    attachment: mapAttachment(g.attachment),
    tiles: g.state as unknown as PuzzleTileState[],
    moves: g.moves,
    status: g.status === 'COMPLETED' ? 'completed' : 'active',
    completedAt: g.completedAt ? g.completedAt.toISOString() : null,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
  };
}

export function mapDateIdea(d: DateIdea & { votes: DateVote[] }, meId: string): DateIdeaDTO {
  const myVote = d.votes.some((v) => v.participantId === meId);
  const partnerVote = d.votes.some((v) => v.participantId !== meId);
  return {
    id: d.id,
    createdById: d.createdById,
    title: d.title,
    description: d.description,
    category: d.category,
    matchedAt: d.matchedAt ? d.matchedAt.toISOString() : null,
    scheduledFor: d.scheduledFor ? d.scheduledFor.toISOString() : null,
    myVote,
    partnerVote,
    voteCount: d.votes.length,
    createdAt: d.createdAt.toISOString(),
  };
}

/** Strictly withholds message, wish, attachment, and drawingId until server time >= openAt. */
export function mapTimeCapsule(
  c: TimeCapsule & { attachment?: Attachment | null },
  nowMs: number = Date.now(),
): TimeCapsuleDTO {
  const canOpen = nowMs >= c.openAt.getTime();
  const isLocked = !canOpen || !c.openedAt;
  const exposeContent = canOpen && Boolean(c.openedAt);
  return {
    id: c.id,
    createdById: c.createdById,
    title: c.title,
    openAt: c.openAt.toISOString(),
    openedAt: c.openedAt ? c.openedAt.toISOString() : null,
    isLocked,
    canOpen,
    hasAttachment: Boolean(c.attachmentId),
    hasDrawing: Boolean(c.drawingId),
    message: exposeContent ? c.message : null,
    wish: exposeContent ? c.wish : null,
    attachment: exposeContent ? mapAttachment(c.attachment) : null,
    drawingId: exposeContent ? c.drawingId : null,
    createdAt: c.createdAt.toISOString(),
  };
}

export function mapMemory(m: Memory & { attachment?: Attachment | null }): MemoryDTO {
  return {
    id: m.id,
    kind: memoryEnumToKind(m.kind),
    title: m.title,
    note: m.note,
    refId: m.refId,
    attachment: mapAttachment(m.attachment),
    favorite: m.favorite,
    occurredAt: m.occurredAt.toISOString(),
    createdById: m.createdById,
    createdAt: m.createdAt.toISOString(),
  };
}

export function mapStar(s: MemoryStar): MemoryStarDTO {
  return {
    id: s.id,
    source: starEnumToSource(s.source),
    title: s.title,
    note: s.note,
    color: s.color,
    memoryId: s.memoryId,
    refId: s.refId,
    seed: s.seed,
    earnedAt: s.earnedAt.toISOString(),
  };
}

export function mapEveningRitual(
  r: EveningRitual & { contributions: EveningContribution[] },
): EveningRitualDTO {
  const contributions: EveningContributionDTO[] = r.contributions.map((c) => ({
    id: c.id,
    participantId: c.participantId,
    color: c.color,
    stroke: c.stroke as { x: number; y: number }[],
    symbol: (c.symbol ?? 'none') as EveningSymbol,
    thought: c.thought,
    createdAt: c.createdAt.toISOString(),
  }));
  return {
    id: r.id,
    dateKey: r.dateKey,
    title: r.title,
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    contributions,
    isComplete: Boolean(r.completedAt),
    memoryId: r.memoryId,
  };
}
