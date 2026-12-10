BEGIN;

-- ==========================================
-- EVENT
-- ==========================================

CREATE TABLE "Event" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortTitle" TEXT,
    "organization" TEXT NOT NULL DEFAULT 'UFC',
    "sport" TEXT NOT NULL DEFAULT 'mma',
    "startAt" TIMESTAMP(3),
    "mainCardAt" TIMESTAMP(3),
    "prelimsAt" TIMESTAMP(3),
    "earlyPrelimsAt" TIMESTAMP(3),
    "timezone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "externalStatus" TEXT,
    "venue" TEXT,
    "city" TEXT,
    "region" TEXT,
    "country" TEXT,
    "isPpv" BOOLEAN NOT NULL DEFAULT false,
    "isTitleCard" BOOLEAN NOT NULL DEFAULT false,
    "externalData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Event_externalId_key"
    ON "Event"("externalId");

CREATE UNIQUE INDEX "Event_slug_key"
    ON "Event"("slug");

CREATE INDEX "Event_startAt_idx"
    ON "Event"("startAt");

CREATE INDEX "Event_status_idx"
    ON "Event"("status");


-- ==========================================
-- FIGHT
-- ==========================================

CREATE TABLE "Fight" (
    "id" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "cardOrder" INTEGER,
    "cardSection" TEXT,
    "weightClass" TEXT,
    "divisionSlug" TEXT,
    "scheduledRounds" INTEGER,
    "isTitleFight" BOOLEAN NOT NULL DEFAULT false,
    "isMainEvent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'UPCOMING',
    "externalStatus" TEXT,
    "fighterAExternalId" TEXT NOT NULL,
    "fighterAName" TEXT NOT NULL,
    "fighterAData" JSONB NOT NULL,
    "fighterBExternalId" TEXT NOT NULL,
    "fighterBName" TEXT NOT NULL,
    "fighterBData" JSONB NOT NULL,
    "previousMatchups" JSONB,
    "winnerExternalId" TEXT,
    "method" TEXT,
    "methodNormalized" TEXT,
    "finishDetail" TEXT,
    "finishPosition" TEXT,
    "finishTarget" TEXT,
    "resultRound" INTEGER,
    "resultTime" TEXT,
    "resultTimeSeconds" INTEGER,
    "resultDetails" TEXT,
    "referee" TEXT,
    "bonus" TEXT,
    "resultData" JSONB,
    "resultSyncedAt" TIMESTAMP(3),
    "externalData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fight_pkey" PRIMARY KEY ("id"),

    CONSTRAINT "Fight_eventId_fkey"
        FOREIGN KEY ("eventId")
        REFERENCES "Event"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Fight_externalId_key"
    ON "Fight"("externalId");

CREATE INDEX "Fight_eventId_cardOrder_idx"
    ON "Fight"("eventId", "cardOrder");

CREATE INDEX "Fight_status_idx"
    ON "Fight"("status");

CREATE INDEX "Fight_fighterAExternalId_idx"
    ON "Fight"("fighterAExternalId");

CREATE INDEX "Fight_fighterBExternalId_idx"
    ON "Fight"("fighterBExternalId");


-- ==========================================
-- AI ANALYSIS
-- ==========================================

CREATE TABLE "AIAnalysis" (
    "id" TEXT NOT NULL,
    "fightId" TEXT NOT NULL,
    "fighterAProbability" DOUBLE PRECISION NOT NULL,
    "fighterBProbability" DOUBLE PRECISION NOT NULL,
    "predictedWinnerId" TEXT,
    "predictedMethod" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "matchupSnapshot" JSONB NOT NULL,
    "sources" JSONB,
    "sourceVersion" TEXT NOT NULL DEFAULT 'openai-v1',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIAnalysis_pkey" PRIMARY KEY ("id"),

    CONSTRAINT "AIAnalysis_fightId_fkey"
        FOREIGN KEY ("fightId")
        REFERENCES "Fight"("id")
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);

CREATE INDEX "AIAnalysis_fightId_createdAt_idx"
    ON "AIAnalysis"("fightId", "createdAt");

CREATE INDEX "AIAnalysis_fightId_expiresAt_idx"
    ON "AIAnalysis"("fightId", "expiresAt");

COMMIT;