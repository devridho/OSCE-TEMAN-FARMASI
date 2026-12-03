import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { api, session, clearSession } from "../lib/api";

export function useResource(path, intervalMs = 0) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  const sequence = useRef(0);
  const controller = useRef(null);
  const reload = useCallback(async () => {
    const version = ++sequence.current;
    controller.current?.abort();
    if (!path) {
      setState({ data: null, error: "", loading: false });
      return;
    }
    const request = new AbortController();
    controller.current = request;
    try {
      const data = await api(path, { signal: request.signal });
      if (version === sequence.current)
        setState({ data, error: "", loading: false });
    } catch (error) {
      if (!request.signal.aborted && version === sequence.current)
        setState((s) => ({ ...s, error: error.message, loading: false }));
    }
  }, [path]);
  useEffect(() => {
    setState({ data: null, error: "", loading: !!path });
    reload();
    const timer = intervalMs && setInterval(reload, intervalMs);
    return () => {
      ++sequence.current;
      controller.current?.abort();
      if (timer) clearInterval(timer);
    };
  }, [reload, intervalMs]);
  return { ...state, reload };
}

export function useRealtime({ sessionId, attemptId, onEvent }) {
  const callback = useRef(onEvent);
  callback.current = onEvent;
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const token = session()?.token;
    if (!token || (!sessionId && !attemptId)) return;
    const socket = io({ auth: { token } });
    const join = () => {
      socket
        .timeout(5000)
        .emit(
          attemptId ? "participant:join" : "monitor:join",
          attemptId ? { attemptId } : { sessionId },
          (error, ack) => setConnected(!error && ack?.ok === true),
        );
      callback.current?.("reconnected");
    };
    socket.on("connect", join);
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", () => setConnected(false));
    socket.on("auth:revoked", () => {
      clearSession();
      window.dispatchEvent(new Event("auth:expired"));
    });
    const events = [
      "timer:tick",
      "session:monitor_tick",
      "station:locked",
      "rotation:next",
      "participant:progress",
      "session:status",
      "incident:created",
    ];
    for (const event of events)
      socket.on(event, (data) => callback.current?.(event, data));
    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [sessionId, attemptId]);
  return connected;
}

// Interpolate only elapsed monotonic time since a server snapshot. Client wall-clock changes do not extend an attempt.
export function useRemaining(seconds, serverTime) {
  const [remaining, setRemaining] = useState(seconds || 0);
  useEffect(() => {
    const start = performance.now();
    const tick = () =>
      setRemaining(
        Math.max(
          0,
          Math.ceil((seconds || 0) - (performance.now() - start) / 1000),
        ),
      );
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [seconds, serverTime]);
  return remaining;
}
