// Adaptador de banco: funciona com Upstash (REST, padrão na Vercel)
// ou com qualquer Redis via URL redis:// ou rediss://.
// Aceita variáveis com qualquer prefixo (KV_, STORAGE_, UPSTASH_, nome do banco etc.).
import { Redis as UpstashRedis } from "@upstash/redis";
import { createClient } from "redis";

const g = globalThis;

function findEnv(suffixes) {
  const keys = Object.keys(process.env);
  for (const suf of suffixes) {
    const exact = keys.find((k) => k === suf && process.env[k]);
    if (exact) return exact;
  }
  for (const suf of suffixes) {
    const k = keys.find((k) => k.endsWith("_" + suf) && process.env[k]);
    if (k) return k;
  }
  return null;
}

export function detect() {
  const restUrlKey = findEnv(["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL", "REDIS_REST_URL", "REST_API_URL"]);
  let restTokenKey = null;
  if (restUrlKey) {
    // token com o mesmo prefixo da URL
    const pre = restUrlKey.replace(/(KV_REST_API_URL|UPSTASH_REDIS_REST_URL|REDIS_REST_URL|REST_API_URL)$/, "");
    const cands = ["KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN", "REDIS_REST_TOKEN", "REST_API_TOKEN"].map((s) => pre + s);
    restTokenKey = cands.find((k) => process.env[k]) || findEnv(["KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_TOKEN", "REDIS_REST_TOKEN", "REST_API_TOKEN"]);
  }
  const tcpKey = findEnv(["REDIS_URL", "KV_URL", "REDIS_TLS_URL"]);
  return { restUrlKey, restTokenKey, tcpKey };
}

function upstashClient() {
  const { restUrlKey, restTokenKey } = detect();
  if (!restUrlKey || !restTokenKey) return null;
  if (!g.__leilaoUpstash) {
    g.__leilaoUpstash = new UpstashRedis({
      url: process.env[restUrlKey],
      token: process.env[restTokenKey],
      automaticDeserialization: false,
    });
  }
  return g.__leilaoUpstash;
}

async function tcpClient() {
  const { tcpKey } = detect();
  if (!tcpKey) return null;
  if (!g.__leilaoTcp) {
    const c = createClient({ url: process.env[tcpKey] });
    c.on("error", (e) => console.error("redis error", e));
    g.__leilaoTcp = c.connect().then(() => c).catch((e) => {
      g.__leilaoTcp = null;
      throw e;
    });
  }
  return g.__leilaoTcp;
}

export function backend() {
  const d = detect();
  if (d.restUrlKey && d.restTokenKey) return "upstash-rest";
  if (d.tcpKey) return "redis-tcp";
  return null;
}

export async function run(script, args = []) {
  const strArgs = args.map((a) => String(a));
  const up = upstashClient();
  let raw;
  if (up) {
    raw = await up.eval(script, [], strArgs);
  } else {
    const c = await tcpClient();
    if (!c) {
      throw new Error(
        "Banco não configurado. Conecte o Upstash Redis ao projeto na Vercel (Storage) e faça Redeploy. Diagnóstico em /api/health."
      );
    }
    raw = await c.eval(script, { keys: [], arguments: strArgs });
  }
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

// cjson transforma listas vazias em {}; normaliza para array.
export function list(v) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
}
