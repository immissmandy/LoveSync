import type { PrismaClient } from '@prisma/client';
import { deletePrivateUpload } from './uploads.js';

export interface CleanupStats {
  sessionsDeleted: number;
  invitationsDeleted: number;
  attachmentsDeleted: number;
}

/**
 * Removes stale expired/revoked sessions, expired unused invitations,
 * and orphaned unreferenced attachments (>24h old) from both DB and private disk volume.
 */
export async function runHousekeeping(
  prisma: PrismaClient,
  uploadDir: string,
): Promise<CleanupStats> {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
  const oneDayAgo = new Date(now.getTime() - 86_400_000);

  const [sessionsRes, invitesRes, orphans] = await Promise.all([
    prisma.session.deleteMany({
      where: {
        OR: [
          { expiresAt: { lt: thirtyDaysAgo } },
          { revokedAt: { lt: thirtyDaysAgo } },
        ],
      },
    }),
    prisma.invitation.deleteMany({
      where: {
        usedAt: null,
        expiresAt: { lt: thirtyDaysAgo },
      },
    }),
    prisma.attachment.findMany({
      where: {
        createdAt: { lt: oneDayAgo },
        messages: { none: {} },
        memories: { none: {} },
        timeCapsules: { none: {} },
        puzzleConfigs: { none: {} },
      },
      select: { id: true, storageKey: true },
      take: 200,
    }),
  ]);

  let attachmentsDeleted = 0;
  for (const orphan of orphans) {
    try {
      await prisma.attachment.delete({ where: { id: orphan.id } });
      await deletePrivateUpload(uploadDir, orphan.storageKey);
      attachmentsDeleted++;
    } catch {
      // ignore concurrent reference
    }
  }

  return {
    sessionsDeleted: sessionsRes.count,
    invitationsDeleted: invitesRes.count,
    attachmentsDeleted,
  };
}

export function startHousekeepingScheduler(
  prisma: PrismaClient,
  uploadDir: string,
  logInfo: (msg: string, meta?: Record<string, unknown>) => void,
): () => void {
  const run = () => {
    runHousekeeping(prisma, uploadDir)
      .then((stats) => {
        if (stats.sessionsDeleted || stats.invitationsDeleted || stats.attachmentsDeleted) {
          logInfo('Housekeeping cleaned stale records', stats as unknown as Record<string, unknown>);
        }
      })
      .catch(() => {});
  };

  // Run gently 2 minutes after boot, then every 6 hours
  const initial = setTimeout(run, 120_000);
  initial.unref();
  const interval = setInterval(run, 6 * 3_600_000);
  interval.unref();

  return () => {
    clearTimeout(initial);
    clearInterval(interval);
  };
}
