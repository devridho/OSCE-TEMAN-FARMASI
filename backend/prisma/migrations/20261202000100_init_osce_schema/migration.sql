-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'PENGAWAS', 'PESERTA');

-- CreateEnum
CREATE TYPE "ExamStatus" AS ENUM ('DRAFT', 'SIAP', 'BERJALAN', 'SELESAI');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('TERJADWAL', 'BERJALAN', 'SELESAI');

-- CreateEnum
CREATE TYPE "ParticipantStatus" AS ENUM ('TERDAFTAR', 'BERJALAN', 'SELESAI', 'TIDAK_HADIR');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('BELUM', 'BERJALAN', 'TERKUNCI', 'DINILAI');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "nomorPeserta" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exam" (
    "id" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "tanggal" DATE NOT NULL,
    "jumlahStation" INTEGER NOT NULL DEFAULT 10,
    "durasiStationDetik" INTEGER NOT NULL DEFAULT 600,
    "status" "ExamStatus" NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Exam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Station" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "urutan" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "deskripsi" TEXT NOT NULL,
    "skenarioPath" TEXT NOT NULL,
    "versiSkenario" TEXT NOT NULL DEFAULT '1.0.0',
    "skenarioConfig" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Station_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "mulaiAt" TIMESTAMP(3) NOT NULL,
    "selesaiAt" TIMESTAMP(3) NOT NULL,
    "status" "SessionStatus" NOT NULL DEFAULT 'TERJADWAL',
    "kapasitas" INTEGER NOT NULL DEFAULT 500,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupervisorAssignment" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupervisorAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExamParticipant" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nomorRotasiAwal" INTEGER NOT NULL DEFAULT 1,
    "currentStationIndex" INTEGER NOT NULL DEFAULT 0,
    "status" "ParticipantStatus" NOT NULL DEFAULT 'TERDAFTAR',
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StationAttempt" (
    "id" TEXT NOT NULL,
    "examParticipantId" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "urutanRotasi" INTEGER NOT NULL,
    "mulaiAt" TIMESTAMP(3),
    "selesaiAt" TIMESTAMP(3),
    "status" "AttemptStatus" NOT NULL DEFAULT 'BELUM',
    "sisaWaktuDetik" INTEGER NOT NULL DEFAULT 600,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StationAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActionLog" (
    "id" TEXT NOT NULL,
    "stationAttemptId" TEXT NOT NULL,
    "tipeAksi" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "clientTimestamp" TIMESTAMP(3) NOT NULL,
    "serverTimestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isValid" BOOLEAN NOT NULL DEFAULT true,
    "alasanValidasi" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "stationAttemptId" TEXT NOT NULL,
    "reportedBy" TEXT NOT NULL,
    "catatan" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Result" (
    "id" TEXT NOT NULL,
    "stationAttemptId" TEXT NOT NULL,
    "nilai" DECIMAL(5,2) NOT NULL,
    "catatan" TEXT,
    "dinilaiOleh" TEXT NOT NULL,
    "dinilaiAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Result_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "aksi" TEXT NOT NULL,
    "entitas" TEXT NOT NULL,
    "entitasId" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_role_isActive_idx" ON "User"("role", "isActive");

-- CreateIndex
CREATE INDEX "Exam_status_tanggal_idx" ON "Exam"("status", "tanggal");

-- CreateIndex
CREATE INDEX "Station_examId_isActive_idx" ON "Station"("examId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Station_examId_urutan_key" ON "Station"("examId", "urutan");

-- CreateIndex
CREATE INDEX "Session_examId_status_idx" ON "Session"("examId", "status");

-- CreateIndex
CREATE INDEX "Session_status_mulaiAt_idx" ON "Session"("status", "mulaiAt");

-- CreateIndex
CREATE INDEX "SupervisorAssignment_userId_idx" ON "SupervisorAssignment"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SupervisorAssignment_sessionId_userId_key" ON "SupervisorAssignment"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "ExamParticipant_sessionId_status_idx" ON "ExamParticipant"("sessionId", "status");

-- CreateIndex
CREATE INDEX "ExamParticipant_userId_status_idx" ON "ExamParticipant"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ExamParticipant_sessionId_userId_key" ON "ExamParticipant"("sessionId", "userId");

-- CreateIndex
CREATE INDEX "StationAttempt_status_mulaiAt_idx" ON "StationAttempt"("status", "mulaiAt");

-- CreateIndex
CREATE INDEX "StationAttempt_examParticipantId_status_idx" ON "StationAttempt"("examParticipantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StationAttempt_examParticipantId_stationId_key" ON "StationAttempt"("examParticipantId", "stationId");

-- CreateIndex
CREATE UNIQUE INDEX "StationAttempt_examParticipantId_urutanRotasi_key" ON "StationAttempt"("examParticipantId", "urutanRotasi");

-- CreateIndex
CREATE UNIQUE INDEX "ActionLog_idempotencyKey_key" ON "ActionLog"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ActionLog_stationAttemptId_serverTimestamp_idx" ON "ActionLog"("stationAttemptId", "serverTimestamp");

-- CreateIndex
CREATE INDEX "Incident_stationAttemptId_createdAt_idx" ON "Incident"("stationAttemptId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Result_stationAttemptId_key" ON "Result"("stationAttemptId");

-- CreateIndex
CREATE INDEX "Result_dinilaiOleh_dinilaiAt_idx" ON "Result"("dinilaiOleh", "dinilaiAt");

-- CreateIndex
CREATE INDEX "AuditLog_entitas_entitasId_idx" ON "AuditLog"("entitas", "entitasId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Station" ADD CONSTRAINT "Station_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupervisorAssignment" ADD CONSTRAINT "SupervisorAssignment_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupervisorAssignment" ADD CONSTRAINT "SupervisorAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamParticipant" ADD CONSTRAINT "ExamParticipant_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamParticipant" ADD CONSTRAINT "ExamParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StationAttempt" ADD CONSTRAINT "StationAttempt_examParticipantId_fkey" FOREIGN KEY ("examParticipantId") REFERENCES "ExamParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StationAttempt" ADD CONSTRAINT "StationAttempt_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActionLog" ADD CONSTRAINT "ActionLog_stationAttemptId_fkey" FOREIGN KEY ("stationAttemptId") REFERENCES "StationAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_stationAttemptId_fkey" FOREIGN KEY ("stationAttemptId") REFERENCES "StationAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_reportedBy_fkey" FOREIGN KEY ("reportedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Result" ADD CONSTRAINT "Result_stationAttemptId_fkey" FOREIGN KEY ("stationAttemptId") REFERENCES "StationAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Result" ADD CONSTRAINT "Result_dinilaiOleh_fkey" FOREIGN KEY ("dinilaiOleh") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

