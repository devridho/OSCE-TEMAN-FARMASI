import React, { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../lib/api";
import { useResource } from "../../hooks/useLive";
import { Action, Form, Notice, Table } from "./shared";

export function AdminDashboard() {
  const exams = useResource("/admin/exams"),
    sessions = useResource("/admin/sessions");
  return (
    <>
      <h1>Dashboard Admin</h1>
      <Notice resource={exams} />
      <Notice resource={sessions} />
      <div className="live-grid">
        <div className="live-card">
          <h2>{exams.data?.exams.length ?? "—"} paket ujian</h2>
          <Link to="/admin/ujian">Kelola ujian & station</Link>
        </div>
        <div className="live-card">
          <h2>{sessions.data?.sessions.length ?? "—"} sesi</h2>
          <Link to="/admin/sesi">Kelola sesi & peserta</Link>
        </div>
      </div>
    </>
  );
}
const examFields = [
  { name: "nama", label: "Nama Paket Ujian", maxLength: 120 },
  { name: "tanggal", label: "Tanggal", type: "date" },
];
const stationFields = [
  { name: "nama", label: "Nama Station" },
  { name: "urutan", label: "Urutan", type: "number", min: 1, max: 10 },
  { name: "deskripsi", label: "Deskripsi", type: "textarea" },
  { name: "skenarioPath", label: "Path skenario" },
  { name: "versiSkenario", label: "Versi skenario" },
];
export function Exams() {
  const resource = useResource("/admin/exams");
  const [selected, select] = useState(""),
    [form, setForm] = useState(null);
  const exams = resource.data?.exams || [],
    exam = exams.find((e) => e.id === selected) || exams[0];
  const refresh = async () => {
    await resource.reload();
    setForm(null);
  };
  return (
    <>
      <h1>Kelola Ujian & 10 Station</h1>
      <Notice resource={resource} />
      <button
        className="btn btn-primary"
        onClick={() => setForm({ type: "exam" })}
      >
        + Buat Ujian Baru
      </button>
      {form?.type === "exam" && (
        <Form
          title="Ujian Baru"
          fields={examFields}
          initial={{ tanggal: new Date().toISOString().slice(0, 10) }}
          submit="Simpan Paket Ujian"
          onCancel={() => setForm(null)}
          onSubmit={async (values) => {
            const result = await api("/admin/exams", {
              method: "POST",
              body: {
                ...values,
                jumlahStation: 10,
                durasiStationDetik: 600,
                autoPopulateStations: true,
              },
            });
            select(result.exam?.id);
            await refresh();
          }}
        />
      )}
      <p>10 station × 600 detik. Perubahan disimpan ke database.</p>
      <Table
        rows={exams}
        columns={[
          [
            "Paket ujian",
            (e) => (
              <button
                className="live-link"
                onClick={() => {
                  select(e.id);
                  setForm(null);
                }}
              >
                {e.nama}
              </button>
            ),
          ],
          ["Tanggal", "tanggal"],
          ["Status", "status"],
          ["Station", (e) => `${e.stations.length}/${e.jumlahStation}`],
        ]}
      />
      {exam && (
        <section className="live-card">
          <h2>{exam.nama}</h2>
          <p>
            {exam.status} · {exam.durasiStationDetik} detik/station
          </p>
          <div className="live-actions">
            <Action
              disabled={!["DRAFT", "SIAP"].includes(exam.status)}
              run={async () => {
                await api(`/admin/exams/${exam.id}/status`, {
                  method: "PATCH",
                  body: { status: exam.status === "DRAFT" ? "SIAP" : "DRAFT" },
                });
                await refresh();
              }}
            >
              {exam.status === "DRAFT" ? "Tandai Siap" : "Kembalikan ke Draft"}
            </Action>
            <button
              className="btn btn-secondary"
              disabled={
                exam.status === "BERJALAN" || exam.stations.length >= 10
              }
              onClick={() =>
                setForm({
                  type: "station",
                  initial: {
                    urutan: exam.stations.length + 1,
                    versiSkenario: "1.0.0",
                    skenarioPath: "/simulations/station-01",
                  },
                })
              }
            >
              Tambah Station
            </button>
          </div>
          {form?.type === "station" && (
            <Form
              key={form.id || "new"}
              title="Identitas Station"
              fields={stationFields}
              initial={form.initial}
              onCancel={() => setForm(null)}
              onSubmit={async (values) => {
                const { skenarioPath, versiSkenario, ...identity } = values;
                let id = form.id;
                if (id) {
                  await api(`/admin/exams/${exam.id}/stations/${id}`, {
                    method: "PUT",
                    body: {
                      ...identity,
                      urutan: Number(identity.urutan),
                      isActive: true,
                    },
                  });
                } else {
                  const result = await api(`/admin/exams/${exam.id}/stations`, {
                    method: "POST",
                    body: {
                      ...identity,
                      urutan: Number(identity.urutan),
                      skenarioPath,
                      versiSkenario,
                      isActive: true,
                    },
                  });
                  id = result.stationId;
                }
                if (id)
                  await api(`/admin/exams/${exam.id}/stations/${id}/scenario`, {
                    method: "PUT",
                    body: { skenarioPath, versiSkenario },
                  });
                await refresh();
              }}
            />
          )}
          <Table
            rows={exam.stations}
            columns={[
              ["Urutan", "urutan"],
              ["Station", "nama"],
              ["Skenario", "skenarioPath"],
              ["Versi", "versiSkenario"],
              [
                "Aksi",
                (s) => (
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={exam.status === "BERJALAN"}
                    onClick={() =>
                      setForm({ type: "station", id: s.id, initial: s })
                    }
                  >
                    Sunting
                  </button>
                ),
              ],
            ]}
          />
        </section>
      )}
    </>
  );
}
export function Sessions() {
  const [directoryQuery, setDirectoryQuery] = useState("");
  const resource = useResource("/admin/sessions"),
    directory = useResource(
      "/admin/users?" +
        new URLSearchParams({ q: directoryQuery, pageSize: 50 }),
    );
  const [selected, select] = useState(""),
    [form, setForm] = useState(null);
  const sessions = resource.data?.sessions || [],
    current = sessions.find((s) => s.id === selected) || sessions[0],
    users = directory.data?.users || [];
  const refresh = async () => {
    await resource.reload();
    setForm(null);
  };
  const fields = [
    {
      name: "examId",
      label: "Paket Ujian",
      options: (resource.data?.exams || [])
        .filter((e) => ["SIAP", "BERJALAN"].includes(e.status))
        .map((e) => ({ value: e.id, label: e.nama })),
    },
    { name: "namaSesi", label: "Nama Sesi" },
    {
      name: "waktuMulai",
      label: "Waktu Mulai (waktu perangkat)",
      type: "datetime-local",
    },
    {
      name: "waktuSelesai",
      label: "Waktu Selesai (waktu perangkat)",
      type: "datetime-local",
    },
    {
      name: "kapasitasMaksimal",
      label: "Kapasitas",
      type: "number",
      min: 1,
      max: 500,
    },
  ];
  return (
    <>
      <h1>Kelola Sesi & Peserta</h1>
      <Notice resource={resource} />
      <Notice resource={directory} />
      <button className="btn btn-primary" onClick={() => setForm("session")}>
        + Buat Sesi Gelombang
      </button>
      {form === "session" && (
        <Form
          title="Sesi Baru"
          fields={fields}
          initial={{ kapasitasMaksimal: 500 }}
          onCancel={() => setForm(null)}
          onSubmit={async (v) => {
            const result = await api("/admin/sessions", {
              method: "POST",
              body: {
                ...v,
                waktuMulai: new Date(v.waktuMulai).toISOString(),
                waktuSelesai: new Date(v.waktuSelesai).toISOString(),
                durasiRotasiDetik: 600,
                kapasitasMaksimal: Number(v.kapasitasMaksimal),
              },
            });
            select(result.session?.id);
            await refresh();
          }}
        />
      )}
      <Table
        rows={sessions}
        columns={[
          [
            "Sesi",
            (s) => (
              <button
                className="live-link"
                onClick={() => {
                  select(s.id);
                  setForm(null);
                }}
              >
                {s.namaSesi}
              </button>
            ),
          ],
          ["Ujian", "examNama"],
          ["Status", "status"],
          ["Peserta", (s) => s.participants.length],
        ]}
      />
      {current && (
        <section className="live-card">
          <h2>{current.namaSesi}</h2>
          <p>
            {new Date(current.waktuMulai).toLocaleString("id-ID")} ·{" "}
            {current.status}
          </p>
          <div className="live-actions">
            <button
              className="btn btn-secondary"
              disabled={current.status !== "TERJADWAL"}
              onClick={() => setForm("participants")}
            >
              Daftarkan Peserta
            </button>
            <button
              className="btn btn-secondary"
              disabled={current.status === "SELESAI"}
              onClick={() => setForm("supervisors")}
            >
              Tugaskan Pengawas
            </button>
            <Action
              disabled={current.status !== "TERJADWAL"}
              run={async () => {
                await api(`/admin/sessions/${current.id}/start`, {
                  method: "POST",
                });
                await refresh();
              }}
            >
              Mulai Sesi
            </Action>
            <Link to={`/admin/rekap?session=${current.id}`}>Rekap hasil</Link>
          </div>
          {["participants", "supervisors"].includes(form) && (
            <label>
              Cari akun untuk penugasan
              <input
                value={directoryQuery}
                onChange={(e) => setDirectoryQuery(e.target.value)}
              />
            </label>
          )}
          {["participants", "supervisors"].includes(form) && (
            <Form
              key={form}
              title={
                form === "participants"
                  ? "Pendaftaran peserta"
                  : "Penugasan pengawas"
              }
              fields={[
                {
                  name: "userId",
                  label: "Akun",
                  options: users
                    .filter(
                      (u) =>
                        u.isActive &&
                        u.role ===
                          (form === "participants" ? "PESERTA" : "PENGAWAS"),
                    )
                    .map((u) => ({
                      value: u.id,
                      label: `${u.nama} (${u.email})`,
                    })),
                },
              ]}
              onCancel={() => setForm(null)}
              onSubmit={async (v) => {
                await api(`/admin/sessions/${current.id}/${form}`, {
                  method: "POST",
                  body: { userIds: [v.userId] },
                });
                await refresh();
              }}
            />
          )}
          <h3>Peserta</h3>
          <Table
            rows={current.participants}
            columns={[
              ["Nama", "nama"],
              ["Nomor", "nomorPeserta"],
              ["Status", "status"],
              ["Station awal", "urutanMulaiStation"],
              [
                "Aksi",
                (p) => (
                  <Action
                    disabled={current.status !== "TERJADWAL"}
                    run={async () => {
                      await api(
                        `/admin/sessions/${current.id}/participants/${p.id}`,
                        { method: "DELETE" },
                      );
                      await refresh();
                    }}
                  >
                    Keluarkan dari sesi
                  </Action>
                ),
              ],
            ]}
          />
          <h3>Pengawas</h3>
          <Table
            rows={current.supervisors}
            columns={[
              ["Nama", "nama"],
              ["Email", "email"],
              [
                "Aksi",
                (s) => (
                  <Action
                    disabled={current.status === "SELESAI"}
                    run={async () => {
                      await api(
                        `/admin/sessions/${current.id}/supervisors/${s.id}`,
                        { method: "DELETE" },
                      );
                      await refresh();
                    }}
                  >
                    Lepas penugasan
                  </Action>
                ),
              ],
            ]}
          />
        </section>
      )}
    </>
  );
}
export function Users() {
  const [q, setQ] = useState(""),
    [page, setPage] = useState(1),
    [editing, setEditing] = useState(null);
  const resource = useResource(
    "/admin/users?" + new URLSearchParams({ q, page, pageSize: 25 }),
  );
  const fields = [
    { name: "nama", label: "Nama" },
    { name: "email", label: "Email", type: "email" },
    {
      name: "role",
      label: "Peran",
      options: ["ADMIN", "PENGAWAS", "PESERTA"].map((value) => ({
        value,
        label: value,
      })),
    },
    {
      name: "nomorPeserta",
      label: "Nomor Peserta (untuk peserta)",
      required: false,
    },
    {
      name: "kodePengawas",
      label: "Kode Pengawas (untuk pengawas)",
      required: false,
    },
    ...(!editing?.id
      ? [{ name: "password", label: "Kata Sandi Awal", type: "password" }]
      : []),
  ];
  return (
    <>
      <h1>Akun Pengguna</h1>
      <label>
        Cari akun
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <button
        className="btn btn-primary"
        onClick={() => setEditing({ role: "PESERTA" })}
      >
        Tambah Akun
      </button>
      <Notice resource={resource} />
      {editing && (
        <Form
          key={editing.id || "new"}
          title="Akun Pengguna"
          fields={fields}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={async (v) => {
            const body = {
              nama: v.nama,
              email: v.email,
              role: v.role,
              nomorPeserta: v.nomorPeserta || null,
              kodePengawas: v.kodePengawas || null,
              ...(!editing.id ? { password: v.password, isActive: true } : {}),
            };
            await api(`/admin/users${editing.id ? "/" + editing.id : ""}`, {
              method: editing.id ? "PATCH" : "POST",
              body,
            });
            setEditing(null);
            await resource.reload();
          }}
        />
      )}
      <Table
        rows={resource.data?.users}
        columns={[
          ["Nama", "nama"],
          ["Email", "email"],
          ["Peran", "role"],
          ["Status", (u) => (u.isActive ? "Aktif" : "Nonaktif")],
          [
            "Aksi",
            (u) => (
              <div className="live-actions">
                <button onClick={() => setEditing(u)}>Sunting</button>
                <Action
                  run={async () => {
                    await api(`/admin/users/${u.id}`, {
                      method: "PATCH",
                      body: { isActive: !u.isActive },
                    });
                    await resource.reload();
                  }}
                >
                  {u.isActive ? "Nonaktifkan" : "Aktifkan"}
                </Action>
              </div>
            ),
          ],
        ]}
      />
      <Pagination resource={resource} page={page} setPage={setPage} />
    </>
  );
}
function Pagination({ resource, page, setPage }) {
  return (
    <div className="live-actions">
      <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
        Sebelumnya
      </button>
      <span>
        Halaman {page} / {resource.data?.totalPages || 1}
      </span>
      <button
        disabled={page >= (resource.data?.totalPages || 1)}
        onClick={() => setPage(page + 1)}
      >
        Berikutnya
      </button>
    </div>
  );
}
export function Audit() {
  const [q, setQ] = useState(""),
    [page, setPage] = useState(1);
  const resource = useResource(
    "/admin/audit-logs?" + new URLSearchParams({ q, page, pageSize: 25 }),
  );
  return (
    <>
      <h1>Log Audit</h1>
      <label>
        Cari aksi atau pelaku
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <Notice resource={resource} />
      <Table
        rows={resource.data?.logs}
        columns={[
          ["Waktu", (l) => new Date(l.createdAt).toLocaleString("id-ID")],
          ["Pelaku", (l) => l.user?.nama || "Sistem"],
          ["Aksi", "aksi"],
          ["Entitas", "entitas"],
          [
            "Detail",
            (l) => (
              <details>
                <summary>Lihat detail</summary>
                <pre>{JSON.stringify(l.metadata, null, 2)}</pre>
              </details>
            ),
          ],
        ]}
      />
      <Pagination resource={resource} page={page} setPage={setPage} />
    </>
  );
}
export function Results() {
  const sessions = useResource("/admin/results/sessions");
  const [selected, select] = useState(
      new URLSearchParams(location.search).get("session") || "",
    ),
    [grade, setGrade] = useState(null);
  const id = selected || sessions.data?.sessions?.[0]?.id;
  const result = useResource(id ? `/admin/sessions/${id}/results` : null);
  return (
    <>
      <h1>Rekap Hasil</h1>
      <Notice resource={sessions} />
      <label>
        Sesi
        <select
          value={id || ""}
          onChange={(e) => {
            select(e.target.value);
            setGrade(null);
          }}
        >
          {sessions.data?.sessions?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.namaSesi || s.nama}
            </option>
          ))}
        </select>
      </label>
      <Notice resource={result} />
      <Action
        disabled={!id}
        run={async () => {
          const response = await api(`/admin/sessions/${id}/results/export`, {
            raw: true,
          });
          const url = URL.createObjectURL(await response.blob());
          const a = document.createElement("a");
          a.href = url;
          a.download = "rekap-osce.csv";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}
      >
        Unduh CSV
      </Action>
      {grade && (
        <Form
          key={grade.attemptId}
          title={`Nilai ${grade.nama}`}
          fields={[
            {
              name: "nilai",
              label: "Nilai (0–100)",
              type: "number",
              min: 0,
              max: 100,
              step: 0.1,
            },
            {
              name: "catatan",
              label: "Catatan Penilaian",
              type: "textarea",
              required: false,
              maxLength: 500,
            },
          ]}
          initial={grade}
          onCancel={() => setGrade(null)}
          onSubmit={async (v) => {
            await api(`/admin/attempts/${grade.attemptId}/result`, {
              method: "PUT",
              body: {
                nilai: v.nilai,
                catatan: v.catatan,
                revisi: grade.revisi,
              },
            });
            setGrade(null);
            await result.reload();
          }}
        />
      )}
      {(result.data?.participants || []).map((p) => (
        <section className="live-card" key={p.examParticipantId}>
          <h2>
            {p.nama} · {p.nomorPeserta}
          </h2>
          <Table
            rows={p.attempts}
            rowKey="stationId"
            columns={[
              [
                "Station",
                (a) =>
                  result.data.stations.find((s) => s.id === a.stationId)?.nama,
              ],
              ["Status", "status"],
              ["Nilai", "nilai"],
              ["Catatan", "catatan"],
              [
                "Penilaian",
                (a) => (
                  <button
                    disabled={!["TERKUNCI", "DINILAI"].includes(a.status)}
                    onClick={() => setGrade({ ...a, nama: p.nama })}
                  >
                    Nilai Station
                  </button>
                ),
              ],
            ]}
          />
        </section>
      ))}
    </>
  );
}
