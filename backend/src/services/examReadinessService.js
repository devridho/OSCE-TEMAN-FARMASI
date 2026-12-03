const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;

/**
 * Menghitung kelengkapan paket ujian sebelum boleh berstatus SIAP.
 * Logika selaras dengan panel admin (frontend evaluateExamReadiness):
 * - count: jumlah station terdefinisi >= jumlahStation
 * - active: seluruh station aktif
 * - scenario: tiap station punya skenarioPath & versi semver
 * - sequence: urutan 1..N tanpa celah
 * Persentase = 70% rasio jumlah station + 30% syarat kualitas.
 */
export function evaluateExamReadiness(exam) {
  if (!exam) {
    return {
      configuredCount: 0,
      targetCount: 10,
      activeCount: 0,
      scenarioCount: 0,
      percentage: 0,
      isReady: false,
      checks: [],
    };
  }

  const targetCount = Number(exam.jumlahStation || 10);
  const stations = exam.stations || [];
  const configuredCount = stations.length;
  const activeCount = stations.filter((st) => st.isActive !== false).length;
  const scenarioCount = stations.filter(
    (st) => Boolean(String(st.skenarioPath || "").trim()) && SEMVER_PATTERN.test(String(st.versiSkenario || "").trim())
  ).length;

  const sortedOrders = stations.map((st) => st.urutan).sort((a, b) => a - b);
  const sequenceValid = configuredCount > 0 && sortedOrders.every((order, index) => order === index + 1);

  const countMet = configuredCount >= targetCount;
  const activeMet = countMet && activeCount === configuredCount;
  const scenarioMet = countMet && scenarioCount === configuredCount;
  const sequenceMet = countMet && sequenceValid;

  const checks = [
    {
      id: "count",
      label: `Kelengkapan station (${configuredCount}/${targetCount})`,
      passed: countMet,
      detail: countMet
        ? `Seluruh ${targetCount} station sudah terdefinisi.`
        : `Masih kurang ${Math.max(targetCount - configuredCount, 0)} station lagi.`,
    },
    {
      id: "active",
      label: `Station berstatus aktif (${activeCount}/${targetCount})`,
      passed: activeMet,
      detail: activeMet ? "Semua station aktif dan siap masuk rotasi." : "Pastikan seluruh station berstatus Aktif.",
    },
    {
      id: "scenario",
      label: `Skenario 3D terpasang (${scenarioCount}/${targetCount})`,
      passed: scenarioMet,
      detail: scenarioMet
        ? "Setiap station memiliki path skenario & versi semver."
        : "Pasangkan paket skenario Godot 4.3 di semua station.",
    },
    {
      id: "sequence",
      label: `Urutan station berurutan (#01 s.d. #${String(targetCount).padStart(2, "0")})`,
      passed: sequenceMet,
      detail: sequenceMet ? "Penomoran rotasi berurutan tanpa celah." : "Lengkapi dan susun nomor urutan station 1..N.",
    },
  ];

  const countRatio = Math.min(configuredCount / Math.max(targetCount, 1), 1);
  const qualityPassed = [activeMet, scenarioMet, sequenceMet].filter(Boolean).length;
  const percentage = Math.round(countRatio * 70 + (qualityPassed / 3) * 30);

  return {
    configuredCount,
    targetCount,
    activeCount,
    scenarioCount,
    percentage,
    isReady: countMet && activeMet && scenarioMet && sequenceMet,
    checks,
  };
}

/**
 * Status yang seharusnya setelah station berubah: ujian SIAP yang tidak lagi lengkap
 * otomatis turun ke DRAFT. Status lain tidak diubah di sini.
 */
export function resolveStatusAfterStationChange(exam) {
  if (exam?.status === "SIAP" && !evaluateExamReadiness(exam).isReady) {
    return "DRAFT";
  }
  return exam?.status;
}
