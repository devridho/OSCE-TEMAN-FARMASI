-- CreateIndex
CREATE INDEX "Exam_nama_idx" ON "Exam"("nama");

-- CreateIndex
CREATE INDEX "Exam_createdBy_createdAt_idx" ON "Exam"("createdBy", "createdAt");

-- CreateIndex
CREATE INDEX "Station_skenarioPath_versiSkenario_idx" ON "Station"("skenarioPath", "versiSkenario");
