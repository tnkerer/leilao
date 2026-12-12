"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { LOT_MS } from "./config";

export const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");

export function store(kind) {
  const s = () => (kind === "session" ? window.sessionStorage : window.localStorage);
  return {
    get(k) {
      try { return s().getItem(k); } catch { return null; }
    },
    set(k, v) {
      try { s().setItem(k, v); } catch {}
    },
    del(k) {
      try { s().removeItem(k); } catch {}
    },
  };
}

// Busca o estado periodicamente e mantém o relógio alinhado ao servidor.
export function usePoll(url, headers, enabled = true) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const offset = useRef(0);
  const headersKey = JSON.stringify(headers || {});

  const refresh = useCallback(async () => {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { headers: JSON.parse(headersKey), cache: "no-store" });
      const j = await r.json();
      const t1 = Date.now();
      if (j && j.now) offset.current = j.now - (t0 + t1) / 2;
      if (!r.ok && j && j.error) setError(j.error);
      else setError(null);
      setData(j);
      return j;
    } catch {
      setError("Sem conexão. Tentando de novo...");
      return null;
    }
  }, [url, headersKey]);

  const running = data && data.lot && data.lot.status === "running";

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let timer;
    const loop = async () => {
      if (stop) return;
      if (document.visibilityState === "visible") await refresh();
      timer = setTimeout(loop, running ? 1000 : 2500);
    };
    loop();
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh, enabled, running]);

  const serverNow = useCallback(() => Date.now() + offset.current, []);
  return { data, error, refresh, serverNow };
}

export function useCountdown(lot, serverNow) {
  const [, tick] = useState(0);
  const running = lot && lot.status === "running";
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(id);
  }, [running]);
  if (!running) return 0;
  return Math.max(0, lot.endsAt - serverNow());
}

export function Timer({ ms, running }) {
  const secs = Math.ceil(ms / 1000);
  const pct = Math.min(100, (ms / LOT_MS) * 100);
  const cls = !running ? "timer off" : secs <= 10 ? "timer hot" : "timer";
  return (
    <div className={cls}>
      <div className="timer-num">{running ? `${secs}s` : "0s"}</div>
      <div className="timer-bar"><div style={{ width: `${running ? pct : 0}%` }} /></div>
    </div>
  );
}
