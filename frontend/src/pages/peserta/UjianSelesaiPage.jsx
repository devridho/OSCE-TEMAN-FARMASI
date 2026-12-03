import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import ParticipantTopNav from "../../components/peserta/ParticipantTopNav";
import { fetchMockActiveParticipantSession } from "../../features/peserta/mockParticipantSession";

function formatFinishedDateTime(isoDate) {
  if (!isoDate) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

export default function UjianSelesaiPage() {
  const location = useLocation();
  const navState = location.state || null;

  const [payload, setPayload] = useState(() => navState?.sessionPayload || null);
  const [completedActionsByAttempt] = useState(() => navState?.completedActionsByAttempt || {});
  const [loading, setLoading] = useState(!navState?.sessionPayload);
  const [signedOutNotice, setSignedOutNotice] = useState(false);

  useEffect(() => {
    document.title = "Ujian Selesai | OSCE Farma 3D";
    if (navState?.sessionPayload) return undefined;

    let cancelled = false;
    fetchMockActiveParticipantSession("SELESAI")
      .then((data) => {
        if (!cancelled) setPayload(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [navState?.sessionPayload]);

  const user = payload?.user || null;
  const exam = payload?.exam || null;
  const session = payload?.session || null;
  const participant = payload?.participant || null;
  const attempts = payload?.attempts || [];

  return (
    <div className="participant-shell">
      <ParticipantTopNav
        subtitle="Konfirmasi Ujian Selesai"
        user={user}
        lastSyncedAt={payload?.serverTime || null}
      />

      <main className="dashboard-main">
        {loading ? (
          <section className="state-panel" aria-busy="true">
            <h2>Memuat ringkasan akhir ujian...</h2>
            <p>Memverifikasi seluruh 10 station yang telah terkunci di server.</p>
          </section>
        ) : (
          <>
            <section className="state-panel" aria-label="Konfirmasi seluruh station selesai">
              <span className="status-badge status-badge--locked">
                Ujian Selesai ({attempts.length} / {exam?.jumlahStation || 10} Station Terkunci)
              </span>
              <h1>Seluruh rangkaian ujian OSCE Anda telah selesai</h1>
              <p>
                Semua station telah dikunci otomatis oleh server dan catatan tindakan simulasi Anda
                tersimpan permanen. Nilai resmi akan direkap oleh panitia dan pengawas setelah sesi
                berakhir.
              </p>

              <dl className="waiting-schedule-details" style={{ width: "100%" }}>
                <div className="station-detail-item">
                  <dt className="station-detail-label">Nama Ujian</dt>
                  <dd className="station-detail-value" style={{ margin: 0 }}>
                    {exam?.nama || "Ujian OSCE Apoteker"}
                  </dd>
                </div>
                <div className="station-detail-item">
                  <dt className="station-detail-label">Gelombang / Sesi</dt>
                  <dd className="station-detail-value" style={{ margin: 0 }}>
                    {session?.nama || "-"}
                  </dd>
                </div>
                <div className="station-detail-item">
                  <dt className="station-detail-label">Waktu Selesai Tercatat (Server)</dt>
                  <dd className="station-detail-value" style={{ margin: 0 }}>
                    {formatFinishedDateTime(participant?.finishedAt || payload?.serverTime)} WIB
                  </dd>
                </div>
                <div className="station-detail-item">
                  <dt className="station-detail-label">Nomor Peserta</dt>
                  <dd className="station-detail-value participant-id" style={{ margin: 0 }}>
                    {user?.nomorPeserta || "-"}
                  </dd>
                </div>
              </dl>

              <div className="active-station-cta-row">
                <Link to="/peserta/dashboard" className="btn btn-primary">
                  Kembali ke Dashboard Peserta
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSignedOutNotice(true)}
                >
                  Keluar dari Sesi Ujian
                </button>
              </div>

              {signedOutNotice && (
                <div className="inline-feedback" role="status">
                  Sesi peserta ditandai keluar pada mode stub. Integrasi logout autentikasi JWT akan
                  terhubung pada tahap autentikasi penuh.
                </div>
              )}
            </section>

            <section className="schedule-section" aria-label="Ringkasan 10 station yang diselesaikan">
              <div className="schedule-header">
                <h2>Ringkasan Rotasi 10 Station</h2>
                <span className="participant-id">{attempts.length} station tercatat</span>
              </div>

              <div className="schedule-table-wrap">
                <table className="schedule-table">
                  <thead>
                    <tr>
                      <th scope="col">Rotasi</th>
                      <th scope="col">Nama Station</th>
                      <th scope="col">Tindakan Sesi Ini</th>
                      <th scope="col">Status Akhir</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((item) => {
                      const recordedCount = (completedActionsByAttempt[item.id] || []).length;
                      return (
                        <tr key={item.id}>
                          <td className="rotation-num">
                            #{String(item.urutanRotasi).padStart(2, "0")}
                          </td>
                          <td>
                            <div className="station-cell-title">{item.station?.nama}</div>
                          </td>
                          <td className="duration-cell">
                            {recordedCount > 0 ? `${recordedCount} tindakan` : "Tercatat server"}
                          </td>
                          <td>
                            <span className="status-badge status-badge--locked">
                              Terkunci / Selesai
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
