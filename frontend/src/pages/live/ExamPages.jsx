import React, { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../lib/api";
import { useRealtime, useRemaining, useResource } from "../../hooks/useLive";
import { Action, Form, Notice, Table, formatTime } from "./shared";
import GodotStation from "../../components/peserta/GodotStation";
import godotScenes from "../../features/peserta/godotScenes.json";
export function Participant() {
  const resource = useResource("/participant/sessions/active", 10000),
    navigate = useNavigate();
  const data = resource.data,
    attempt = data?.activeAttempt;
  const [tick, setTick] = useState(null);
  const connected = useRealtime({
    attemptId: attempt?.id,
    onEvent: (event, payload) => {
      if (event === "timer:tick") setTick(payload);
      else resource.reload();
    },
  });
  const snapshot = tick?.attemptId === attempt?.id ? tick : null;
  const seconds = useRemaining(
    snapshot?.sisaDetik ?? attempt?.sisaWaktuDetik,
    snapshot?.serverTime ?? data?.serverTime,
  );
  return (
    <>
      <h1>Dashboard Peserta</h1>
      <Notice resource={resource} />
      {data && !data.session && (
        <div className="live-card">
          Anda belum terdaftar dalam sesi ujian. Hubungi panitia.
        </div>
      )}
      {data?.session && (
        <>
          <section className="live-card">
            <h2>{data.exam.nama}</h2>
            <p>
              {data.session.nama} · {data.session.status}
            </p>
            <p>
              Jadwal: {new Date(data.session.mulaiAt).toLocaleString("id-ID")}
            </p>
            {data.session.status === "TERJADWAL" && (
              <p role="status">
                Menunggu panitia memulai sesi. Jadwal diperbarui otomatis.
              </p>
            )}
            {data.participant.status === "SELESAI" && <h2>Ujian Selesai</h2>}
            {attempt && (
              <>
                <h3>
                  Station {attempt.urutanRotasi}: {attempt.station.nama}
                </h3>
                <strong className="live-timer">{formatTime(seconds)}</strong>
                <p>
                  {connected
                    ? "Terhubung real-time"
                    : "Sinkronisasi REST setiap 10 detik"}
                </p>
                <Action
                  disabled={
                    !!resource.error ||
                    !["BELUM", "BERJALAN"].includes(attempt.status) ||
                    (attempt.status === "BERJALAN" && seconds === 0)
                  }
                  run={async () => {
                    await api(`/participant/attempts/${attempt.id}/start`, {
                      method: "POST",
                    });
                    navigate(`/peserta/station/${attempt.id}`);
                  }}
                >
                  Masuk Station
                </Action>
              </>
            )}
          </section>
          <Table
            rows={data.attempts}
            columns={[
              ["Rotasi", "urutanRotasi"],
              ["Station", (a) => a.station?.nama],
              ["Status", "status"],
            ]}
          />
        </>
      )}
    </>
  );
}
export function Station() {
  const { attemptId } = useParams();
  const resource = useResource(`/participant/attempts/${attemptId}`, 10000);
  const [tick, setTick] = useState(null),
    [notice, setNotice] = useState("");
  const pending = useRef(new Map());
  const connected = useRealtime({
    attemptId,
    onEvent: (event, payload) => {
      if (event === "timer:tick") setTick(payload);
      else {
        if (event === "rotation:next")
          setNotice(
            "Station berikutnya tersedia. Kembali ke dashboard untuk melanjutkan.",
          );
        resource.reload();
      }
    },
  });
  const data = resource.data,
    attempt = data?.attempt;
  const seconds = useRemaining(
    tick?.attemptId === attemptId ? tick.sisaDetik : attempt?.sisaWaktuDetik,
    tick?.attemptId === attemptId ? tick.serverTime : data?.serverTime,
  );
  const locked =
    !!resource.error || attempt?.status !== "BERJALAN" || seconds <= 0;
  const submitAction = async (action) => {
    let body = pending.current.get(action.tipeAksi);
    if (!body) {
      body = {
        tipeAksi: action.tipeAksi,
        payload: { objekId: action.objekId },
        clientTimestamp: new Date().toISOString(),
        idempotencyKey: crypto.randomUUID(),
      };
      pending.current.set(action.tipeAksi, body);
    }
    try {
      await api(`/participant/attempts/${attemptId}/actions`, {
        method: "POST",
        body,
      });
      pending.current.delete(action.tipeAksi);
      setNotice("Tindakan tersimpan di server.");
      await resource.reload();
    } catch (error) {
      if (error.status && error.status < 500)
        pending.current.delete(action.tipeAksi);
      await resource.reload();
      throw error;
    }
  };
  return (
    <>
      <h1>Pelaksanaan Station</h1>
      <Link to="/peserta/dashboard">Kembali ke Dashboard</Link>
      <Notice resource={resource} />
      {data && (
        <>
          <section className="live-card">
            <h2>{attempt.station.nama}</h2>
            <strong className="live-timer">{formatTime(seconds)}</strong>
            <p>
              {connected
                ? "Terhubung real-time"
                : "Koneksi real-time terputus — memakai REST setiap 10 detik"}
            </p>
            {locked && (
              <p role="alert">
                Station terkunci atau tidak dapat diverifikasi. Tindakan
                dinonaktifkan.
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            <p>{data.scenario.vignette}</p>
            {godotScenes[data.scenario.kodeSkenario] ? (
              <GodotStation key={attemptId} attemptId={attemptId} scene={godotScenes[data.scenario.kodeSkenario]} locked={locked} onAction={resource.reload} />
            ) : <p className="live-warning">
              Modul 3D belum tersedia pada instalasi ini. Tindakan di bawah
              dicatat langsung ke server; tampilan ini bukan simulasi Godot.
            </p>}
            <h3>Alternatif Tindakan</h3>
            <div className="live-grid">
              {data.scenario.aksiTersedia.map((action) => (
                <div key={action.tipeAksi} className="live-card">
                  <h3>{action.label}</h3>
                  <p>{action.detail}</p>
                  <Action disabled={locked} run={() => submitAction(action)}>
                    Catat: {action.label}
                  </Action>
                </div>
              ))}
            </div>
          </section>
          <section className="live-card">
            <h2>Riwayat Tindakan</h2>
            <Table
              rows={data.actionLogs}
              columns={[
                [
                  "Waktu server",
                  (a) =>
                    new Date(a.serverTimestamp).toLocaleTimeString("id-ID"),
                ],
                ["Tindakan", "tipeAksi"],
                ["Hasil", (a) => (a.isValid ? "Diterima" : "Ditolak")],
                ["Alasan", "alasanValidasi"],
              ]}
            />
          </section>
        </>
      )}
    </>
  );
}
export function Monitor() {
  const sessions = useResource("/supervisor/sessions");
  const [selected, select] = useState(""),
    [incident, setIncident] = useState(null),
    [ticks, setTicks] = useState(null),
    [query, setQuery] = useState("");
  const id = selected || sessions.data?.sessions?.[0]?.id;
  const monitor = useResource(
      id ? `/supervisor/sessions/${id}/monitor` : null,
      10000,
    ),
    history = useResource(
      id ? `/supervisor/sessions/${id}/incidents` : null,
      10000,
    );
  const connected = useRealtime({
    sessionId: id,
    onEvent: (event, payload) => {
      if (event === "session:monitor_tick") setTicks(payload);
      else {
        monitor.reload();
        history.reload();
      }
    },
  });
  const participants = (monitor.data?.participants || [])
    .map((p) => {
      const update =
        ticks?.sessionId === id
          ? ticks.participants.find((t) => t.participantId === p.participantId)
          : null;
      return update
        ? {
            ...p,
            sisaWaktuDetik:
              update.sisaDetik ?? update.sisaWaktuDetik ?? p.sisaWaktuDetik,
          }
        : p;
    })
    .filter((p) =>
      `${p.nama} ${p.nomorPeserta}`.toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <>
      <h1>Papan Pantau Pengawas</h1>
      <Notice resource={sessions} />
      <label>
        Sesi
        <select
          value={id || ""}
          onChange={(e) => {
            select(e.target.value);
            setTicks(null);
            setIncident(null);
          }}
        >
          {sessions.data?.sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nama} · {s.status}
            </option>
          ))}
        </select>
      </label>
      {!sessions.loading && !id && <p>Belum ada penugasan sesi.</p>}
      <p role="status">
        {connected
          ? "Terhubung real-time"
          : "Sinkronisasi REST setiap 10 detik"}
      </p>
      <Notice resource={monitor} />
      <label>
        Cari peserta
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <Table
        rows={participants}
        rowKey="participantId"
        columns={[
          ["Peserta", "nama"],
          ["Nomor", "nomorPeserta"],
          ["Station", "activeStationName"],
          ["Sisa", (p) => formatTime(p.sisaWaktuDetik)],
          ["Status", "status"],
          ["Tindakan", "actionCount"],
          [
            "Insiden",
            (p) => (
              <button
                disabled={!p.activeAttemptId}
                onClick={() => setIncident(p)}
              >
                Catat Insiden
              </button>
            ),
          ],
        ]}
      />
      {incident && (
        <Form
          key={incident.activeAttemptId}
          title={`Insiden: ${incident.nama}`}
          fields={[
            {
              name: "catatan",
              label: "Catatan Insiden",
              type: "textarea",
              maxLength: 2000,
            },
          ]}
          onCancel={() => setIncident(null)}
          onSubmit={async (v) => {
            await api(
              `/supervisor/attempts/${incident.activeAttemptId}/incidents`,
              { method: "POST", body: v },
            );
            setIncident(null);
            await history.reload();
            await monitor.reload();
          }}
        />
      )}
      <section className="live-card">
        <h2>Riwayat Insiden</h2>
        <Notice resource={history} />
        <Table
          rows={history.data?.incidents}
          columns={[
            ["Peserta", "participantName"],
            ["Station", "stationIndex"],
            ["Catatan", "catatan"],
            ["Pelapor", "reportedBy"],
            ["Waktu", (i) => new Date(i.createdAt).toLocaleString("id-ID")],
          ]}
        />
      </section>
    </>
  );
}
