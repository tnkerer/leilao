"use client";
import { useEffect, useState } from "react";
import { LOT_MS, BID_ADD_MS } from "@/lib/config";
import { usePoll, useCountdown, Timer, fmt, store } from "@/lib/client";

const INCS = [1, 5, 10, 50];

export default function Home() {
  const [code, setCode] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setCode(store().get("leilao_code"));
    setReady(true);
  }, []);

  if (!ready) return null;
  if (!code) return <Login onLogin={(c) => { store().set("leilao_code", c); setCode(c); }} />;
  return <Room code={code} onLogout={() => { store().del("leilao_code"); setCode(null); }} />;
}

function Login({ onLogin }) {
  const [value, setValue] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: value }),
      });
      const j = await r.json();
      if (j.ok) onLogin(j.code);
      else setErr(j.error || "Código não encontrado.");
    } catch {
      setErr("Sem conexão.");
    }
    setBusy(false);
  }

  return (
    <main className="wrap">
      <div className="top"><div className="brand"><span className="hammer">🔨</span><h1>Leilão</h1></div></div>
      <form className="card stack" onSubmit={submit}>
        <h2>Entrar no leilão</h2>
        <input
          className="code-input"
          value={value}
          onChange={(e) => setValue(e.target.value.toUpperCase())}
          placeholder="CÓDIGO"
          autoCapitalize="characters"
          autoComplete="off"
          autoFocus
          maxLength={12}
        />
        <button className="block" disabled={busy || !value.trim()}>Entrar</button>
        {err && <div className="msg err">{err}</div>}
      </form>
      <p className="foot muted">Peça seu código ao organizador. <a href="/admin">Área do admin</a></p>
    </main>
  );
}

function Room({ code, onLogout }) {
  const { data, error, refresh, serverNow } = usePoll("/api/state", { "x-code": code });
  const lot = data && data.lot;
  const ms = useCountdown(lot, serverNow);
  const [custom, setCustom] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const me = data && data.me;
  useEffect(() => {
    if (data && !data.me && !error) onLogout();
  }, [data, error, onLogout]);

  if (!data) return <main className="wrap"><p className="big-wait">Carregando...</p></main>;
  if (!me) return null;

  const running = lot && lot.status === "running" && ms > 0;
  const high = (lot && lot.high) || 0;
  const leading = lot && lot.hcode === code;
  const min = high + 1;

  async function bid(amount) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/bid", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, amount }),
      });
      const j = await r.json();
      setMsg(j.ok ? { ok: true, text: `Lance de ${fmt(amount)} registrado!` } : { ok: false, text: j.error });
      if (j.ok) setCustom("");
    } catch {
      setMsg({ ok: false, text: "Sem conexão." });
    }
    await refresh();
    setBusy(false);
  }

  const last = data.hist[0];

  return (
    <main className="wrap">
      <div className="top">
        <div className="brand"><span className="hammer">🔨</span><h1>Leilão</h1></div>
        <button className="ghost small" onClick={onLogout}>Sair</button>
      </div>

      <div className="card me">
        <div>
          <div className="label">Participante</div>
          <div className="name">{me.name}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="label">Seu saldo</div>
          <div className="bal">{fmt(me.balance)}</div>
        </div>
      </div>

      {lot && lot.status === "running" ? (
        <div className="card">
          <span className="badge live">● Ao vivo</span>
          <div className="lot-name">{lot.name}</div>
          <Timer ms={ms} running={running} />
          <div className="high">
            <div>
              <div className="label">Maior lance</div>
              <div className="value">{fmt(high)}</div>
            </div>
            <div className={leading ? "leader mine" : "leader"}>
              {lot.hname ? (leading ? <b>Você está ganhando!</b> : <>de <b>{lot.hname}</b></>) : "Sem lances ainda"}
            </div>
          </div>
        </div>
      ) : (
        <div className="card">
          <p className="big-wait">Aguardando o próximo produto...</p>
          {last && (
            <p className="center muted" style={{ marginTop: -8 }}>
              Último lote: <b style={{ color: "var(--text)" }}>{last.name}</b>{" "}
              {last.winner ? <>arrematado por <b style={{ color: "var(--text)" }}>{last.winner}</b> por {fmt(last.price)}</> : "sem lances"}
            </p>
          )}
        </div>
      )}

      {running && (
        <div className="card">
          <h2>Dar lance</h2>
          <div className="quick">
            {INCS.map((inc) => {
              const v = high + inc;
              return (
                <button key={inc} disabled={busy || leading || v > me.balance} onClick={() => bid(v)}>
                  {fmt(v)}
                  <small>+{inc}</small>
                </button>
              );
            })}
          </div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); bid(Number(custom)); }}>
            <input
              type="number"
              inputMode="numeric"
              min={min}
              max={me.balance}
              placeholder={`Outro valor (mín. ${fmt(min)})`}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
            />
            <button className="auto" disabled={busy || leading || !custom || Number(custom) < min}>Lance</button>
          </form>
          {leading && <div className="msg ok">Você tem o maior lance. Aguarde alguém cobrir.</div>}
          {msg && <div className={msg.ok ? "msg ok" : "msg err"}>{msg.text}</div>}
          <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>Cada lance soma {BID_ADD_MS / 1000}s ao relógio (máximo de {LOT_MS / 1000}s).</p>
        </div>
      )}

      {lot && lot.status === "running" && data.bids.length > 0 && (
        <div className="card">
          <h2>Últimos lances</h2>
          <ul className="list">
            {data.bids.map((b, i) => (
              <li key={i}><span>{b.name}</span><span className="amt">{fmt(b.amount)}</span></li>
            ))}
          </ul>
        </div>
      )}

      {data.hist.length > 0 && (
        <div className="card">
          <h2>Lotes encerrados</h2>
          <ul className="list">
            {data.hist.map((h, i) => (
              <li key={i}>
                <span>{h.name} {h.code === code && <span className="badge won">Seu</span>}</span>
                <span className="muted">{h.winner ? <>{h.winner} · <b className="amt" style={{ color: "var(--text)" }}>{fmt(h.price)}</b></> : "sem lances"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <div className="msg err">{error}</div>}
    </main>
  );
}
