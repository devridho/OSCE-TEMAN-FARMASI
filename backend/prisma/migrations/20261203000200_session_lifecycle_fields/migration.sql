-- Kelola Sesi & Peserta: status DIBATALKAN, waktu aktual transisi, alasan batal, pembuat sesi,
-- serta indeks pencarian nama sesi per paket ujian (keunikan ditegakkan di service).

-- AlterEnum
ALTER TYPE "SessionStatus" ADD VALUE 'DIBATALKAN';

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "alasanBatal" TEXT,
ADD COLUMN     "createdBy" TEXT,
ADD COLUMN     "diakhiriAt" TIMESTAMP(3),
ADD COLUMN     "dibatalkanAt" TIMESTAMP(3),
ADD COLUMN     "dimulaiAt" TIMESTAMP(3);

-- Backfill waktu aktual untuk sesi yang sudah berjalan/selesai sebelum kolom ini ada.
UPDATE "Session" SET "dimulaiAt" = "mulaiAt" WHERE "status" IN ('BERJALAN', 'SELESAI') AND "dimulaiAt" IS NULL;
UPDATE "Session" SET "diakhiriAt" = "selesaiAt" WHERE "status" = 'SELESAI' AND "diakhiriAt" IS NULL;

-- CreateIndex
CREATE INDEX "Session_mulaiAt_selesaiAt_idx" ON "Session"("mulaiAt", "selesaiAt");

-- CreateIndex
CREATE INDEX "Session_createdBy_idx" ON "Session"("createdBy");

-- CreateIndex
CREATE INDEX "Session_examId_nama_idx" ON "Session"("examId", "nama");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
