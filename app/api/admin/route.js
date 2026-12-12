import { LOT_MS } from "@/lib/config";
import { run, list } from "@/lib/db";
import * as S from "@/lib/scripts";
import { json, cleanCode, isAdmin, safe } from "@/lib/http";

export const dynamic = "force-dynamic";

// Sem letras/números ambíguos (0/O, 1/I/L)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function genCode(len = 4) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

function int(v, min = 0) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= min ? n : null;
}

export async function GET(req) {
  return safe(async () => {
    if (!isAdmin(req)) return json({ ok: false, error: "Senha incorreta." }, 401);
    const s = await run(S.ADMIN_STATE, [Date.now()]);
    const users = Array.isArray(s.users) ? s.users : [];
    users.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    return json({
      ok: true,
      now: s.now,
      initial: s.initial,
      lot: s.lot && s.lot.status ? s.lot : null,
      bids: list(s.bids),
      hist: list(s.hist),
      users,
    });
  });
}

export async function POST(req) {
  return safe(async () => {
    if (!isAdmin(req)) return json({ ok: false, error: "Senha incorreta." }, 401);
    const b = await req.json().catch(() => ({}));
    let r;
    switch (b.action) {
      case "login":
        r = { ok: true };
        break;
      case "addUsers": {
        const names = String(b.names || "")
          .split(/\n|,/)
          .map((n) => n.trim().slice(0, 40))
          .filter(Boolean);
        if (!names.length) return json({ ok: false, error: "Digite pelo menos um nome." }, 400);
        const added = [];
        for (const name of names) {
          for (let t = 0; t < 20; t++) {
            const x = await run(S.ADD_USER, [genCode(), name]);
            if (x.ok) {
              added.push({ name, code: x.code });
              break;
            }
          }
        }
        r = { ok: true, added };
        break;
      }
      case "removeUser":
        r = await run(S.REMOVE_USER, [cleanCode(b.code)]);
        break;
      case "setInitial": {
        const v = int(b.initial);
        if (v === null) return json({ ok: false, error: "Saldo inválido." }, 400);
        r = await run(S.SET_INITIAL, [v, b.applyToAll ? "1" : "0"]);
        break;
      }
      case "setBalance": {
        const v = int(b.balance);
        if (v === null) return json({ ok: false, error: "Saldo inválido." }, 400);
        r = await run(S.SET_BALANCE, [cleanCode(b.code), v]);
        break;
      }
      case "startLot": {
        const name = String(b.name || "").trim().slice(0, 80);
        if (!name) return json({ ok: false, error: "Digite o nome do produto." }, 400);
        r = await run(S.START_LOT, [Date.now(), name, LOT_MS]);
        break;
      }
      case "endNow":
        r = await run(S.END_NOW, [Date.now()]);
        break;
      case "cancelLot":
        r = await run(S.CANCEL_LOT, []);
        break;
      case "resetAll":
        r = await run(S.RESET_ALL, []);
        break;
      default:
        return json({ ok: false, error: "Ação desconhecida." }, 400);
    }
    return json(r, r.ok ? 200 : 400);
  });
}
