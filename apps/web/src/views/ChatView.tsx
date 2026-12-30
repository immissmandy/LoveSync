import {ChatExtras,ChatMedia,BubbleText,uploadChat,scratchPrefix} from './ChatExtras.js';
import {useWorld} from '../lib/world.js';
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
  Search,
  Mic,
  Square,
  Lock,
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
import { Lightbox } from '../components/Ui.js';
import { apiFetch, uploadPrivateImage } from '../lib/api.js';
import {
  decryptChatText,
  encryptChatText,
  getActiveE2eeKey,
  isEncryptedText,
} from '../lib/e2ee.js';
import { compressImageForUpload } from '../lib/imageUtils.js';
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
  const { language, online, socketConnected, pushToast, e2eeUnlockedAt } = useUiStore();
  const en = language === 'en';
  const gesture = useRef<{ x: number; y: number; timer: number } | null>(null);
  const suppressClick = useRef(false);
  function cancelGesture() {
    if (gesture.current) window.clearTimeout(gesture.current.timer);
    gesture.current = null;
  }
  useEffect(() => cancelGesture, []);
  async function remember(msg: MessageDTO) {
    try {
      await apiFetch('/api/memories', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'message',
          title: en ? 'A message from us' : 'Eine Nachricht von uns',
          note: msg.text || msg.stickerId || undefined,
          refId: msg.id,
          attachmentId: msg.attachment?.id,
          occurredAt: msg.createdAt,
        }),
      });
      pushToast(en ? 'Saved to album' : 'Im Album gespeichert', 'success');
      setActiveMenuId(null);
    } catch {
      pushToast(dict.common.unknownError, 'error');
    }
  }
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string | null>>({});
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
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  // Search
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MessageDTO[] | null>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);
  const recordCancelledRef = useRef(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const {world,save}=useWorld();
  const e2eeKey = getActiveE2eeKey(data.room.id);
  const e2eeActive = Boolean(data.room.settings.e2eeEnabled);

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

  // Decrypt any E2EE ciphertext messages when key or message list changes
  useEffect(() => {
    let alive = true;
    (async () => {
      const encrypted = messages.filter((m) => isEncryptedText(m.text));
      if (encrypted.length === 0) return;
      const updates: Record<string, string | null> = {};
      for (const m of encrypted) {
        updates[m.id] = await decryptChatText(e2eeKey, m.text!);
      }
      if (alive) {
        setDecryptedMap((prev) => ({ ...prev, ...updates }));
      }
    })();
    return () => {
      alive = false;
    };
  }, [messages, e2eeKey, e2eeUnlockedAt]);

  // Initial load
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [hist, draft, queued] = await Promise.all([
          apiFetch<{ messages: MessageDTO[]; hasMore: boolean; nextCursor: string | null }>('/api/messages?limit=50')
            .catch(()=>({messages:[] as MessageDTO[],hasMore:false,nextCursor:null})),
          loadChatDraft(data.me.id),
          listQueuedMessages(data.me.id),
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
    if (editing||loading) return;
    const t = setTimeout(() => {
      saveChatDraft(text,data.me.id).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [text, editing, loading]);

  // Debounced search
  useEffect(() => {
    if (!searchOpen || searchQuery.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{ messages: MessageDTO[] }>(
          `/api/messages/search?q=${encodeURIComponent(searchQuery.trim())}`,
        );
        setSearchResults(res.messages);
      } catch {
        setSearchResults([]);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQuery]);

  // Flush offline queue on reconnect
  useEffect(() => {
    if (!online || !socketConnected) return;
    (async () => {
      const queued = await listQueuedMessages(data.me.id);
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

  // Stop active voice recording on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recordCancelledRef.current = true;
        recorderRef.current.stop();
      }
    };
  }, []);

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

  const scrollToMessage = (id: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightId(id);
      setTimeout(() => setHighlightId(null), 1600);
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
    if(e2eeActive&&!e2eeKey&&payload.text){pushToast(dict.chat.encryptedLocked,'error');return}
    let wireText = payload.text;
    if (wireText && e2eeActive && e2eeKey) {
      wireText = await encryptChatText(e2eeKey, wireText);
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const optimistic: MessageDTO = {
      id,
      roomId: data.room.id,
      senderId: data.me.id,
      text: wireText ?? null,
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
      await enqueueOfflineMessage({ owner:data.me.id,id, text: wireText, stickerId: payload.stickerId, replyToId, createdAt });
      return;
    }

    try {
      const res = await apiFetch<{ message: MessageDTO }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({ id, ...payload, text: wireText, replyToId }),
      });
      upsertMessage(res.message);
      await removeQueuedMessage(id);
    } catch {
      if (!payload.attachmentId) {
        await enqueueOfflineMessage({ owner:data.me.id,id, text: wireText, stickerId: payload.stickerId, replyToId, createdAt });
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
    if(e2eeActive&&!e2eeKey){pushToast(dict.chat.encryptedLocked,'error');return}
    emitTyping(false);

    if (editing) {
      const targetId = editing.id;
      setEditing(null);
      setText('');
      try {
        const wireText = e2eeActive && e2eeKey ? await encryptChatText(e2eeKey, trimmed) : trimmed;
        const res = await apiFetch<{ message: MessageDTO }>(`/api/messages/${targetId}`, {
          method: 'PATCH',
          body: JSON.stringify({ text: wireText }),
        });
        upsertMessage(res.message);
      } catch {
        pushToast(dict.common.unknownError, 'error');
      }
      return;
    }

    setText('');
    await saveChatDraft('',data.me.id);
    await sendPayload({ text: trimmed });
  };

  const handlePhotoUpload = async (file: File) => {
    setUploading(true);
    try {
      const compressed = await compressImageForUpload(file);
      const res = await uploadChat(compressed.blob,compressed.filename,e2eeKey,e2eeActive);
      await sendPayload({ attachmentId: res.attachment.id });
    } catch {
      pushToast(dict.chat.uploadFailed, 'error');
    } finally {
      setUploading(false);
    }
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      pushToast(dict.chat.voiceError, 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recordChunksRef.current = [];
      recordCancelledRef.current = false;
      recordStartRef.current = Date.now();
      setRecordSec(0);
      setRecording(true);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 250);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordTimerRef.current) clearInterval(recordTimerRef.current);
        setRecording(false);
        if (recordCancelledRef.current) return;
        const dur = Math.max(1, (Date.now() - recordStartRef.current) / 1000);
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 100) return;
        setUploading(true);
        try {
          const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
          const up = await uploadChat(blob,`voice.${ext}`,e2eeKey,e2eeActive,dur);
          await sendPayload({ attachmentId: up.attachment.id });
        } catch {
          pushToast(dict.chat.voiceError, 'error');
        } finally {
          setUploading(false);
        }
      };
      recorder.start();
    } catch {
      pushToast(dict.chat.voiceError, 'error');
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    recordCancelledRef.current = cancel;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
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

  const renderMessageText = (msg: MessageDTO) => {
    if (!msg.text) return null;
    if (isEncryptedText(msg.text)) {
      const dec = decryptedMap[msg.id];
      if (dec === null || dec === undefined) {
        return (
          <span className="inline-flex items-center gap-1.5 text-xs italic text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5" />
            {dict.chat.encryptedLocked}
          </span>
        );
      }
      return <BubbleText text={dec}/>;
    }
    return <BubbleText text={msg.text}/>;
  };

  const shownList = searchOpen && searchResults !== null ? searchResults : messages;

  return (
    <div className="ls-chat relative isolate flex flex-col">
      {world.chatWall&&<img className="nest-wall -z-10" src={'/api/attachments/'+world.chatWall} alt=""/>}
      {/* Compact chat header with Search & E2EE pill */}
      <header className="ls-card mb-2.5 flex items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ background: data.partner?.isOnline ? '#55A888' : 'var(--border-strong)' }}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-extrabold">
                {data.partner?.displayName ?? dict.home.waitingTitle}
              </h1>
              {e2eeActive && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    background: e2eeKey ? 'var(--mint)' : 'var(--butter)',
                    color: e2eeKey ? 'var(--mint-ink)' : 'var(--butter-ink)',
                  }}
                >
                  <Lock className="h-2.5 w-2.5" />
                  {dict.chat.e2eeBadge}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {partnerTyping
                ? `${data.partner?.displayName ?? ''} ${dict.chat.typing}`
                : data.partner?.isOnline
                  ? dict.common.partnerOnline
                  : dict.common.partnerOffline}
            </p>
          </div>
        </div>

        <ChatExtras text={text} clear={()=>{setText('');void saveChatDraft('',data.me.id)}} send={sendPayload} zoom={setLightboxSrc}/>
        <button
          type="button"
          onClick={() => {
            setSearchOpen((s) => !s);
            setSearchQuery('');
            setSearchResults(null);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg)]"
          aria-label={dict.chat.searchPlaceholder}
        >
          {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
        </button>
      </header>

      {searchOpen && (
        <div className="mb-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={dict.chat.searchPlaceholder}
            className="ls-input min-h-[42px]"
            autoFocus
          />
        </div>
      )}

      {/* Message list */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-1 pb-3">
        {hasMore && !searchOpen && (
          <div className="text-center">
            <button type="button" className="ls-btn-secondary min-h-[36px] text-xs" onClick={loadOlder}>
              {dict.chat.loadOlder}
            </button>
          </div>
        )}

        {!loading && shownList.length === 0 && (
          <div className="flex min-h-full flex-col items-center justify-center px-4 py-6 text-center">
            <SleepingCatEmpty size={132} />
            <h2 className="mt-3 text-lg font-extrabold">
              {searchOpen && searchResults !== null ? dict.chat.searchEmpty : dict.chat.emptyTitle}
            </h2>
            {!searchOpen && (
              <p className="mt-1 max-w-xs text-sm text-[var(--text-muted)]">{dict.chat.emptyDesc}</p>
            )}
          </div>
        )}

        {shownList.map((msg,index) => {
          const next=shownList[index+1];
          const grouped=!searchOpen&&next?.senderId===msg.senderId&&Math.abs(Date.parse(next.createdAt)-Date.parse(msg.createdAt))<300000;
          const isMine = msg.senderId === data.me.id;
          const isDeleted = Boolean(msg.deletedAt);
          const isAudio = Boolean(msg.attachment?.mimeType.startsWith('audio/'));
          const timeLabel = new Date(msg.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <div
              key={msg.id}
              id={`msg-${msg.id}`}
              className={`flex flex-col transition-all ${isMine ? 'items-end' : 'items-start'} ${
                highlightId === msg.id ? 'scale-[1.02]' : ''
              }`}
            >
              <div
                onTouchStart={e=>{
                  cancelGesture();suppressClick.current=false;
                  const touch=e.touches[0];
                  if(!touch||e.touches.length!==1||searchOpen||isDeleted)return;
                  gesture.current={x:touch.clientX,y:touch.clientY,timer:window.setTimeout(()=>{
                    suppressClick.current=true;setActiveMenuId(msg.id);cancelGesture();
                  },480)};
                }}
                onTouchMove={e=>{
                  const start=gesture.current,touch=e.touches[0];
                  if(!start||!touch)return;
                  const dx=Math.abs(touch.clientX-start.x);
                  if(Math.abs(touch.clientY-start.y)>16){cancelGesture();return}
                  if(dx>8)window.clearTimeout(start.timer);
                  if(dx>55){setReplyTo(msg);setActiveMenuId(null);suppressClick.current=true;cancelGesture()}
                }}
                onTouchEnd={cancelGesture}
                onTouchCancel={cancelGesture}
                onContextMenu={e=>{if(!isDeleted&&!searchOpen){e.preventDefault();setActiveMenuId(msg.id)}}}
                onClick={() => {
                  if(suppressClick.current){suppressClick.current=false;return}
                  if (searchOpen) {
                    scrollToMessage(msg.id);
                    return;
                  }
                  if (!isDeleted) setActiveMenuId(activeMenuId === msg.id ? null : msg.id);
                }}
                className={`relative max-w-[84%] cursor-pointer rounded-[22px] px-3.5 py-2.5 shadow-sm transition-all ${
                  msg.stickerId && !isDeleted ? 'bg-transparent p-1 shadow-none' : ''
                }`}
                style={
                  msg.stickerId && !isDeleted
                    ? undefined
                    : {
                        background: isMine && world.chatColor ? 'color-mix(in srgb, '+world.chatColor+' 35%, var(--surface))' : isMine ? 'var(--primary-soft)' : 'var(--surface)',
                        border:
                          highlightId === msg.id
                            ? '2px solid var(--primary)'
                            : '1px solid var(--border)',
                        borderBottomRightRadius: isMine ? 8 : 22,
                        borderBottomLeftRadius: isMine ? 22 : 8,
                        color: 'var(--text)',
                      }
                }
              >
                {msg.replyTo && !isDeleted && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      scrollToMessage(msg.replyTo!.id);
                    }}
                    className="mb-1.5 block w-full rounded-xl border-l-2 border-[var(--primary)] bg-[var(--bg)]/80 px-2.5 py-1 text-left text-xs text-[var(--text-muted)]"
                  >
                    <span className="block max-w-[200px] truncate">
                      {msg.replyTo.deletedAt
                        ? dict.chat.deleted
                        : msg.replyTo.stickerId
                          ? '✦ Sticker'
                          : msg.replyTo.hasAttachment
                            ? '📎 Media'
                            : (isEncryptedText(msg.replyTo.text)||msg.replyTo.text?.startsWith(scratchPrefix))
                              ? '🔒'
                              : msg.replyTo.text}
                    </span>
                  </button>
                )}

                {isDeleted ? (
                  <span className="text-xs italic text-[var(--text-muted)]">{dict.chat.deleted}</span>
                ) : msg.stickerId ? (
                  <StickerArt id={msg.stickerId} size={118} />
                ) : (
                  <>
                    {msg.attachment && <ChatMedia roomId={data.room.id} file={msg.attachment} zoom={setLightboxSrc} sticker={world.stickers.includes(msg.attachment.id)}/>}
                    {renderMessageText(msg)}
                  </>
                )}

                <div className={`mt-1 flex items-center gap-1 text-[10px] text-[var(--text-muted)] ${isMine ? 'justify-end' : 'justify-start'}`}>
                  {!grouped&&<span>{timeLabel}</span>}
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

              {activeMenuId === msg.id && !isDeleted && !searchOpen && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-1 shadow-md">
                  {!msg.localStatus&&<button className="ls-btn-soft text-sm" onClick={()=>remember(msg)}>{en?'Save to album':'Ins Erinnerungsalbum'}</button>}
                  {!msg.localStatus&&<button className="ls-chip" onClick={()=>{void save({pins:world.pins.includes(msg.id)?world.pins.filter(id=>id!==msg.id):[msg.id,...world.pins].slice(0,12)});setActiveMenuId(null)}}>📌 {world.pins.includes(msg.id)?(en?'Unpin':'Lösen'):(en?'Pin':'Anheften')}</button>}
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
                  {isMine && !msg.stickerId && !msg.attachment && !isEncryptedText(msg.text) && (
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

      {(replyTo || editing) && (
        <div className="mb-1.5 flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs">
          <span className="truncate font-bold">
            {editing ? dict.chat.editing : `${dict.chat.replyingTo}: ${replyTo?.text && !isEncryptedText(replyTo.text) && !replyTo.text.startsWith(scratchPrefix) ? replyTo.text : '✦'}`}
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

      {!recording&&!editing&&<div className="flex shrink-0 gap-2 overflow-x-auto pt-2 pb-3">
        {(en?['Just listen, please','I need some closeness','Tell me more']:['Bitte nur zuhören','Ich brauche gerade Nähe','Erzähl mir mehr']).map(phrase=>
          <button key={phrase} className="ls-chip shrink-0" onClick={()=>setText(value=>value?value+' · '+phrase:phrase)}>{phrase}</button>)}
      </div>}
      {/* Voice recording bar or composer */}
      {recording ? (
        <div className="ls-card flex items-center justify-between gap-2 p-2.5">
          <button
            type="button"
            onClick={() => stopVoiceRecording(true)}
            className="ls-btn-secondary min-h-[38px] px-3 text-xs"
          >
            {dict.chat.voiceCancel}
          </button>
          <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--danger)] tabular-nums">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--danger)] animate-pulse-soft" />
            {Math.floor(recordSec / 60)}:{String(recordSec % 60).padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={() => stopVoiceRecording(false)}
            className="ls-btn-primary min-h-[38px] px-3 text-xs"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            {dict.chat.voiceStop}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="ls-card flex w-full min-w-0 shrink-0 items-center gap-1 p-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/heic"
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
          {text.trim().length === 0 ? (
            <button
              type="button"
              disabled={uploading}
              onClick={startVoiceRecording}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[var(--primary-soft)]"
              aria-label={dict.chat.voiceRecord}
            >
              <Mic className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <button
              type="submit"
              data-testid="chat-send-btn"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
              style={{ background: 'var(--primary-strong)', color: 'var(--text-inverse)' }}
              aria-label={dict.chat.send}
            >
              <Send className="h-[18px] w-[18px]" />
            </button>
          )}
        </form>
      )}

      <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
}
