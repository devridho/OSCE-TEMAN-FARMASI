-- Kelola Sesi & Peserta: admin pendaftar peserta, indeks pencarian nomor peserta, dan urutan rotasi.

-- AlterTable
ALTER TABLE "ExamParticipant" ADD COLUMN     "registeredBy" TEXT;

-- CreateIndex
CREATE INDEX "User_nomorPeserta_idx" ON "User"("nomorPeserta");

-- CreateIndex
CREATE INDEX "ExamParticipant_sessionId_nomorRotasiAwal_idx" ON "ExamParticipant"("sessionId", "nomorRotasiAwal");

-- AddForeignKey
ALTER TABLE "ExamParticipant" ADD CONSTRAINT "ExamParticipant_registeredBy_fkey" FOREIGN KEY ("registeredBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

