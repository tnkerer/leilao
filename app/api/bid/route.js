import { run } from "@/lib/db";
import { BID } from "@/lib/scripts";
import { json, cleanCode, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req) {
  return safe(async () => {
    const body = await req.json().catch(() => ({}));
    const code = cleanCode(body.code);
    const amount = Math.floor(Number(body.amount));
    if (!code) return json({ ok: false, error: "Código inválido." }, 400);
    const r = await run(BID, [Date.now(), code, amount]);
    return json(r, r.ok ? 200 : 400);
  });
}
