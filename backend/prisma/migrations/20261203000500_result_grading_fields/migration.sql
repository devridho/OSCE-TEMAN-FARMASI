-- Hasil & Rekap Ujian: ambang lulus per ujian (asumsi default 70), salinan ambang + status lulus
-- pada setiap hasil station, penghitung revisi nilai, dan waktu pembaruan.

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "ambangLulus" DECIMAL(5,2) NOT NULL DEFAULT 70;

-- AlterTable
ALTER TABLE "Result" ADD COLUMN     "ambangLulus" DECIMAL(5,2) NOT NULL DEFAULT 70,
ADD COLUMN     "lulus" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "revisi" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill status lulus untuk hasil yang sudah ada.
UPDATE "Result" SET "lulus" = ("nilai" >= "ambangLulus"), "updatedAt" = "dinilaiAt";

-- CreateIndex
CREATE INDEX "Result_lulus_idx" ON "Result"("lulus");
