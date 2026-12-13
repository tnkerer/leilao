# Leilão ao vivo

App de leilão em tempo real (Next.js + Redis), pronto para a Vercel.

## Como funciona

- **Admin** (`/admin`, senha `SPIGA`): define o saldo inicial, cadastra participantes (gera um código de 4 letras por pessoa), inicia lotes digitando o nome do produto, encerra ou cancela lotes e ajusta saldos.
- **Participantes** (`/`): entram com o código, veem o saldo e dão lances.
- **Timer:** cada lote começa com 30s. Cada lance soma 2s, com teto de 30s (ajustável em `lib/config.js`). Ao zerar, o maior lance vence e o valor é debitado do saldo do vencedor.
- Lances são validados de forma atômica no Redis (script Lua), então dois lances simultâneos nunca geram conflito.

## Deploy na Vercel

1. Em vercel.com, **Add New > Project** e importe este repositório.
2. Clique em **Deploy** (o primeiro deploy vai avisar que falta o banco, é normal).
3. No projeto, abra a aba **Storage > Create Database > Upstash for Redis** (plano gratuito) e conecte ao projeto. Isso cria as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
4. Em **Deployments**, clique em **Redeploy**.

Opcional: defina a variável `ADMIN_PASSWORD` para trocar a senha do admin (padrão `SPIGA`).

Também funciona com qualquer Redis via variável `REDIS_URL`.

## Rodar localmente

```bash
npm install
REDIS_URL=redis://localhost:6379 npm run dev
```
