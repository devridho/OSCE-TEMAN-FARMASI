-- CreateIndex
CREATE INDEX "Incident_reportedBy_createdAt_idx" ON "Incident"("reportedBy", "createdAt");

-- CreateIndex
CREATE INDEX "Incident_createdAt_idx" ON "Incident"("createdAt");
