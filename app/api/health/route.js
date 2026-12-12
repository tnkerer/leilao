import { run, detect, backend } from "@/lib/db";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

// Diagnóstico: mostra só NOMES de variáveis (nunca valores) e testa o banco.
export async function GET() {
  const names = Object.keys(process.env)
    .filter((k) => /REDIS|KV|UPSTASH|STORAGE/i.test(k))
    .sort();
  const d = detect();
  const out = { backend: backend(), detected: d, envNames: names, vercelEnv: process.env.VERCEL_ENV || null };
  try {
    const r = await run(`return cjson.encode({ ok = true, codes = redis.call('SCARD', 'lei:codes') })`);
    out.db = { ok: true, participantes: r.codes };
  } catch (e) {
    out.db = { ok: false, error: String(e && e.message ? e.message : e) };
  }
  return json(out, out.db.ok ? 200 : 500);
}
