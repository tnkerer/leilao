export function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function cleanCode(c) {
  return String(c || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

export function isAdmin(req) {
  const pass = process.env.ADMIN_PASSWORD || "SPIGA";
  return (req.headers.get("x-admin") || "") === pass;
}

export async function safe(fn) {
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e.message || "Erro no servidor." }, 500);
  }
}
