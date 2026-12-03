import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  login,
  readAuthSession,
  resolvePostLoginPath,
  ROLE_LABEL,
  saveAuthSession,
  validateLoginForm,
} from "../../features/auth/auth";

/**
 * Halaman masuk tiga peran (Admin, Pengawas, Peserta) — autentikasi server.
 * Kontrak: POST /api/auth/login; setelah berhasil diarahkan ke beranda sesuai peran.
 */
export default function MasukPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from;
  const reason = location.state?.reason;
  const logoutWarning = location.state?.warning;

  const [form, setForm] = useState({ email: "", password: "" });
  const [touched, setTouched] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [success, setSuccess] = useState(null);
  const emailRef = useRef(null);

  const existing = readAuthSession();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Masuk | OSCE Farma 3D";
    emailRef.current?.focus();
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setLockSeconds(left => Math.max(0, left - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds, form.email]);

  const liveCheck = validateLoginForm(form);
  const visibleErrors = {
    email: fieldErrors.email || (touched.email ? liveCheck.errors.email : null),
    password: fieldErrors.password || (touched.password ? liveCheck.errors.password : null),
  };

  const updateField = (field) => (event) => {
    setForm((prev) => ({ ...prev, [field]: event.target.value }));
    setFieldErrors((prev) => ({ ...prev, [field]: null }));
    if (formError?.code === "INVALID_CREDENTIALS") setFormError(null);
  };


  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || lockSeconds > 0) return;
    setTouched({ email: true, password: true });
    const check = validateLoginForm(form);
    if (!check.isValid) {
      setFieldErrors(check.errors);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const session = await login(form);
      saveAuthSession(session);
      setSuccess(session.user);
      const target = resolvePostLoginPath(session.user.role, fromPath);
      setTimeout(() => navigate(target, { replace: true }), 600);
    } catch (err) {
      if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      if (err.code === "TOO_MANY_ATTEMPTS") setLockSeconds(err.retryAfterSeconds || 60);
      setFormError({ code: err.code, message: err.message, attemptsLeft: err.attemptsLeft });
      setForm((prev) => ({ ...prev, password: "" }));
      setTouched((prev) => ({ ...prev, password: false }));
    } finally {
      setSubmitting(false);
    }
  };

  const locked = lockSeconds > 0;

  return (
    <div className="login-page">
      <section className="login-brand" aria-hidden="true">
        <div className="login-brand-inner">
          <span className="login-brand-mark">OSCE</span>
          <h1 className="login-brand-title">OSCE Farmasi 3D</h1>
          <p className="login-brand-text">
            Ujian keterampilan klinis apoteker berbasis simulasi 3D: 10 station, rotasi terjadwal, waktu dikendalikan server.
          </p>
          <ul className="login-brand-points">
            <li>Peserta: jadwal station & sisa waktu</li>
            <li>Pengawas: papan pantau realtime</li>
            <li>Admin: ujian, sesi, dan rekap nilai</li>
          </ul>
        </div>
      </section>

      <main className="login-panel">
        <div className="login-card">
          <header className="login-card-head">
            <h2>Masuk ke akun Anda</h2>
            <p>Gunakan email dan kata sandi yang diberikan panitia ujian.</p>
          </header>

          {existing && !success && (
            <div className="login-notice" role="status">
              Anda masih masuk sebagai <strong>{existing.user.nama}</strong> ({ROLE_LABEL[existing.user.role]}).{" "}
              <button
                type="button"
                className="login-link-btn"
                onClick={() => navigate(resolvePostLoginPath(existing.user.role, fromPath), { replace: true })}
              >
                Lanjutkan ke beranda
              </button>
            </div>
          )}

          {reason === "logout" && !existing && !success && (
            <div className="login-notice login-notice--done" role="status">
              Anda telah keluar dengan aman.{logoutWarning ? ` ${logoutWarning}` : ""}
            </div>
          )}

          {reason === "expired" && !existing && !success && (
            <div className="login-notice login-notice--warn" role="status">
              Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.
            </div>
          )}

          {reason === "required" && fromPath && !existing && !success && (
            <div className="login-notice" role="status">
              Silakan masuk terlebih dahulu untuk membuka halaman tersebut.
            </div>
          )}

          {formError && (
            <div className={`login-alert ${locked ? "login-alert--locked" : ""}`} role="alert">
              <strong>{locked ? "Akses dikunci sementara" : "Gagal masuk"}</strong>
              <span>
                {locked ? `Terlalu banyak percobaan masuk. Coba lagi dalam ${lockSeconds} detik.` : formError.message}
              </span>
              {formError.code === "INVALID_CREDENTIALS" && formError.attemptsLeft > 0 && formError.attemptsLeft <= 3 && (
                <span className="login-alert-hint">Sisa {formError.attemptsLeft} percobaan sebelum akses dikunci sementara.</span>
              )}
            </div>
          )}

          {success ? (
            <div className="login-success" role="status">
              <strong>Berhasil masuk sebagai {ROLE_LABEL[success.role]}.</strong>
              <span>Mengalihkan ke beranda {success.nama}…</span>
            </div>
          ) : (
            <form className="login-form" onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label className="form-label" htmlFor="login-email">Email</label>
                <input
                  ref={emailRef}
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  className={`form-input ${visibleErrors.email ? "form-input--error" : ""}`}
                  value={form.email}
                  onChange={updateField("email")}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  aria-invalid={Boolean(visibleErrors.email)}
                  aria-describedby={visibleErrors.email ? "login-email-error" : undefined}
                  placeholder="nama@osce.id"
                  disabled={submitting}
                />
                {visibleErrors.email && (
                  <span id="login-email-error" className="form-error-text">{visibleErrors.email}</span>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="login-password">Kata sandi</label>
                <div className="login-password-wrap">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    className={`form-input ${visibleErrors.password ? "form-input--error" : ""}`}
                    value={form.password}
                    onChange={updateField("password")}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    aria-invalid={Boolean(visibleErrors.password)}
                    aria-describedby={visibleErrors.password ? "login-password-error" : undefined}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="login-toggle-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                  >
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
                {visibleErrors.password && (
                  <span id="login-password-error" className="form-error-text">{visibleErrors.password}</span>
                )}
              </div>

              <button type="submit" className="btn btn-primary login-submit" disabled={submitting || locked}>
                {submitting ? (
                  <>
                    <span className="btn-spinner" aria-hidden="true" /> Memeriksa akun…
                  </>
                ) : locked ? (
                  `Coba lagi dalam ${lockSeconds} dtk`
                ) : (
                  "Masuk"
                )}
              </button>
            </form>
          )}

          
        </div>
      </main>
    </div>
  );
}
