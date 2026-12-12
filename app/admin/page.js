"use client";
import { useEffect, useState } from "react";
import { LOT_MS } from "@/lib/config";
import { usePoll, useCountdown, Timer, fmt, store } from "@/lib/client";

export default function AdminPage() {
  const [pass, setPass] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setPass(store("session").get("leilao_admin"));
    setReady(true);
  }, []);

  if (!ready) return null;
  if (!pass) return <AdminLogin onLogin={(p) => { store("session").set("leilao_admin", p); setPass(p); }} />;
  return <Admin pass={pass} onLogout={() => { store("session").del("leilao_admin"); setPass(null); }} />;
}

async function call(pass, body) {
  const r = await fetch("/api/admin", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin": pass },
    body: JSON.stringify(body),
  });
  return r.json();
}

function AdminLogin({ onLogin }) {
  const [v, setV] = useState("");
  const [err, setErr] = useState("");
  async function submit(e) {
    e.preventDefault();
    setErr("");
    try {
      const j = await call(v, { action: "login" });
      if (j.ok) onLogin(v);
      else setErr(j.error || "Senha incorreta.");
    } catch {
      setErr("Sem conexão.");
    }
  }
  return (
    <main className="wrap">
      <div className="top"><div className="brand"><span className="hammer">🔨</span><h1>Admin do leilão</h1></div></div>
      <form className="card stack" onSubmit={submit}>
        <h2>Senha do admin</h2>
        <input type="password" value={v} onChange={(e) => setV(e.target.value)} autoFocus placeholder="Senha" />
        <button className="block" disabled={!v}>Entrar</button>
        {err && <div className="msg err">{err}</div>}
      </form>
      <p className="foot"><a href="/">Voltar para o leilão</a></p>
    </main>
  );
}

function Admin({ pass, onLogout }) {
  const { data, error, refresh, serverNow } = usePoll("/api/admin", { "x-admin": pass });
  const lot = data && data.lot;
  const ms = useCountdown(lot, serverNow);
  const [product, setProduct] = useState("");
  const [names, setNames] = useState("");
  const [initial, setInitial] = useState("");
  const [applyAll, setApplyAll] = useState(false);
  const [msg, setMsg] = useState(null);
  const [added, setAdded] = useState([]);

  useEffect(() => {
    if (data && data.ok === false && data.error === "Senha incorreta.") onLogout();
  }, [data, onLogout]);

  useEffect(() => {
    if (data && data.initial != null && initial === "") setInitial(String(data.initial));
  }, [data, initial]);

  async function act(body, okText) {
    setMsg(null);
    const j = await call(pass, body).catch(() => ({ ok: false, error: "Sem conexão." }));
    setMsg(j.ok ? (okText ? { ok: true, text: okText } : null) : { ok: false, text: j.error });
    await refresh();
    return j;
  }

  if (!data) return <main className="wrap wide"><p className="big-wait">Carregando...</p></main>;
  if (!data.ok) return <main className="wrap wide"><div className="msg err">{data.error || error}</div></main>;

  const running = lot && lot.status === "running";

  return (
    <main className="wrap wide">
      <div className="top">
        <div className="brand"><span className="hammer">🔨</span><h1>Admin do leilão</h1></div>
        <div className="row" style={{ flex: "0 0 auto" }}>
          <a href="/" className="auto" style={{ fontSize: 14 }}>Ver como participante</a>
          <button className="ghost small auto" onClick={onLogout}>Sair</button>
        </div>
      </div>

      {msg && <div className={msg.ok ? "msg ok" : "msg err"} style={{ marginBottom: 14 }}>{msg.text}</div>}

      <div className="card">
        <h2>Lote atual</h2>
        {running ? (
          <>
            <span className="badge live">● Ao vivo</span>
            <div className="lot-name">{lot.name}</div>
            <Timer ms={ms} running={ms > 0} />
            <div className="high">
              <div><div className="label">Maior lance</div><div className="value">{fmt(lot.high)}</div></div>
              <div className="leader">{lot.hname ? <>de <b>{lot.hname}</b></> : "Sem lances ainda"}</div>
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button onClick={() => act({ action: "endNow" }, "Lote encerrado.")}>Encerrar agora</button>
              <button className="ghost" onClick={() => confirm("Cancelar o lote sem vencedor?") && act({ action: "cancelLot" }, "Lote cancelado.")}>Cancelar lote</button>
            </div>
            {data.bids.length > 0 && (
              <ul className="list" style={{ marginTop: 12 }}>
                {data.bids.map((b, i) => <li key={i}><span>{b.name}</span><span className="amt">{fmt(b.amount)}</span></li>)}
              </ul>
            )}
          </>
        ) : (
          <form className="row" onSubmit={async (e) => {
            e.preventDefault();
            const j = await act({ action: "startLot", name: product }, "Lote iniciado!");
            if (j.ok) setProduct("");
          }}>
            <input value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Nome do produto" maxLength={80} />
            <button className="auto" disabled={!product.trim() || data.users.length === 0}>Iniciar ({LOT_MS / 1000}s)</button>
          </form>
        )}
        {!running && data.users.length === 0 && <p className="muted" style={{ fontSize: 14, marginBottom: 0 }}>Cadastre participantes antes de iniciar um lote.</p>}
      </div>

      <div className="card stack">
        <h2>Saldo inicial</h2>
        <div className="row">
          <input type="number" inputMode="numeric" min={0} value={initial} onChange={(e) => setInitial(e.target.value)} />
          <button className="auto" onClick={() => {
            if (applyAll && !confirm("Redefinir o saldo de TODOS os participantes para " + fmt(initial) + "?")) return;
            act({ action: "setInitial", initial, applyToAll: applyAll }, applyAll ? "Saldo inicial salvo e aplicado a todos." : "Saldo inicial salvo.");
          }}>Salvar</button>
        </div>
        <label className="check"><input type="checkbox" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} /> Aplicar agora a todos os participantes já cadastrados</label>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>Novos participantes recebem este saldo ao serem cadastrados.</p>
      </div>

      <div className="card stack">
        <h2>Participantes ({data.users.length})</h2>
        <textarea value={names} onChange={(e) => setNames(e.target.value)} placeholder={"Um nome por linha\nAna\nBruno\nCarla"} />
        <button onClick={async () => {
          const j = await act({ action: "addUsers", names });
          if (j.ok) { setNames(""); setAdded(j.added); }
        }} disabled={!names.trim()}>Gerar códigos</button>
        {added.length > 0 && (
          <div className="msg ok">
            Códigos gerados: {added.map((a) => `${a.name}: ${a.code}`).join(" · ")}
          </div>
        )}
        {data.users.length > 0 && (
          <table>
            <thead><tr><th>Nome</th><th>Código</th><th>Saldo</th><th></th></tr></thead>
            <tbody>
              {data.users.map((u) => <UserRow key={u.code} u={u} act={act} />)}
            </tbody>
          </table>
        )}
      </div>

      {data.hist.length > 0 && (
        <div className="card">
          <h2>Lotes encerrados</h2>
          <ul className="list">
            {data.hist.map((h, i) => (
              <li key={i}>
                <span>{h.name}</span>
                <span className="muted">{h.winner ? <>{h.winner} ({h.code}) · <b className="amt" style={{ color: "var(--text)" }}>{fmt(h.price)}</b></> : "sem lances"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h2>Zona de perigo</h2>
        <button className="danger" onClick={() => confirm("Apagar TODOS os participantes, saldos e histórico?") && act({ action: "resetAll" }, "Leilão zerado.")}>Zerar leilão</button>
      </div>
      {error && <div className="msg err">{error}</div>}
    </main>
  );
}

function UserRow({ u, act }) {
  const [edit, setEdit] = useState(null);
  return (
    <tr>
      <td>{u.name}</td>
      <td className="code">{u.code}</td>
      <td>
        {edit === null ? (
          <span onClick={() => setEdit(String(u.balance))} style={{ cursor: "pointer", borderBottom: "1px dashed var(--muted)" }}>{fmt(u.balance)}</span>
        ) : (
          <form className="row" onSubmit={async (e) => { e.preventDefault(); await act({ action: "setBalance", code: u.code, balance: edit }); setEdit(null); }}>
            <input type="number" value={edit} onChange={(e) => setEdit(e.target.value)} autoFocus onBlur={() => setTimeout(() => setEdit(null), 200)} />
          </form>
        )}
      </td>
      <td style={{ textAlign: "right" }}>
        <button className="ghost small" onClick={() => confirm(`Remover ${u.name}?`) && act({ action: "removeUser", code: u.code }, `${u.name} removido.`)}>Remover</button>
      </td>
    </tr>
  );
}
