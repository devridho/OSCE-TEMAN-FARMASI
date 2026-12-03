import React, { useEffect, useRef, useState } from "react";
import { session } from "../../lib/api";

export default function GodotStation({ attemptId, locked, onAction, scene }) {
  const frame = useRef(null);
  const callback = useRef(onAction);
  callback.current = onAction;
  const lock = useRef(locked);
  lock.current = locked;
  const [status, setStatus] = useState("Memuat ruang simulasi 3D…");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let ready = false;
    const timer = setTimeout(() => {
      if (!ready) setStatus("Simulasi belum siap. Coba muat ulang atau gunakan alternatif tindakan di bawah.");
    }, 45000);
    function receive(event) {
      if (event.source !== frame.current?.contentWindow || event.origin === "null") return;
      try {
        const trusted = "Origin" in globalThis
          ? Origin.from(event).isSameOrigin(Origin.from(window))
          : new URL(event.origin).origin === window.location.origin;
        if (!trusted || !event.data || typeof event.data !== "object") return;
      } catch { return; }
      if (event.data.type === "osce:ready") {
        frame.current.contentWindow.postMessage({ type: "osce:init", attemptId, token: session()?.token }, window.location.origin);
        if (lock.current) frame.current.contentWindow.postMessage({ type: "osce:lock" }, window.location.origin);
      }
      if (event.data.type === "osce:state" && event.data.attemptId === attemptId) {
        ready = event.data.ready === true;
        setStatus(event.data.locked ? "Simulasi terkunci — menunggu verifikasi server atau station telah berakhir." : "Simulasi terhubung. Klik objek atau gunakan tombol bernomor, lalu catat tindakan.");
        if (event.data.actionChanged === true) callback.current?.();
      }
    }
    window.addEventListener("message", receive);
    return () => { clearTimeout(timer); window.removeEventListener("message", receive); };
  }, [attemptId, revision]);

  useEffect(() => {
    if (locked) frame.current?.contentWindow?.postMessage({ type: "osce:lock" }, window.location.origin);
  }, [locked]);

  return <section className="godot-station" aria-label={`Simulasi 3D ${scene.title}`}>
    <h3>Ruang Simulasi 3D</h3>
    <p role="status">{status}</p>
    <iframe key={`${attemptId}-${revision}`} ref={frame}
      src={scene.url}
      title={`Godot 3D — ${scene.title}`}
      className="godot-frame" allow="fullscreen" />
    <button type="button" onClick={() => { setStatus("Memuat ulang simulasi…"); setRevision(value => value + 1); }}>Muat Ulang Simulasi</button>
    <p>Gunakan Tab untuk mengakses kontrol simulasi. Alternatif tindakan HTML tersedia di bawah untuk pembaca layar atau perangkat tanpa WebGL 2.</p>
  </section>;
}
