import { useEffect, useRef, useState } from 'react';
import {
  Send,
  ImagePlus,
  Sparkles,
  Reply,
  Pencil,
  Trash2,
  X,
  CheckCheck,
  Clock,
  AlertCircle,
} from 'lucide-react';
import {
  REACTION_EMOJIS,
  STICKER_IDS,
  type BootstrapDTO,
  type MessageDTO,
  type StickerId,
} from '@lovesync/shared';
import { StickerArt } from '../art/Stickers.js';
import { SleepingCatEmpty } from '../art/Illustrations.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import type { Dictionary } from '../lib/i18n.js';
import {
  enqueueOfflineMessage,
  listQueuedMessages,
  loadChatDraft,
  removeQueuedMessage,
  saveChatDraft,
} from '../lib/offlineDb.js';
import { getSocket } from '../lib/socket.js';
import { useUiStore } from '../lib/store.js';

const QUICK_EMOJIS = ['❤️', '🥺', '✨', '🥰', '🤗', '🌙', '🐾', '☕', '🌸', '💌', '😴', '🎶'];

export function ChatView({ data, dict }: { data: BootstrapDTO; dict: Dictionary }) {
  const { online, socketConnected, pushToast } = useUiStore();
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<MessageDTO | null>(null);
  const [editing, setEditing] = useState<MessageDTO | null>(null);
  const [showStickers, setShowStickers] = useState(false);
  const [showEmojis, setShowEmojis] = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const upsertMessage = (incoming: MessageDTO) => {
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === incoming.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...incoming, localStatus: undefined };
        return copy;
      }
      return [...prev, incoming];
    });
  };

  // Load initial messages, draft, and offline queue
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [hist, draft, queued] = await Promise.all([
          apiFetch<{ messages: MessageDTO[]; hasMore: boolean; nextCursor: string | null }>('/api/messages?limit=50'),
          loadChatDraft(),
          listQueuedMessages(),
        ]);
        if (!active) return;
        const queuedDtos: MessageDTO[] = queued
          .filter((q) => !hist.messages.some((m) => m.id === q.id))
          .map((q) => ({
            id: q.id,
            roomId: data.room.id,
            senderId: data.me.id,
            text: q.text ?? null,
            stickerId: q.stickerId ?? null,
            attachment: null,
            replyTo: null,
            reactions: [],
            readByPartnerAt: null,
            editedAt: null,
            deletedAt: null,
            createdAt: q.createdAt,
            localStatus: 'queued',
          }));
        setMessages([...hist.messages, ...queuedDtos]);
        setHasMore(hist.hasMore);
        setNextCursor(hist.nextCursor);
        if (draft) setText(draft);
        // Mark incoming unread as read
        apiFetch('/api/messages/read', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
      } catch {
        pushToast(dict.common.unknownError, 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [data.room.id, data.me.id]);

  // Persist draft in IndexedDB
  useEffect(() => {
    if (editing) return;
    const t = setTimeout(() => {
      saveChatDraft(text).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [text, editing]);

  // Flush offline queue whenever we reconnect
  useEffect(() => {
    if (!online || !socketConnected) return;
    (async () => {
      const queued = await listQueuedMessages();
      for (const item of queued) {
        try {
          const res = await apiFetch<{ message: MessageDTO }>('/api/messages', {
            method: 'POST',
            body: JSON.stringify({
              id: item.id,
              text: item.text,
              stickerId: item.stickerId,
              replyToId: item.replyToId,
            }),
          });
          await removeQueuedMessage(item.id);
          upsertMessage(res.message);
        } catch {
          break;
        }
      }
    })();
  }, [online, socketConnected]);

  // Realtime socket listeners
  useEffect(() => {
    const socket = getSocket();
    const onNew = (msg: MessageDTO) => {
      upsertMessage(msg);
      if (msg.senderId !== data.me.id) {
        socket.emit('message:read', { messageIds: [msg.id] });
      }
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    };
    const onUpdated = (msg: MessageDTO) => upsertMessage(msg);
    const onDeleted = ({ id, deletedAt }: { id: string; deletedAt: string }) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id ? { ...m, text: null, stickerId: null, attachment: null, deletedAt } : m,
        ),
      );
    };
    const onReaction = ({ messageId, reactions }: { messageId: string; reactions: MessageDTO['reactions'] }) => {
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)));
    };
    const onRead = ({ messageIds, readAt }: { participantId: string; readAt: string; messageIds: string[] }) => {
      setMessages((prev) =>
        prev.map((m) => (messageIds.includes(m.id) ? { ...m, readByPartnerAt: readAt } : m)),
      );
    };
    const onTyping = ({ participantId, isTyping }: { participantId: string; isTyping: boolean }) => {
      if (participantId !== data.me.id) setPartnerTyping(isTyping);
    };

    socket.on('message:new', onNew);
    socket.on('message:updated', onUpdated);
    socket.on('message:deleted', onDeleted);
    socket.on('message:reaction', onReaction);
    socket.on('message:read', onRead);
    socket.on('typing:update', onTyping);
    return () => {
      socket.off('message:new', onNew);
      socket.off('message:updated', onUpdated);
      socket.off('message:deleted', onDeleted);
      socket.off('message:reaction', onReaction);
      socket.off('message:read', onRead);
      socket.off('typing:update', onTyping);
    };
  }, [data.me.id]);

  const emitTyping = (val: boolean) => {
    const socket = getSocket();
    if (!socket.connected) return;
    socket.emit('typing:set', { isTyping: val });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (val) {
      typingTimerRef.current = window.setTimeout(() => {
        socket.emit('typing:set', { isTyping: false });
      }, 2400);
    }
  };

  const loadOlder = async () => {
    if (!nextCursor) return;
    const res = await apiFetch<{ messages: MessageDTO[]; hasMore: boolean; nextCursor: string | null }>(
      `/api/messages?before=${encodeURIComponent(nextCursor)}&limit=40`,
    );
    setMessages((prev) => [...res.messages, ...prev.filter((m) => !res.messages.some((o) => o.id === m.id))]);
    setHasMore(res.hasMore);
    setNextCursor(res.nextCursor);
  };

  const sendPayload = async (payload: { text?: string; stickerId?: StickerId; attachmentId?: string }) => {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const optimistic: MessageDTO = {
      id,
      roomId: data.room.id,
      senderId: data.me.id,
      text: payload.text ?? null,
      stickerId: payload.stickerId ?? null,
      attachment: null,
      replyTo: replyTo
        ? {
            id: replyTo.id,
            senderId: replyTo.senderId,
            text: replyTo.text,
            stickerId: replyTo.stickerId,
            hasAttachment: Boolean(replyTo.attachment),
            deletedAt: replyTo.deletedAt,
          }
        : null,
      reactions: [],
      readByPartnerAt: null,
      editedAt: null,
      deletedAt: null,
      createdAt,
      localStatus: online ? 'sending' : 'queued',
    };

    const replyToId = replyTo?.id;
    setMessages((prev) => [...prev, optimistic]);
    setReplyTo(null);
    setShowStickers(false);
    setShowEmojis(false);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    if (!online && !payload.attachmentId) {
      await enqueueOfflineMessage({ id, text: payload.text, stickerId: payload.stickerId, replyToId, createdAt });
      return;
    }

    try {
      const res = await apiFetch<{ message: MessageDTO }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ id, ...payload, replyToId }),
      });
      upsertMessage(res.message);
      await removeQueuedMessage(id);
    } catch {
      if (!payload.attachmentId) {
        await enqueueOfflineMessage({ id, text: payload.text, stickerId: payload.stickerId, replyToId, createdAt });
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, localStatus: 'queued' } : m)));
      } else {
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, localStatus: 'failed' } : m)));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    emitTyping(false);

    if (editing) {
      const targetId = editing.id;
      setEditing(null);
      setText('');
      try {
        const res = await apiFetch<{ message: MessageDTO }>(`/api/messages/${targetId}`, {
          method: 'PATCH',
          body: JSON.stringify({ text: trimmed }),
        });
        upsertMessage(res.message);
      } catch {
        pushToast(dict.common.unknownError, 'error');
      }
      return;
    }

    setText('');
    await saveChatDraft('');
    await sendPayload({ text: trimmed });
  };

  const handlePhotoUpload = async (file: File) => {
    setUploading(true);
    try {
      const res = await uploadPrivateImage(file, 'chat', file.name);
      await sendPayload({ attachmentId: res.attachment.id });
    } catch {
      pushToast(dict.chat.uploadFailed, 'error');
    } finally {
      setUploading(false);
    }
  };

  const toggleReaction = async (messageId: string, emoji: string) => {
    try {
      await apiFetch(`/api/messages/${messageId}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
    setActiveMenuId(null);
  };

  const handleDelete = async (messageId: string) => {
    try {
      await apiFetch(`/api/messages/${messageId}`, { method: 'DELETE' });
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
    setActiveMenuId(null);
  };

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] flex-col lg:h-[calc(100dvh-3.5rem)]">
      {/* Compact chat header */}
      <header className="ls-card mb-3 flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ background: data.partner?.isOnline ? '#55A888' : 'var(--border-strong)' }}
          />
          <div className="min-w-0">
            <h1 className="truncate text-base font-extrabold">
              {data.partner?.displayName ?? dict.home.waitingTitle}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              {partnerTyping
                ? `${data.partner?.displayName ?? ''} ${dict.chat.typing}`
                : data.partner?.isOnline
                  ? dict.common.partnerOnline
                  : dict.common.partnerOffline}
            </p>
          </div>
        </div>
      </header>

      {/* Message list */}
      <div className="flex-1 overflow-y-auto px-1 pb-3 space-y-2.5">
        {hasMore && (
          <div className="text-center">
            <button type="button" className="ls-btn-secondary text-xs min-h-[36px]" onClick={loadOlder}>
              {dict.chat.loadOlder}
            </button>
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <SleepingCatEmpty size={132} />
            <h2 className="mt-3 text-lg font-extrabold">{dict.chat.emptyTitle}</h2>
            <p className="mt-1 max-w-xs text-sm text-[var(--text-muted)]">{dict.chat.emptyDesc}</p>
          </div>
        )}

        {messages.map((msg) => {
          const isMine = msg.senderId === data.me.id;
          const isDeleted = Boolean(msg.deletedAt);
          const timeLabel = new Date(msg.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
            >
              <div
                onClick={() => !isDeleted && setActiveMenuId(activeMenuId === msg.id ? null : msg.id)}
                className={`relative max-w-[82%] rounded-[22px] px-3.5 py-2.5 shadow-sm transition-transform cursor-pointer ${
                  msg.stickerId && !isDeleted ? 'bg-transparent shadow-none p-1' : ''
                }`}
                style={
                  msg.stickerId && !isDeleted
                    ? undefined
                    : {
                        background: isMine ? 'var(--primary-soft)' : 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderBottomRightRadius: isMine ? 8 : 22,
                        borderBottomLeftRadius: isMine ? 22 : 8,
                        color: 'var(--text)',
                      }
                }
              >
                {msg.replyTo && !isDeleted && (
                  <div className="mb-1.5 rounded-xl border-l-2 border-[var(--primary)] bg-[var(--bg)]/80 px-2.5 py-1 text-xs text-[var(--text-muted)]">
                    <span className="truncate block max-w-[200px]">
                      {msg.replyTo.deletedAt
                        ? dict.chat.deleted
                        : msg.replyTo.stickerId
                          ? '✦ Sticker'
                          : msg.replyTo.hasAttachment
                            ? '📷 Foto'
                            : msg.replyTo.text}
                    </span>
                  </div>
                )}

                {isDeleted ? (
                  <span className="text-xs italic text-[var(--text-muted)]">{dict.chat.deleted}</span>
                ) : msg.stickerId ? (
                  <StickerArt id={msg.stickerId} size={118} />
                ) : (
                  <>
                    {msg.attachment && (
                      <img
                        src={msg.attachment.url}
                        alt=""
                        loading="lazy"
                        className="mb-1.5 max-h-64 w-auto rounded-2xl object-cover"
                      />
                    )}
                    {msg.text && (
                      <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
                        {msg.text}
                      </p>
                    )}
                  </>
                )}

                {/* Meta row */}
                <div className={`mt-1 flex items-center gap-1 text-[10px] text-[var(--text-muted)] ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <span>{timeLabel}</span>
                  {msg.editedAt && !isDeleted && <span>· {dict.chat.edited}</span>}
                  {isMine && msg.localStatus === 'queued' && (
                    <span title={dict.chat.queued}><Clock className="h-3 w-3" /></span>
                  )}
                  {isMine && msg.localStatus === 'failed' && (
                    <span title={dict.chat.failed} className="text-[var(--danger)]"><AlertCircle className="h-3 w-3" /></span>
                  )}
                  {isMine && !msg.localStatus && msg.readByPartnerAt && (
                    <span title={dict.chat.read} className="text-[var(--primary)]"><CheckCheck className="h-3.5 w-3.5" /></span>
                  )}
                </div>
              </div>

              {/* Reactions row */}
              {msg.reactions.length > 0 && (
                <div className="mt-1 flex gap-1">
                  {Object.entries(
                    msg.reactions.reduce<Record<string, number>>((acc, r) => {
                      acc[r.emoji] = (acc[r.emoji] ?? 0) + 1;
                      return acc;
                    }, {}),
                  ).map(([emoji, count]) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => toggleReaction(msg.id, emoji)}
                      className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs"
                    >
                      {emoji} {count > 1 ? count : ''}
                    </button>
                  ))}
                </div>
              )}

              {/* Message quick actions */}
              {activeMenuId === msg.id && !isDeleted && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 shadow-md">
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--primary-soft)]"
                      onClick={() => toggleReaction(msg.id, emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label="Reply"
                    className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--bg)]"
                    onClick={() => {
                      setReplyTo(msg);
                      setActiveMenuId(null);
                    }}
                  >
                    <Reply className="h-4 w-4" />
                  </button>
                  {isMine && !msg.stickerId && !msg.attachment && (
                    <button
                      type="button"
                      aria-label={dict.common.edit}
                      className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--bg)]"
                      onClick={() => {
                        setEditing(msg);
                        setText(msg.text ?? '');
                        setActiveMenuId(null);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  {isMine && (
                    <button
                      type="button"
                      aria-label={dict.common.delete}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      onClick={() => handleDelete(msg.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Sticker picker drawer */}
      {showStickers && (
        <div className="ls-card mb-2 grid grid-cols-4 gap-2 p-3">
          {STICKER_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => sendPayload({ stickerId: id })}
              className="flex items-center justify-center rounded-2xl p-1.5 hover:bg-[var(--primary-soft)]"
              aria-label={id}
            >
              <StickerArt id={id} size={64} />
            </button>
          ))}
        </div>
      )}

      {/* Emoji picker strip */}
      {showEmojis && (
        <div className="ls-card mb-2 flex flex-wrap gap-1.5 p-2.5">
          {QUICK_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-full text-xl hover:bg-[var(--primary-soft)]"
              onClick={() => setText((prev) => prev + e)}
            >
              {e}
            </button>
          ))}
        </div>
      )}

      {/* Reply / Editing strip */}
      {(replyTo || editing) && (
        <div className="mb-1.5 flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs">
          <span className="truncate font-bold">
            {editing ? dict.chat.editing : `${dict.chat.replyingTo}: ${replyTo?.text ?? '✦'}`}
          </span>
          <button
            type="button"
            onClick={() => {
              setReplyTo(null);
              setEditing(null);
              setText('');
            }}
            className="ml-2 text-[var(--text-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="ls-card flex w-full min-w-0 items-center gap-1 p-1.5">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handlePhotoUpload(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--primary-soft)]"
          aria-label={dict.chat.photo}
        >
          <ImagePlus className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => {
            setShowStickers((s) => !s);
            setShowEmojis(false);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--primary-soft)]"
          aria-label={dict.chat.stickers}
        >
          <Sparkles className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => {
            setShowEmojis((s) => !s);
            setShowStickers(false);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg hover:bg-[var(--primary-soft)]"
          aria-label="Emojis"
        >
          ♡
        </button>
        <input
          type="text"
          data-testid="chat-input"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            emitTyping(e.target.value.length > 0);
          }}
          placeholder={dict.chat.placeholder}
          className="min-h-[42px] min-w-0 flex-1 bg-transparent px-1.5 text-[16px] outline-none"
        />
        <button
          type="submit"
          data-testid="chat-send-btn"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
          style={{ background: 'var(--primary-strong)', color: 'var(--text-inverse)' }}
          aria-label={dict.chat.send}
        >
          <Send className="h-[18px] w-[18px]" />
        </button>
      </form>
    </div>
  );
}
