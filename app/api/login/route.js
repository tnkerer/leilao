import { run } from "@/lib/db";
import { LOGIN } from "@/lib/scripts";
import { json, cleanCode, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req) {
  return safe(async () => {
    const body = await req.json().catch(() => ({}));
    const code = cleanCode(body.code);
    if (!code) return json({ ok: false, error: "Digite seu código." }, 400);
    const r = await run(LOGIN, [code]);
    return json({ ...r, code }, r.ok ? 200 : 404);
  });
}
