import {registerWorld} from './routes/world.js';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import type { PrismaClient } from '@prisma/client';
import type { ServerConfig } from './env.js';
import { createPrismaClient } from './db.js';
import { handleError } from './errors.js';
import { isOriginAllowed, verifyCsrfAndOrigin } from './auth.js';
import { ensureUploadDir } from './uploads.js';
import { startHousekeepingScheduler } from './cleanup.js';
import { createRealtimeHub } from './realtime.js';
import { registerSystemRoutes } from './routes/system.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerChatRoutes } from './routes/chat.js';
import { registerFeatureRoutes } from './routes/features.js';

export async function buildApp(config: ServerConfig, providedPrisma?: PrismaClient) {
  await ensureUploadDir(config.uploadDir);
  const prisma = providedPrisma ?? createPrismaClient(config.databaseUrl);

  const app = Fastify({
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024,
    logger: {
      level: config.logLevel,
      redact: {
        paths: [
          'req.headers.cookie',
          'req.headers.authorization',
          'req.headers["x-csrf-token"]',
          'res.headers["set-cookie"]',
          'body.code',
          'body.recoveryCode',
          'body.text',
          'body.message',
          'body.answer',
        ],
        remove: true,
      },
    },
  });

  app.setErrorHandler(handleError);

  await app.register(cookie);

  await app.register(cors, {
    origin: (origin, cb) => {
      if (isOriginAllowed(origin, config)) return cb(null, true);
      return cb(new Error('Origin not allowed'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // needed for dynamic CSS vars / motion transforms
        mediaSrc: ["'self'",'blob:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'ws:', 'wss:'],
        workerSrc: ["'self'"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: config.cookieSecure ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: config.cookieSecure ? { maxAge: 31536000, includeSubDomains: true } : false,
  });

  await app.register(rateLimit, {
    max: 300,
    keyGenerator: (req) => req.url.startsWith('/assets/') ? 'assets:' + req.ip : req.ip,
    timeWindow: '1 minute',
    allowList: (req) => req.url === '/api/health' || req.url === '/api/ready',
  });

  await app.register(multipart, {
    limits: {
      files: 1,
      fileSize: config.publicConfig.maxUploadBytes,
    },
  });

  // CSRF & Origin guard on all state-changing API calls
  app.addHook('preValidation', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    verifyCsrfAndOrigin(req, config);
  });

  // Prevent browser/proxy caching of private API responses
  app.addHook('onSend', async (req, reply, payload) => {
    if (req.url.startsWith('/api/') && !req.url.startsWith('/api/attachments/')) {
      reply.header('Cache-Control', 'no-store');
    }
    return payload;
  });

  const hub = createRealtimeHub(app.server, prisma, config);
  const stopHousekeeping = startHousekeepingScheduler(prisma, config.uploadDir, (msg, meta) => {
    app.log.info(meta ?? {}, msg);
  });

  registerSystemRoutes(app, prisma, config, hub);
  registerAuthRoutes(app, prisma, config, hub);
  registerChatRoutes(app, prisma, config, hub);
  registerFeatureRoutes(app, prisma, hub);
  registerWorld(app,prisma,hub,config.uploadDir);

  // Serve built SPA in production / unified mode
  const indexHtmlPath = path.join(config.staticDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    await app.register(fastifyStatic, {
      root: config.staticDir,
      prefix: '/',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html') || filePath.endsWith('manifest.webmanifest')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io/')) {
        return reply.status(404).send({
          error: { code: 'NOT_FOUND', message: 'Endpoint not found.' },
        });
      }
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    });
  } else {
    app.setNotFoundHandler((_req, reply) => {
      return reply.status(404).send({
        error: { code: 'NOT_FOUND', message: 'Endpoint not found.' },
      });
    });
  }

  app.addHook('onClose', async () => {
    stopHousekeeping();
    await hub.close();
    if (!providedPrisma) {
      await prisma.$disconnect();
    }
  });

  return { app, prisma, hub };
}
