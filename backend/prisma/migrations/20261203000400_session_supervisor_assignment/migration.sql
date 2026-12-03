-- Kelola Sesi & Peserta: kode pengawas unik pada akun dan admin penugas pada penugasan pengawas.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "kodePengawas" TEXT;

-- AlterTable
ALTER TABLE "SupervisorAssignment" ADD COLUMN     "assignedBy" TEXT;

-- Backfill kode pengawas (PGW-001, PGW-002, ...) untuk akun PENGAWAS yang sudah ada, urut tanggal dibuat.
WITH ordered AS (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS rn
  FROM "User"
  WHERE "role" = 'PENGAWAS'
)
UPDATE "User" u SET "kodePengawas" = 'PGW-' || LPAD(ordered.rn::text, 3, '0')
FROM ordered WHERE ordered."id" = u."id";

-- CreateIndex
CREATE UNIQUE INDEX "User_kodePengawas_key" ON "User"("kodePengawas");

-- CreateIndex
CREATE INDEX "SupervisorAssignment_assignedBy_idx" ON "SupervisorAssignment"("assignedBy");

-- AddForeignKey
ALTER TABLE "SupervisorAssignment" ADD CONSTRAINT "SupervisorAssignment_assignedBy_fkey" FOREIGN KEY ("assignedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
