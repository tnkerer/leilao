// Adaptador de banco: funciona com Upstash (REST, padrão na Vercel)
// ou com qualquer Redis via REDIS_URL.
import { Redis as UpstashRedis } from "@upstash/redis";
import { createClient } from "redis";

const g = globalThis;

function upstashClient() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  if (!g.__leilaoUpstash) {
    g.__leilaoUpstash = new UpstashRedis({ url, token, automaticDeserialization: false });
  }
  return g.__leilaoUpstash;
}

async function tcpClient() {
  const url = process.env.REDIS_URL || process.env.KV_URL;
  if (!url) return null;
  if (!g.__leilaoTcp) {
    const c = createClient({ url });
    c.on("error", (e) => console.error("redis error", e));
    g.__leilaoTcp = c.connect().then(() => c);
  }
  return g.__leilaoTcp;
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
        "Banco não configurado. Adicione o Upstash Redis no projeto da Vercel (Storage) ou defina REDIS_URL."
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
