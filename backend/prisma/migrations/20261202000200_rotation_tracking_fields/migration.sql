-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "durasiRotasiDetik" INTEGER;

-- AlterTable
ALTER TABLE "ExamParticipant" ADD COLUMN     "rotasiTerakhirAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "StationAttempt" ADD COLUMN     "lockedReason" TEXT;
