import React from "react";

/**
 * Banner transisi otomatis yang terukur saat sesi mulai aktif atau saat
 * peserta berpindah otomatis dari satu station ke station berikutnya.
 */
export default function StationTransitionBanner({
  tone = "info", // info | warning
  title,
  message,
  countdownSeconds = null,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  onDismiss,
}) {
  if (!message && !title) return null;

  return (
    <section
      className={`transition-banner transition-banner--${tone}`}
      role="status"
      aria-live="polite"
    >
      <div className="transition-banner-body">
        {title && <strong className="transition-banner-title">{title}</strong>}
        <p className="transition-banner-text">
          {message}
          {typeof countdownSeconds === "number" && countdownSeconds > 0
            ? ` (${countdownSeconds} detik)`
            : ""}
        </p>
      </div>

      <div className="transition-banner-actions">
        {actionLabel && onAction && (
          <button type="button" className="btn btn-primary btn-sm" onClick={onAction}>
            {actionLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button type="button" className="stub-btn" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="stub-btn"
            onClick={onDismiss}
            aria-label="Tutup notifikasi transisi"
          >
            Tutup
          </button>
        )}
      </div>
    </section>
  );
}
