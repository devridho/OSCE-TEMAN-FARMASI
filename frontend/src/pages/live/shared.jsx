import React, { useState } from "react";
export const formatTime = (seconds) =>
  `${Math.floor(Math.max(0, seconds || 0) / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(Math.max(0, seconds || 0) % 60)
    .toString()
    .padStart(2, "0")}`;
export function Notice({ resource }) {
  return (
    <>
      {resource.loading && <p role="status">Memuat data…</p>}
      {resource.error && (
        <div role="alert" className="live-error">
          {resource.error} <button onClick={resource.reload}>Coba lagi</button>
        </div>
      )}
    </>
  );
}
export function Table({ columns, rows = [], rowKey = "id" }) {
  return (
    <div className="live-table">
      <table>
        <thead>
          <tr>
            {columns.map(([label]) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row[rowKey] || i}>
              {columns.map(([label, render]) => (
                <td key={label}>
                  {typeof render === "function"
                    ? render(row)
                    : (row[render] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>Belum ada data.</p>}
    </div>
  );
}
export function Form({
  title,
  fields,
  initial = {},
  submit = "Simpan",
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(initial),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function save(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await onSubmit(values);
      setMessage("Berhasil disimpan.");
    } catch (error) {
      const details = error.details?.fieldErrors || error.details || {};
      setMessage(
        [
          error.message,
          ...Object.values(details)
            .flat()
            .filter((x) => typeof x === "string"),
        ].join(" "),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="live-card live-form" onSubmit={save}>
      <h2>{title}</h2>
      {fields.map((field) => (
        <label key={field.name}>
          {field.label}
          {field.options ? (
            <select
              aria-label={field.label}
              required={field.required !== false}
              value={values[field.name] ?? ""}
              onChange={(e) =>
                setValues((v) => ({ ...v, [field.name]: e.target.value }))
              }
            >
              <option value="">Pilih…</option>
              {field.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : field.type === "textarea" ? (
            <textarea
              aria-label={field.label}
              required={field.required !== false}
              value={values[field.name] ?? ""}
              maxLength={field.maxLength}
              onChange={(e) =>
                setValues((v) => ({ ...v, [field.name]: e.target.value }))
              }
            />
          ) : (
            <input
              aria-label={field.label}
              type={field.type || "text"}
              required={field.required !== false}
              min={field.min}
              max={field.max}
              step={field.step}
              maxLength={field.maxLength}
              autoComplete={
                field.type === "password" ? "new-password" : undefined
              }
              value={values[field.name] ?? ""}
              onChange={(e) =>
                setValues((v) => ({ ...v, [field.name]: e.target.value }))
              }
            />
          )}
        </label>
      ))}
      {message && <p role="status">{message}</p>}
      <div className="live-actions">
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Menyimpan…" : submit}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Tutup
          </button>
        )}
      </div>
    </form>
  );
}
export function Action({ children, run, disabled = false }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <>
      <button
        className="btn btn-secondary btn-sm"
        disabled={busy || disabled}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await run();
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Memproses…" : children}
      </button>
      {error && (
        <span role="alert" className="live-error">
          {error}
        </span>
      )}
    </>
  );
}
