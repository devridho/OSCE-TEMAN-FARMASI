import rateLimit from "express-rate-limit";

export const participantActionRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120, // maks 120 aksi/menit per peserta/IP untuk melindungi server pada 500 peserta serentak
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "Terlalu banyak permintaan pengiriman tindakan. Coba kembali beberapa detik lagi.",
    },
  },
});

/**
 * Lapisan kedua di depan POST /api/auth/login: batas per IP (penguncian per akun ada di authService).
 * 30 percobaan / 5 menit cukup untuk satu ruang ujian di balik NAT, tetapi menghambat tebakan massal.
 */
export const loginRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  message: {
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Terlalu banyak percobaan masuk dari jaringan ini. Coba lagi beberapa menit lagi.",
    },
  },
});
