import { run, list } from "@/lib/db";
import { STATE } from "@/lib/scripts";
import { json, cleanCode, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req) {
  return safe(async () => {
    const code = cleanCode(req.headers.get("x-code"));
    const s = await run(STATE, [Date.now(), code]);
    return json({
      now: s.now,
      lot: s.lot && s.lot.status ? s.lot : null,
      bids: list(s.bids),
      hist: list(s.hist),
      me: s.me || null,
      count: s.count || 0,
    });
  });
}
