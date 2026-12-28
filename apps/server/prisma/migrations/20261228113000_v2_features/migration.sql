-- Additive migration for LoveSync v2 features (preserves existing data)

ALTER TABLE "RoomSettings"
  ADD COLUMN IF NOT EXISTS "nowPlayingTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "nowPlayingArtist" TEXT,
  ADD COLUMN IF NOT EXISTS "nowPlayingUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "e2eeEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "e2eeSalt" TEXT;

ALTER TABLE "Participant"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Europe/Berlin';

ALTER TABLE "Attachment"
  ADD COLUMN IF NOT EXISTS "durationSec" DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS "OpenWhenLetter" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'custom',
  "prompt" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "openedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OpenWhenLetter_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OpenWhenLetter_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OpenWhenLetter_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "OpenWhenLetter_roomId_createdAt_idx" ON "OpenWhenLetter"("roomId", "createdAt");
