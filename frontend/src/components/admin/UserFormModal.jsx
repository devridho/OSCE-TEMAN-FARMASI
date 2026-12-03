import React, { useEffect, useMemo, useRef, useState } from "react";
import { ROLE_LABEL } from "../../features/auth/auth";
import {
  getPasswordChecks,
  suggestNextKodePengawas,
  suggestNextNomorPeserta,
  USER_ROLES,
  validateUserForm,
} from "../../features/admin/mockAdminUsers";

const ROLE_HINT = {
  ADMIN: "Mengelola ujian, sesi, akun, dan rekap nilai.",
  PENGAWAS: "Memantau peserta per station pada sesi yang ditugaskan.",
  PESERTA: "Mengikuti 10 station ujian sesuai jadwal rotasi.",
};

const EMPTY_FORM = {
  nama: "",
  email: "",
  role: "PESERTA",
  nomorPeserta: "",
  kodePengawas: "",
  password: "",
  konfirmasiPassword: "",
  isActive: true,
};

/**
 * Form tambah / ubah akun pengguna dengan validasi langsung (tiruan POST & PATCH /api/admin/users).
 * - Galat ditampilkan setelah field disentuh atau setelah tombol simpan ditekan.
 * - Nomor peserta / kode pengawas diisi otomatis saat peran dipilih (boleh diubah).
 * - Akun yang sedang masuk tidak bisa mengubah perannya sendiri atau menonaktifkan dirinya.
 */
export default function UserFormModal({ isOpen, mode = "create", user = null, existingUsers = [], currentUserId = null, onClose, onSubmit }) {
  const isEdit = mode === "edit" && user;
  const isSelf = Boolean(isEdit && currentUserId && user.id === currentUserId);
  const [form, setForm] = useState(EMPTY_FORM);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [simulate, setSimulate] = useState("");
  const namaRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setForm(
      isEdit
        ? {
            ...EMPTY_FORM,
            nama: user.nama,
            email: user.email,
            role: user.role,
            nomorPeserta: user.nomorPeserta || "",
            kodePengawas: user.kodePengawas || "",
            isActive: user.isActive,
          }
        : { ...EMPTY_FORM, nomorPeserta: suggestNextNomorPeserta(existingUsers) }
    );
    setTouched({});
    setSubmitted(false);
    setServerErrors({});
    setFormError("");
    setBusy(false);
    setShowPassword(false);
    setSimulate("");
    window.requestAnimationFrame(() => namaRef.current?.focus());
    // existingUsers sengaja tidak jadi dependensi: saran nomor dihitung sekali saat dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isEdit, user]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !busy) onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, busy, onClose]);

  const validation = useMemo(
    () => validateUserForm(form, { existingUsers, editingId: isEdit ? user.id : null, currentUserId }),
    [form, existingUsers, isEdit, user, currentUserId]
  );

  if (!isOpen) return null;

  const errorFor = (key) => serverErrors[key] || ((touched[key] || submitted) && validation.errors[key]) || "";

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setServerErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError("");
  };
  const touch = (key) => setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));

  const changeRole = (role) => {
    setForm((prev) => ({
      ...prev,
      role,
      nomorPeserta: role === "PESERTA" && !prev.nomorPeserta ? suggestNextNomorPeserta(existingUsers) : prev.nomorPeserta,
      kodePengawas: role === "PENGAWAS" && !prev.kodePengawas ? suggestNextKodePengawas(existingUsers) : prev.kodePengawas,
    }));
    setServerErrors({});
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    if (!validation.isValid) {
      setFormError("Periksa kembali isian yang ditandai merah.");
      const firstKey = Object.keys(validation.errors)[0];
      document.getElementById(`user-form-${firstKey}`)?.focus();
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      await onSubmit?.(form, { simulate: simulate || null });
    } catch (err) {
      setServerErrors(err?.fieldErrors || {});
      setFormError(err?.message || "Gagal menyimpan akun.");
      setBusy(false);
    }
  };

  const passwordChecks = getPasswordChecks(form.password);
  const field = (key) => ({
    id: `user-form-${key}`,
    "aria-invalid": Boolean(errorFor(key)),
    "aria-describedby": errorFor(key) ? `user-form-${key}-error` : undefined,
    disabled: busy,
  });
  const errorText = (key) =>
    errorFor(key) ? (
      <span id={`user-form-${key}-error`} className="form-error-text">
        {errorFor(key)}
      </span>
    ) : null;
  const inputClass = (key) => `form-input ${errorFor(key) ? "form-input--error" : ""}`;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.();
      }}
    >
      <div className="modal-dialog modal-dialog--wide user-form-dialog" role="dialog" aria-modal="true" aria-labelledby="user-form-title">
        <div className="modal-header">
          <div>
            <span className="station-sequence-label">AKUN & KEAMANAN AKSES</span>
            <h2 id="user-form-title">{isEdit ? `Ubah Akun: ${user.nama}` : "Tambah Akun Pengguna"}</h2>
          </div>
          <button type="button" className="stub-btn" disabled={busy} onClick={onClose} aria-label="Tutup form akun">
            Tutup
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="user-form-nama" className="form-label">
                Nama lengkap
              </label>
              <input
                ref={namaRef}
                type="text"
                maxLength={100}
                autoComplete="off"
                className={inputClass("nama")}
                placeholder="Contoh: Nadia Kartika, S.Farm."
                value={form.nama}
                onChange={(e) => setField("nama", e.target.value)}
                onBlur={() => touch("nama")}
                {...field("nama")}
              />
              {errorText("nama")}
            </div>

            <div className="form-field">
              <label htmlFor="user-form-email" className="form-label">
                Email
              </label>
              <input
                type="email"
                maxLength={120}
                autoComplete="off"
                className={inputClass("email")}
                placeholder="nama@osce.id"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                onBlur={() => touch("email")}
                {...field("email")}
              />
              {errorText("email") || <span className="form-hint-text">Dipakai untuk masuk; harus unik.</span>}
            </div>
          </div>

          <fieldset className="form-field user-role-fieldset" disabled={busy || isSelf}>
            <legend className="form-label">Peran</legend>
            <div className="user-role-options" role="radiogroup" aria-describedby={errorFor("role") ? "user-form-role-error" : undefined}>
              {USER_ROLES.map((role) => (
                <label key={role} className={`user-role-option ${form.role === role ? "user-role-option--active" : ""}`}>
                  <input
                    type="radio"
                    name="user-role"
                    id={role === form.role ? "user-form-role" : undefined}
                    value={role}
                    checked={form.role === role}
                    onChange={() => changeRole(role)}
                  />
                  <span>
                    <strong>{ROLE_LABEL[role]}</strong>
                    <small>{ROLE_HINT[role]}</small>
                  </span>
                </label>
              ))}
            </div>
            {isSelf && <span className="form-hint-text">Peran akun Anda sendiri tidak dapat diubah.</span>}
            {errorText("role")}
          </fieldset>

          {form.role === "PESERTA" && (
            <div className="form-field">
              <div className="form-label-row">
                <label htmlFor="user-form-nomorPeserta" className="form-label">
                  Nomor peserta
                </label>
                <button
                  type="button"
                  className="stub-btn"
                  disabled={busy}
                  onClick={() => setField("nomorPeserta", suggestNextNomorPeserta(existingUsers.filter((u) => u.id !== user?.id)))}
                >
                  Isi nomor berikutnya
                </button>
              </div>
              <input
                type="text"
                maxLength={14}
                className={`${inputClass("nomorPeserta")} user-code-input`}
                placeholder="OSCE-2026-0150"
                value={form.nomorPeserta}
                onChange={(e) => setField("nomorPeserta", e.target.value.toUpperCase())}
                onBlur={() => touch("nomorPeserta")}
                {...field("nomorPeserta")}
              />
              {errorText("nomorPeserta") || <span className="form-hint-text">Format OSCE-TTTT-NNNN, unik per peserta.</span>}
            </div>
          )}

          {form.role === "PENGAWAS" && (
            <div className="form-field">
              <div className="form-label-row">
                <label htmlFor="user-form-kodePengawas" className="form-label">
                  Kode pengawas
                </label>
                <button
                  type="button"
                  className="stub-btn"
                  disabled={busy}
                  onClick={() => setField("kodePengawas", suggestNextKodePengawas(existingUsers.filter((u) => u.id !== user?.id)))}
                >
                  Isi kode kosong
                </button>
              </div>
              <input
                type="text"
                maxLength={7}
                className={`${inputClass("kodePengawas")} user-code-input`}
                placeholder="PGW-006"
                value={form.kodePengawas}
                onChange={(e) => setField("kodePengawas", e.target.value.toUpperCase())}
                onBlur={() => touch("kodePengawas")}
                {...field("kodePengawas")}
              />
              {errorText("kodePengawas") || (
                <span className="form-hint-text">Dipakai admin untuk menugaskan pengawas ke sesi dengan cepat.</span>
              )}
            </div>
          )}

          {!isEdit && (
            <div className="form-grid-2">
              <div className="form-field">
                <div className="form-label-row">
                  <label htmlFor="user-form-password" className="form-label">
                    Kata sandi awal
                  </label>
                  <button type="button" className="stub-btn" onClick={() => setShowPassword((v) => !v)} aria-pressed={showPassword}>
                    {showPassword ? "Sembunyikan" : "Tampilkan"}
                  </button>
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  maxLength={128}
                  autoComplete="new-password"
                  className={inputClass("password")}
                  value={form.password}
                  onChange={(e) => setField("password", e.target.value)}
                  onBlur={() => touch("password")}
                  {...field("password")}
                />
                {errorText("password")}
                <ul className="password-checks" aria-label="Syarat kata sandi">
                  {passwordChecks.map((c) => (
                    <li key={c.key} className={c.ok ? "password-check--ok" : ""}>
                      <span aria-hidden="true">{c.ok ? "✓" : "○"}</span> {c.label}
                      <span className="sr-only">{c.ok ? " (terpenuhi)" : " (belum)"}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="form-field">
                <label htmlFor="user-form-konfirmasiPassword" className="form-label">
                  Ulangi kata sandi
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  maxLength={128}
                  autoComplete="new-password"
                  className={inputClass("konfirmasiPassword")}
                  value={form.konfirmasiPassword}
                  onChange={(e) => setField("konfirmasiPassword", e.target.value)}
                  onBlur={() => touch("konfirmasiPassword")}
                  {...field("konfirmasiPassword")}
                />
                {errorText("konfirmasiPassword") || (
                  <span className="form-hint-text">Sampaikan kata sandi awal ke pemilik akun lewat jalur aman.</span>
                )}
              </div>
            </div>
          )}

          <div className="form-checkbox-stack">
            <label className="form-checkbox-label">
              <input
                id="user-form-isActive"
                type="checkbox"
                checked={form.isActive}
                disabled={busy || isSelf}
                onChange={(e) => setField("isActive", e.target.checked)}
              />
              <span>Akun aktif (boleh masuk)</span>
            </label>
            {isSelf && <span className="form-hint-text">Anda tidak dapat menonaktifkan akun yang sedang dipakai.</span>}
            {errorText("isActive")}
          </div>

          <div className="form-field user-simulate-field">
            <label htmlFor="user-form-simulate" className="form-label">
              Simulasi respons server (data tiruan)
            </label>
            <select id="user-form-simulate" className="form-input" value={simulate} disabled={busy} onChange={(e) => setSimulate(e.target.value)}>
              <option value="">Normal — simpan berhasil</option>
              <option value="conflict">409 — email sudah terdaftar</option>
              <option value="error">503 — server tidak dapat dihubungi</option>
            </select>
          </div>

          {formError && (
            <div className="inline-feedback inline-feedback--locked" role="alert">
              {formError}
            </div>
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Menyimpan…" : isEdit ? "Simpan Perubahan" : "Buat Akun"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
