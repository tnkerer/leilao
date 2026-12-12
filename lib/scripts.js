import { LOT_MS, BID_ADD_MS } from "./config";
// Scripts Lua executados atomicamente no Redis.
// Todas as chaves usam o prefixo "lei:".

const FINALIZE = `
local function finalize(now)
  local st = redis.call('HGET', 'lei:lot', 'status')
  if st ~= 'running' then return end
  local ends = tonumber(redis.call('HGET', 'lei:lot', 'endsAt'))
  if now < ends then return end
  redis.call('HSET', 'lei:lot', 'status', 'ended')
  local hcode = redis.call('HGET', 'lei:lot', 'hcode')
  local hname = redis.call('HGET', 'lei:lot', 'hname')
  local high = tonumber(redis.call('HGET', 'lei:lot', 'high') or '0')
  local name = redis.call('HGET', 'lei:lot', 'name')
  if hcode and hcode ~= '' then
    redis.call('HINCRBY', 'lei:u:' .. hcode, 'balance', -high)
  else
    hcode = ''
    hname = ''
    high = 0
  end
  redis.call('LPUSH', 'lei:hist', cjson.encode({ name = name, winner = hname, code = hcode, price = high, at = ends }))
  redis.call('LTRIM', 'lei:hist', 0, 199)
end
`;

const LOT_TABLE = `
local function lotTable()
  local raw = redis.call('HGETALL', 'lei:lot')
  local t = {}
  for i = 1, #raw, 2 do t[raw[i]] = raw[i + 1] end
  if t.endsAt then t.endsAt = tonumber(t.endsAt) end
  if t.high then t.high = tonumber(t.high) end
  return t
end
`;

// ARGV: now, code
export const STATE = `
${FINALIZE}
${LOT_TABLE}
local now = tonumber(ARGV[1])
local code = ARGV[2]
finalize(now)
local res = { now = now, lot = lotTable() }
res.bids = redis.call('LRANGE', 'lei:bids', 0, 9)
res.hist = redis.call('LRANGE', 'lei:hist', 0, 9)
if code ~= '' then
  local name = redis.call('HGET', 'lei:u:' .. code, 'name')
  if name then
    res.me = { code = code, name = name, balance = tonumber(redis.call('HGET', 'lei:u:' .. code, 'balance')) }
  end
end
res.count = redis.call('SCARD', 'lei:codes')
return cjson.encode(res)
`;

// ARGV: now, code, amount
export const BID = `
${FINALIZE}
local now = tonumber(ARGV[1])
local code = ARGV[2]
local amount = tonumber(ARGV[3])
finalize(now)
local name = redis.call('HGET', 'lei:u:' .. code, 'name')
if not name then return cjson.encode({ ok = false, error = 'Código inválido.' }) end
if redis.call('HGET', 'lei:lot', 'status') ~= 'running' then
  return cjson.encode({ ok = false, error = 'Não há lote aberto para lances.' })
end
local ends = tonumber(redis.call('HGET', 'lei:lot', 'endsAt'))
if now >= ends then return cjson.encode({ ok = false, error = 'O tempo acabou.' }) end
if not amount or amount ~= math.floor(amount) or amount < 1 then
  return cjson.encode({ ok = false, error = 'Valor inválido.' })
end
local high = tonumber(redis.call('HGET', 'lei:lot', 'high') or '0')
local hcode = redis.call('HGET', 'lei:lot', 'hcode')
if hcode == code then return cjson.encode({ ok = false, error = 'Você já tem o maior lance.' }) end
if amount <= high then
  return cjson.encode({ ok = false, error = 'O lance precisa ser maior que ' .. high .. '.' })
end
local balance = tonumber(redis.call('HGET', 'lei:u:' .. code, 'balance'))
if amount > balance then return cjson.encode({ ok = false, error = 'Saldo insuficiente.' }) end
local remaining = ends - now
local newRemaining = math.min(remaining + ${BID_ADD_MS}, ${LOT_MS})
redis.call('HSET', 'lei:lot', 'high', amount, 'hcode', code, 'hname', name, 'endsAt', now + newRemaining)
redis.call('LPUSH', 'lei:bids', cjson.encode({ name = name, amount = amount, at = now }))
redis.call('LTRIM', 'lei:bids', 0, 49)
return cjson.encode({ ok = true })
`;

// ARGV: code
export const LOGIN = `
local name = redis.call('HGET', 'lei:u:' .. ARGV[1], 'name')
if not name then return cjson.encode({ ok = false, error = 'Código não encontrado.' }) end
return cjson.encode({ ok = true, name = name })
`;

// ARGV: now
export const ADMIN_STATE = `
${FINALIZE}
${LOT_TABLE}
local now = tonumber(ARGV[1])
finalize(now)
local res = { now = now, lot = lotTable() }
res.initial = tonumber(redis.call('HGET', 'lei:cfg', 'initial') or '1000')
res.bids = redis.call('LRANGE', 'lei:bids', 0, 9)
res.hist = redis.call('LRANGE', 'lei:hist', 0, 49)
local codes = redis.call('SMEMBERS', 'lei:codes')
local users = {}
for _, c in ipairs(codes) do
  local name = redis.call('HGET', 'lei:u:' .. c, 'name')
  if name then
    table.insert(users, { code = c, name = name, balance = tonumber(redis.call('HGET', 'lei:u:' .. c, 'balance')) })
  end
end
res.users = users
return cjson.encode(res)
`;

// ARGV: code, name
export const ADD_USER = `
if redis.call('SISMEMBER', 'lei:codes', ARGV[1]) == 1 then return cjson.encode({ ok = false, error = 'dup' }) end
local initial = tonumber(redis.call('HGET', 'lei:cfg', 'initial') or '1000')
redis.call('SADD', 'lei:codes', ARGV[1])
redis.call('HSET', 'lei:u:' .. ARGV[1], 'name', ARGV[2], 'balance', initial)
return cjson.encode({ ok = true, code = ARGV[1] })
`;

// ARGV: code
export const REMOVE_USER = `
if redis.call('HGET', 'lei:lot', 'status') == 'running' and redis.call('HGET', 'lei:lot', 'hcode') == ARGV[1] then
  return cjson.encode({ ok = false, error = 'Essa pessoa tem o maior lance do lote aberto.' })
end
redis.call('SREM', 'lei:codes', ARGV[1])
redis.call('DEL', 'lei:u:' .. ARGV[1])
return cjson.encode({ ok = true })
`;

// ARGV: initial, applyToAll ("1" ou "0")
export const SET_INITIAL = `
redis.call('HSET', 'lei:cfg', 'initial', ARGV[1])
if ARGV[2] == '1' then
  for _, c in ipairs(redis.call('SMEMBERS', 'lei:codes')) do
    redis.call('HSET', 'lei:u:' .. c, 'balance', ARGV[1])
  end
end
return cjson.encode({ ok = true })
`;

// ARGV: code, balance
export const SET_BALANCE = `
if redis.call('SISMEMBER', 'lei:codes', ARGV[1]) == 0 then return cjson.encode({ ok = false, error = 'Código não encontrado.' }) end
redis.call('HSET', 'lei:u:' .. ARGV[1], 'balance', ARGV[2])
return cjson.encode({ ok = true })
`;

// ARGV: now, name, durationMs
export const START_LOT = `
${FINALIZE}
local now = tonumber(ARGV[1])
finalize(now)
if redis.call('HGET', 'lei:lot', 'status') == 'running' then
  return cjson.encode({ ok = false, error = 'Já existe um lote em andamento.' })
end
local id = redis.call('INCR', 'lei:seq')
redis.call('DEL', 'lei:lot', 'lei:bids')
redis.call('HSET', 'lei:lot', 'id', id, 'name', ARGV[2], 'status', 'running', 'endsAt', now + tonumber(ARGV[3]), 'high', 0, 'hcode', '', 'hname', '')
return cjson.encode({ ok = true })
`;

// Encerra o lote agora (com vencedor, se houver). ARGV: now
export const END_NOW = `
${FINALIZE}
local now = tonumber(ARGV[1])
if redis.call('HGET', 'lei:lot', 'status') ~= 'running' then return cjson.encode({ ok = false, error = 'Nenhum lote em andamento.' }) end
redis.call('HSET', 'lei:lot', 'endsAt', now)
finalize(now)
return cjson.encode({ ok = true })
`;

// Cancela o lote sem vencedor e sem débito.
export const CANCEL_LOT = `
if redis.call('HGET', 'lei:lot', 'status') ~= 'running' then return cjson.encode({ ok = false, error = 'Nenhum lote em andamento.' }) end
redis.call('HSET', 'lei:lot', 'status', 'cancelled')
return cjson.encode({ ok = true })
`;

// Apaga tudo.
export const RESET_ALL = `
for _, c in ipairs(redis.call('SMEMBERS', 'lei:codes')) do redis.call('DEL', 'lei:u:' .. c) end
redis.call('DEL', 'lei:codes', 'lei:lot', 'lei:bids', 'lei:hist', 'lei:cfg', 'lei:seq')
return cjson.encode({ ok = true })
`;
