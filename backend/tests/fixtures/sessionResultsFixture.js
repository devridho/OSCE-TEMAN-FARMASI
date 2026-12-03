/** Data mentah sesi (bentuk hasil query Prisma) untuk uji rekap hasil & statistik station. */
const graded = (id, stationId, urutanRotasi, nilai, grader = "Pengawas Satu") => ({
  id,
  stationId,
  urutanRotasi,
  status: "DINILAI",
  result: {
    nilai: { toString: () => String(nilai) },
    ambangLulus: "70.00",
    lulus: nilai >= 70,
    catatan: "catatan",
    dinilaiOleh: "pg-1",
    grader: { nama: grader },
    dinilaiAt: new Date("2026-12-10T09:30:00.000Z"),
    revisi: 0,
  },
});

export function buildRawSession() {
  const stations = [1, 2, 3].map((n) => ({ id: `st-${n}`, urutan: n, nama: `Station ${n}`, skenarioConfig: { kodeSkenario: `SCN-0${n}` } }));
  return {
    id: "ses-1",
    examId: "exm-1",
    nama: "Gelombang 1",
    status: "SELESAI",
    mulaiAt: new Date("2026-12-10T08:00:00.000Z"),
    selesaiAt: new Date("2026-12-10T09:00:00.000Z"),
    exam: { id: "exm-1", nama: "Ujian Nasional", ambangLulus: "70.00", stations },
    participants: [
      {
        id: "ep-1",
        userId: "u-1",
        status: "SELESAI",
        user: { nama: "Ayu", email: "ayu@osce.id", nomorPeserta: "OSCE-1" },
        stationAttempts: [graded("a1", "st-1", 1, 80), graded("a2", "st-2", 2, 90), graded("a3", "st-3", 3, 70)],
      },
      {
        id: "ep-2",
        userId: "u-2",
        status: "SELESAI",
        user: { nama: "Bima", email: "bima@osce.id", nomorPeserta: "OSCE-2" },
        stationAttempts: [graded("b1", "st-2", 1, 60), graded("b2", "st-3", 2, 65), graded("b3", "st-1", 3, 70.5)],
      },
      {
        id: "ep-3",
        userId: "u-3",
        status: "BERJALAN",
        user: { nama: "Citra", email: "citra@osce.id", nomorPeserta: "OSCE-3" },
        stationAttempts: [
          graded("c1", "st-3", 1, 88),
          { id: "c2", stationId: "st-1", urutanRotasi: 2, status: "TERKUNCI", result: null },
        ],
      },
    ],
  };
}
