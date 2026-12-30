import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { buildApp } from '../src/app.js';
import { runHousekeeping } from '../src/cleanup.js';
import type { ServerConfig } from '../src/env.js';

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://lovesync:testpass@127.0.0.1:5433/lovesync_test?schema=public';

// Minimal valid 1x1 PNG bytes
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

interface JarClient {
  cookies: Map<string, string>;
  csrfToken: string;
  baseUrl: string;
  cookieHeader: () => string;
  req: <T = unknown>(
    method: string,
    urlPath: string,
    body?: unknown,
    extraHeaders?: Record<string, string>,
  ) => Promise<{ status: number; data: T; headers: Headers }>;
  upload: (urlPath: string, bytes: Buffer, filename: string, mime: string) => Promise<{ status: number; data: Record<string, unknown> }>;
  connectSocket: () => Promise<Socket>;
}

function makeClient(baseUrl: string): JarClient {
  const cookies = new Map<string, string>();
  const client: JarClient = {
    cookies,
    csrfToken: '',
    baseUrl,
    cookieHeader: () => [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; '),
    async req(method, urlPath, body, extraHeaders = {}) {
      const headers: Record<string, string> = {
        ...extraHeaders,
      };
      const ch = client.cookieHeader();
      if (ch) headers.cookie = ch;
      if (method !== 'GET' && method !== 'HEAD' && client.csrfToken && !('x-csrf-token' in extraHeaders)) {
        headers['x-csrf-token'] = client.csrfToken;
      }
      if (body !== undefined) headers['content-type'] = 'application/json';

      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const setCookies = res.headers.getSetCookie?.() ?? [];
      for (const sc of setCookies) {
        const pair = sc.split(';')[0]!;
        const eq = pair.indexOf('=');
        if (eq > 0) {
          const k = pair.slice(0, eq).trim();
          const v = pair.slice(eq + 1).trim();
          if (v) cookies.set(k, v);
          else cookies.delete(k);
          if (k === 'ls_csrf') client.csrfToken = decodeURIComponent(v);
        }
      }

      let data: unknown = null;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('application/json')) {
        data = await res.json();
      } else {
        data = Buffer.from(await res.arrayBuffer());
      }
      return { status: res.status, data: data as never, headers: res.headers };
    },
    async upload(urlPath, bytes, filename, mime) {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(bytes)], { type: mime }), filename);
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method: 'POST',
        headers: {
          cookie: client.cookieHeader(),
          'x-csrf-token': client.csrfToken,
        },
        body: form,
      });
      return { status: res.status, data: (await res.json()) as Record<string, unknown> };
    },
    connectSocket() {
      return new Promise((resolve, reject) => {
        const socket = ioClient(baseUrl, {
          path: '/socket.io',
          transports: ['websocket'],
          extraHeaders: { cookie: client.cookieHeader(), origin: baseUrl },
          forceNew: true,
        });
        socket.once('connect', () => resolve(socket));
        socket.once('connect_error', reject);
      });
    },
  };
  return client;
}

describe('LoveSync server integration', () => {
  let tmpUploadDir = '';
  let baseUrl = '';
  let appBundle: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    tmpUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lovesync-test-'));
    const config: ServerConfig = {
      nodeEnv: 'test',
      isProduction: false,
      host: '127.0.0.1',
      port: 0,
      databaseUrl: DATABASE_URL,
      publicOrigins: [],
      cookieSecure: false,
      trustProxy: false,
      uploadDir: tmpUploadDir,
      staticDir: path.join(tmpUploadDir, 'no-static'),
      logLevel: 'silent',
      publicConfig: {
        appName: 'LoveSync Test',
        tagline: 'Our little world',
        defaultLanguage: 'de',
        allowedLanguages: ['de', 'en'],
        maxUploadBytes: 2 * 1024 * 1024,
        invitationTtlHours: 72,
        sessionTtlDays: 180,
        messagePageSize: 50,
      },
    };
    appBundle = await buildApp(config);
    await appBundle.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = appBundle.app.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await appBundle?.app.close();
    if (tmpUploadDir) await fs.rm(tmpUploadDir, { recursive: true, force: true });
  });

  it('enforces health, config, CSRF, room creation, atomic 2-person cap, recovery, isolation, chat, capsules, questions, and realtime', async () => {
    // 1. Health & config
    const health = await fetch(`${baseUrl}/api/ready`).then((r) => r.json() as Promise<{ status: string }>);
    expect(health.status).toBe('ready');

    const cfg = await fetch(`${baseUrl}/api/config`).then((r) => r.json() as Promise<{ appName: string }>);
    expect(cfg.appName).toBe('LoveSync Test');

    // 2. CSRF protection rejects mutating calls without token
    const noCsrf = await fetch(`${baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ displayName: 'Bad', color: '#C65D7B', mascot: 'cat' }),
    });
    expect(noCsrf.status).toBe(403);

    // 3. Partner A creates a room
    const alice = makeClient(baseUrl);
    await alice.req('GET', '/api/csrf');
    const created = await alice.req<{
      roomId: string;
      invitation: { code: string };
      recoveryCodes: string[];
    }>('POST', '/api/rooms', {
      displayName: 'Alice',
      color: '#C65D7B',
      mascot: 'cat',
      roomName: 'Test Nest',
    });
    expect(created.status).toBe(201);
    expect(alice.cookies.has('ls_session')).toBe(true);
    const inviteCode = created.data.invitation.code;
    const aliceRecovery = created.data.recoveryCodes[0]!;

    // 4. Partner B joins + concurrent 3rd intruder is blocked atomically!
    const bob = makeClient(baseUrl);
    const eve = makeClient(baseUrl);
    await Promise.all([bob.req('GET', '/api/csrf'), eve.req('GET', '/api/csrf')]);
    const [joinB, joinE] = await Promise.all([
      bob.req('POST', '/api/rooms/join', { code: inviteCode, displayName: 'Bob', color: '#7B68B8', mascot: 'fox' }),
      eve.req('POST', '/api/rooms/join', { code: inviteCode, displayName: 'Eve', color: '#559B82', mascot: 'bear' }),
    ]);
    const statuses = [joinB.status, joinE.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = joinB.status === 201 ? bob : eve;

    // 5. Reusing invite code fails
    const reused = await makeClient(baseUrl);
    await reused.req('GET', '/api/csrf');
    const reusedRes = await reused.req('POST', '/api/rooms/join', {
      code: inviteCode,
      displayName: 'Late',
      color: '#559B82',
      mascot: 'bunny',
    });
    expect([409, 404]).toContain(reusedRes.status);

    // 6. Cross-room isolation: Stranger room C cannot read room A messages or files
    const stranger = makeClient(baseUrl);
    await stranger.req('GET', '/api/csrf');
    await stranger.req('POST', '/api/rooms', { displayName: 'Other', color: '#6E9EC9', mascot: 'penguin' });

    const start = new Date(Date.now() + 3600000).toISOString();
    const end = new Date(Date.now() + 7200000).toISOString();
    await Promise.all([alice, winner].map(client => client.req('POST', '/api/plans', { kind: 'slot', start, end })));
    expect((await alice.req<unknown[]>('GET', '/api/plans')).data).toHaveLength(2);
    expect((await stranger.req('GET', '/api/plans')).data).toEqual([]);
    await alice.req('POST', '/api/plans', { kind: 'wish', title: 'Beach walk' });
    const plans = await winner.req<{id:string; kind:string}[]>('GET', '/api/plans');
    const wish = plans.data.find(item => item.kind === 'wish')!;
    const completed = await Promise.all([alice, winner].map(client =>
      client.req('POST', '/api/plans', { kind: 'complete', id: wish.id })));
    expect(completed.map(res => res.status).sort()).toEqual([200, 404]);
    for (const client of [alice, winner]) {
      const photo = await client.upload('/api/attachments?purpose=memory', TINY_PNG, 'day.png', 'image/png');
      const attachmentId = (photo.data.attachment as {id:string}).id;
      const body = { attachmentId, title: 'Today' };
      expect((await client.req('POST', '/api/album/photo', body)).status).toBe(200);
      expect((await client.req('POST', '/api/album/photo', body)).status).toBe(409);
    }
    expect((await alice.req<{photos:unknown[]}>('GET', '/api/album/today')).data.photos).toHaveLength(2);

    // Shared room edits reject stale writes and stay private to this room.
    const snapshot = await alice.req<{ revision: number; world: Record<string, unknown> }>('GET', '/api/world');
    const edit = { revision: snapshot.data.revision, world: { ...snapshot.data.world, theme: 'forest' } };
    expect((await alice.req('PUT', '/api/world', edit)).status).toBe(200);
    expect((await winner.req('PUT', '/api/world', edit)).status).toBe(409);
    expect((await winner.req('GET', '/api/world')).data).toMatchObject({ world: { theme: 'forest' } });
    expect((await stranger.req('GET', '/api/world')).data).not.toMatchObject({ world: { theme: 'forest' } });
    const future = new Date(Date.now() + 3600000).toISOString();
    const queued = await alice.req<{ id: string }>('POST', '/api/later', { due: future, text: 'Good night' });
    expect(queued.status).toBe(200);
    expect((await winner.req('GET', '/api/collection')).data).toMatchObject({ pending: [] });
    expect((await winner.req('DELETE', '/api/later/' + queued.data.id)).data).toEqual({ count: 0 });
    expect((await alice.req('DELETE', '/api/later/' + queued.data.id)).data).toEqual({ count: 1 });

    // 7. Chat send + UUID idempotency + isolation
    const msgId = crypto.randomUUID();
    const sent1 = await alice.req<{ message: { id: string; text: string }; duplicate: boolean }>(
      'POST',
      '/api/messages',
      { id: msgId, text: 'Hello cozy world' },
    );
    expect(sent1.status).toBe(201);
    const sentDup = await alice.req<{ message: { id: string }; duplicate: boolean }>(
      'POST',
      '/api/messages',
      { id: msgId, text: 'Hello cozy world' },
    );
    expect(sentDup.status).toBe(200);
    expect(sentDup.data.duplicate).toBe(true);

    const strangerMsgs = await stranger.req<{ messages: { id: string }[] }>('GET', '/api/messages');
    expect(strangerMsgs.data.messages.some((m) => m.id === msgId)).toBe(false);

    // 8. Private upload rejects SVG (XSS prevention), accepts PNG, enforces room scoping
    const svgReject = await alice.upload('/api/attachments?purpose=chat', Buffer.from('<svg onload=alert(1)></svg>'), 'evil.svg', 'image/svg+xml');
    expect(svgReject.status).toBe(415);

    const pngOk = await alice.upload('/api/attachments?purpose=chat', TINY_PNG, 'dot.png', 'image/png');
    expect(pngOk.status).toBe(201);
    const attId = (pngOk.data.attachment as { id: string }).id;

    expect((await winner.req('GET', `/api/attachments/${attId}`)).status).toBe(200);
    expect((await stranger.req('GET', `/api/attachments/${attId}`)).status).toBe(404);

    // 9. Time capsule strictly hides message AND linked attachment before openAt!
    const capImg = await alice.upload('/api/attachments?purpose=capsule', TINY_PNG, 'secret.png', 'image/png');
    const capAttId = (capImg.data.attachment as { id: string }).id;
    const futureIso = new Date(Date.now() + 86_400_000).toISOString();
    const capRes = await alice.req<{ capsule: { id: string; isLocked: boolean; message: string | null } }>(
      'POST',
      '/api/capsules',
      { title: 'Secret', message: 'Do not peek!', openAt: futureIso, attachmentId: capAttId },
    );
    expect(capRes.status).toBe(201);
    expect(capRes.data.capsule.isLocked).toBe(true);
    expect(capRes.data.capsule.message).toBeNull();
    expect((await winner.req('POST', `/api/capsules/${capRes.data.capsule.id}/open`, {})).status).toBe(403);
    expect((await winner.req('GET', `/api/attachments/${capAttId}`)).status).toBe(403);

    // 10. Daily question hides partner answer until BOTH submit
    await alice.req('POST', '/api/daily-question', { answer: 'Pizza night' });
    const winnerPeek = await winner.req<{ question: { revealed: boolean; partnerAnswered: boolean; partnerAnswer: string | null } }>(
      'GET',
      '/api/daily-question',
    );
    expect(winnerPeek.data.question.partnerAnswered).toBe(true);
    expect(winnerPeek.data.question.revealed).toBe(false);
    expect(winnerPeek.data.question.partnerAnswer).toBeNull();

    const winnerAns = await winner.req<{ question: { revealed: boolean; partnerAnswer: string | null } }>(
      'POST',
      '/api/daily-question',
      { answer: 'Ramen & tea' },
    );
    expect(winnerAns.data.question.revealed).toBe(true);
    expect(winnerAns.data.question.partnerAnswer).toBe('Pizza night');

    // 11. Date match awards star
    const dateCreated = await alice.req<{ date: { id: string } }>('POST', '/api/dates', {
      title: 'Stargazing',
      category: 'walk',
    });
    const matched = await winner.req<{ newlyMatched: boolean }>('POST', `/api/dates/${dateCreated.data.date.id}/vote`, {});
    expect(matched.data.newlyMatched).toBe(true);

    // 12. Evening ritual combines two contributions
    await alice.req('POST', '/api/rituals/today', {
      color: '#C65D7B',
      symbol: 'heart',
      stroke: [{ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }],
      thought: 'Warm evening',
    });
    const r2 = await winner.req<{ completed: boolean }>('POST', '/api/rituals/today', {
      color: '#7B68B8',
      symbol: 'moon',
      stroke: [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.8 }],
      thought: 'Sweet dreams',
    });
    expect(r2.data.completed).toBe(true);

    // 13. Realtime Socket.IO: High-Five + Drawing sync + Live Touch 5s success!
    const sockA = await alice.connectSocket();
    const sockB = await winner.connectSocket();

    // High-Five within 1.5s window
    const hfSuccess = new Promise<boolean>((resolve) => {
      sockA.once('highfive:success', () => resolve(true));
    });
    sockA.emit('highfive:tap', { at: Date.now() });
    await new Promise((r) => setTimeout(r, 80));
    sockB.emit('highfive:tap', { at: Date.now() });
    expect(await hfSuccess).toBe(true);

    // Drawing sync & undo
    const drawRes = await alice.req<{ drawing: { id: string } }>('POST', '/api/drawings', { title: 'Sync Test' });
    const drawingId = drawRes.data.drawing.id;
    sockA.emit('drawing:join', { drawingId });
    sockB.emit('drawing:join', { drawingId });
    await new Promise((r) => setTimeout(r, 60));
    const opSeenByB = new Promise<string>((resolve) => {
      sockB.once('drawing:op', ({ op }) => resolve(op.opId));
    });
    const opId = crypto.randomUUID();
    sockA.emit('drawing:op', {
      opId,
      drawingId,
      tool: 'pen',
      color: '#C65D7B',
      size: 6,
      points: [{ x: 0.2, y: 0.2, p: 0.5 }, { x: 0.7, y: 0.7, p: 0.5 }],
    });
    expect(await opSeenByB).toBe(opId);

    // Live Touch 5-second hold (sending periodic heartbeats just like browser client)
    const touchSuccess = new Promise<boolean>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Live Touch timed out')), 7500);
      sockA.once('touch:success', () => {
        clearTimeout(timeout);
        resolve(true);
      });
    });
    sockA.emit('touch:event', { phase: 'start', point: { x: 0.5, y: 0.5 }, at: Date.now() });
    sockB.emit('touch:event', { phase: 'start', point: { x: 0.52, y: 0.49 }, at: Date.now() });
    const hb = setInterval(() => {
      sockA.emit('touch:event', { phase: 'heartbeat', point: { x: 0.5, y: 0.5 }, at: Date.now() });
      sockB.emit('touch:event', { phase: 'heartbeat', point: { x: 0.52, y: 0.49 }, at: Date.now() });
    }, 350);
    try {
      expect(await touchSuccess).toBe(true);
    } finally {
      clearInterval(hb);
    }

    sockA.disconnect();
    sockB.disconnect();

    // 14. V2 features: EXIF/GPS stripping, voice note, chat search, E2EE skip, Open-When, Now Playing, housekeeping
    const jpegWithExif = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 242, g: 165, b: 190 } },
    })
      .withMetadata({ exif: { IFD0: { ImageDescription: 'SECRET_GPS_TEST' } } })
      .jpeg()
      .toBuffer();
    const jpgUp = await alice.upload('/api/attachments?purpose=chat', jpegWithExif, 'exif.jpg', 'image/jpeg');
    expect(jpgUp.status).toBe(201);
    const jpgAttId = (jpgUp.data.attachment as { id: string }).id;
    const fetchedJpg = await alice.req<Buffer>('GET', `/api/attachments/${jpgAttId}`);
    expect(fetchedJpg.status).toBe(200);
    const meta = await sharp(fetchedJpg.data).metadata();
    expect(meta.exif).toBeUndefined();

    // Minimal valid WAV header (voice note upload)
    const tinyWav = Buffer.alloc(44);
    tinyWav.write('RIFF', 0, 'ascii');
    tinyWav.writeUInt32LE(36, 4);
    tinyWav.write('WAVEfmt ', 8, 'ascii');
    tinyWav.writeUInt32LE(16, 16);
    tinyWav.writeUInt16LE(1, 20);
    tinyWav.writeUInt16LE(1, 22);
    tinyWav.writeUInt32LE(8000, 24);
    tinyWav.writeUInt32LE(8000, 28);
    tinyWav.writeUInt16LE(1, 32);
    tinyWav.writeUInt16LE(8, 34);
    tinyWav.write('data', 36, 'ascii');
    tinyWav.writeUInt32LE(0, 40);
    const voiceUp = await alice.upload('/api/attachments?purpose=voice&durationSec=3.2', tinyWav, 'note.wav', 'audio/wav');
    expect(voiceUp.status).toBe(201);
    expect((voiceUp.data.attachment as { mimeType: string }).mimeType).toBe('audio/wav');

    // Chat search finds plaintext and skips E2EE ciphertext
    await alice.req('POST', '/api/messages', { id: crypto.randomUUID(), text: 'ls-e2ee:v1:abc:cozysecret' });
    const searchPlain = await winner.req<{ messages: { text: string }[] }>('GET', '/api/messages/search?q=cozy');
    expect(searchPlain.data.messages.some((m) => m.text.includes('cozy world'))).toBe(true);
    expect(searchPlain.data.messages.some((m) => m.text.startsWith('ls-e2ee:'))).toBe(false);

    // Open-When letter stays hidden until opened
    const owCreated = await alice.req<{ letter: { id: string; isOpen: boolean; message: string | null } }>(
      'POST',
      '/api/open-when',
      { category: 'tired', prompt: 'Wenn du müde bist', message: 'Ruh dich aus, ich denk an dich.' },
    );
    expect(owCreated.status).toBe(201);
    expect(owCreated.data.letter.isOpen).toBe(false);
    expect(owCreated.data.letter.message).toBeNull();
    const owOpened = await winner.req<{ letter: { isOpen: boolean; message: string | null } }>(
      'POST',
      `/api/open-when/${owCreated.data.letter.id}/open`,
      {},
    );
    expect(owOpened.data.letter.isOpen).toBe(true);
    expect(owOpened.data.letter.message).toBe('Ruh dich aus, ich denk an dich.');

    // Now Playing + participant timezone update
    const roomPatch = await alice.req<{ settings: { nowPlayingTitle: string } }>('PATCH', '/api/room', {
      nowPlayingTitle: 'Midnight Train',
      nowPlayingArtist: 'Lofi Cats',
      nowPlayingUrl: 'https://example.com/song',
    });
    expect(roomPatch.status).toBe(200);
    expect(roomPatch.data.settings.nowPlayingTitle).toBe('Midnight Train');
    const mePatch = await alice.req<{ me: { timezone: string } }>('PATCH', '/api/me', {
      timezone: 'Asia/Tokyo',
    });
    expect(mePatch.data.me.timezone).toBe('Asia/Tokyo');

    // Reject javascript: URL in nowPlayingUrl
    const badUrl = await alice.req('PATCH', '/api/room', { nowPlayingUrl: 'javascript:alert(1)' });
    expect(badUrl.status).toBe(400);

    // Housekeeping executes cleanly
    const hk = await runHousekeeping(appBundle.prisma, tmpUploadDir);
    expect(hk.sessionsDeleted).toBeGreaterThanOrEqual(0);

    // 15. Recovery code login revokes Alice's old session!
    const aliceNew = makeClient(baseUrl);
    await aliceNew.req('GET', '/api/csrf');
    const recRes = await aliceNew.req('POST', '/api/auth/recover', { recoveryCode: aliceRecovery });
    expect(recRes.status).toBe(200);
    expect((await alice.req('GET', '/api/messages')).status).toBe(401);
    expect((await aliceNew.req('GET', '/api/messages')).status).toBe(200);

    // 16. Clean room delete removes both rooms
    expect((await aliceNew.req('DELETE', '/api/room', { confirm: 'DELETE' })).status).toBe(200);
    expect((await stranger.req('DELETE', '/api/room', { confirm: 'DELETE' })).status).toBe(200);
  });
});
