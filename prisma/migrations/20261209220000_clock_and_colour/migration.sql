-- Project colour, cover, and site pin. Clock-in entries store coordinates on the entry only.
ALTER TABLE "Project" ADD COLUMN "colour" TEXT NOT NULL DEFAULT 'terra';
ALTER TABLE "Project" ADD COLUMN "coverKey" TEXT;
ALTER TABLE "Project" ADD COLUMN "siteLatitude" REAL;
ALTER TABLE "Project" ADD COLUMN "siteLongitude" REAL;
ALTER TABLE "Project" ADD COLUMN "siteRadiusM" INTEGER NOT NULL DEFAULT 300;

CREATE TABLE "ClockEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "workDate" TEXT NOT NULL,
    "clockInAt" DATETIME NOT NULL,
    "clockOutAt" DATETIME,
    "inLat" REAL,
    "inLng" REAL,
    "outLat" REAL,
    "outLng" REAL,
    "inNoLocation" BOOLEAN NOT NULL DEFAULT false,
    "outNoLocation" BOOLEAN NOT NULL DEFAULT false,
    "farFromSite" BOOLEAN NOT NULL DEFAULT false,
    "farReason" TEXT,
    "distanceM" REAL,
    "note" TEXT,
    "photoKey" TEXT,
    "forgotClockOut" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ClockEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClockEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ClockBreak" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entryId" TEXT NOT NULL,
    "startAt" DATETIME NOT NULL,
    "endAt" DATETIME,
    "startLat" REAL,
    "startLng" REAL,
    "endLat" REAL,
    "endLng" REAL,
    "startNoLocation" BOOLEAN NOT NULL DEFAULT false,
    "endNoLocation" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "ClockBreak_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ClockEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ClockCorrection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entryId" TEXT NOT NULL,
    "editorId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ClockCorrection_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "ClockEntry" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClockCorrection_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "ClockEntry_userId_workDate_idx" ON "ClockEntry"("userId", "workDate");
CREATE INDEX "ClockEntry_projectId_workDate_idx" ON "ClockEntry"("projectId", "workDate");
CREATE INDEX "ClockBreak_entryId_idx" ON "ClockBreak"("entryId");
CREATE INDEX "ClockCorrection_entryId_createdAt_idx" ON "ClockCorrection"("entryId", "createdAt");
