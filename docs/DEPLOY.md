# Deploy da aplicação online

Este guia leva o Comic Tracker para a internet com custo zero
(planos grátis): frontend em **Vercel**, API em **Render**, banco em
**Neon**, e login com **Google OAuth**.

Fluxo final:

```
[Browser]  →  Vercel (Next.js web)  →  Render (API NestJS)  →  Neon (PostgreSQL)
   ↑________________ login Google OAuth (Google Cloud Console)
```

---

## 0. Pré-requisitos

- Repositório Git com todo o código (o deploy importa de um repositório
  GitHub/GitLab).
- Contas nas plataformas: Vercel, Render e Neon (todas com plano grátis).
- Um projeto no **Google Cloud Console** para gerar as credenciais OAuth.

---

## 1. Banco de dados no Neon — ✅ CONCLUÍDO

Já feito (2026-11-03) via CLI Neon:
- Projeto `curly-violet-16262427` (org `org-purple-shadow-79143219`), branch `production`.
- `neon init` + `neon deploy` (serviço postgres) criaram `.neon`, `neon.ts`
  e puxaram `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED`, `NEON_BRANCH`
  para o `.env.local` na raiz.
- `apps/api/.env`: `DATABASE_URL` = URL pooled do Neon (tráfego da app).
- **Dados migrados**: `pg_restore` do dump local (`C:\Users\pichau\comic_tracker.dump`)
  restaurou os dados no Neon; contagens confirmadas (2/285/67/301/94).
  Migrations aplicadas (`prisma migrate deploy` → "No pending migrations").

> Nota Prisma 7: `directUrl` foi **removido** (nem schema nem config aceitam).
> Para novas migrations aponte `DATABASE_URL` para `DATABASE_URL_UNPOOLED`.
> Obtendo as URLs de novo: `neon env pull`.

---

## 2. API no Render

1. No [Render](https://render.com), **New → Web Service**, conectando o
   repositório.
2. Preencha:
   - **Name**: `comic-tracker-api`
   - **Root Directory**: `apps/api`
   - **Runtime**: `Node`
   - **Build Command**: `npx pnpm install --prod=false && npx pnpm --filter api build`
   - **Start Command**: `node dist/main`
   - **Environment**: `Node 22`
3. **Environment Variables** (seção *Environment*):
   | Variável | Valor |
   |---|---|
   | `DATABASE_URL` | a URL do Neon (passo 1) |
   | `PORT` | `3000` |
   | `CORS_ORIGINS` | `https://seu-app.vercel.app` (domínio do web) |
   | `AUTH_SECRET` | **a mesma secret do web** — veja passo 4 |
4. Crie o serviço. Anote a URL (ex.: `https://comic-tracker-api.onrender.com`).
   > Render pausa serviços grátis: o primeiro acesso pode demorar ~30–50s.

---

## 3. Web/Next.js na Vercel

1. No [Vercel](https://vercel.com), **Add New → Project**, importando o
   repositório.
2. Em **Root Directory** selecione `apps/web`.
3. Na aba **Settings → Environment Variables**, adicione:
   | Variável | Valor |
   |---|---|
   | `API_URL` | a URL do Render (passo 2) |
   | `AUTH_SECRET` | **a mesma secret** dos passos 2/4 |
   | `GOOGLE_CLIENT_ID` | do Google Cloud Console (passo 4) |
   | `GOOGLE_CLIENT_SECRET` | do Google Cloud Console (passo 4) |
   | `AUTH_URL` | `https://seu-app.vercel.app` |
   | `AUTH_TRUST_HOST` | `true` |
4. **Deploy**. Anote o domínio gerado (ex.: `https://seu-app.vercel.app`).

---

## 4. Credenciais OAuth do Google

1. Acesse o [Google Cloud Console](https://console.cloud.google.com) →
   crie/selecione um projeto.
2. Menu **APIs & Services → OAuth consent screen**: mode **External**,
   preencha nome de app e e-mail; adicione o teste apenas se quiser limpar
   o estado "unverified".
3. Menu **Credentials → Create Credentials → OAuth client ID** →
   **Web application**.
4. Em **Authorized JavaScript origins**: adicione `https://seu-app.vercel.app`.
5. Em **Authorized redirect URIs**: adicione
   `https://seu-app.vercel.app/api/auth/callback/google`.
6. Copie o **Client ID** e o **Client Secret** para o Vercel (passo 3).
   > Para **desenvolvimento local**, adicione também:
   > `Authorized JavaScript origins: http://localhost:3001` e
   > `Authorized redirect URIs: http://localhost:3001/api/auth/callback/google`,
   > usando as mesmas credenciais ou um segundo OAuth client.

---

## 5. Migrações e seed

Com o banco Neon já conectado na API do Render, aplique as migrations e o
seed no **ambiente local** (mais simples) ou via um script/CI no Render
executando com a `DATABASE_URL` do Neon:

```bash
pnpm db:generate
pnpm db:migrate --filter api        # aplica as migrations do User e afins
pnpm --filter api db:seed           # sites de exemplo (usuário seed@comictracker.app)
```

> Não deixe `db:migrate` no *build* do Render se quiser controle manual.

---

## 6. Adotar os dados locais existentes (primeira vez)

Depois de fazer login uma vez no ambiente online (criando o seu `User`),
transfira os quadrinhos/sites que já existiam localmente:

```bash
pnpm --filter api db:adopt seuemail@gmail.com
```

Esse script move os registros "órfãos" (sem `userId`) para o seu usuário.
Rode-o apontando a `DATABASE_URL` do Neon. Execute **antes** de novos
cadastros online para não misturar dados.

---

## 7. Rodando tudo localmente (modo dev)

Com as mesmas env vars no `.env` de cada app (web e api), usando os
valores de **dev** (localhost):

```bash
pnpm dev
```

- Web: `http://localhost:3001`
- API: `http://localhost:3000`

O `AUTH_SECRET` deve ser idêntico nos dois. Gere um exemplo com
`openssl rand -base64 32`.

---

## Pontos de atenção

- **`AUTH_SECRET` idêntico** entre Vercel, Render e local é obrigatório —
  a API decripta o token de sessão emitido pelo web. Se divergir, todo
  login devolve "Sessão expirada".
- **`CORS_ORIGINS`** da API deve conter exatamente o domínio do web
  (sem barra final).
- Render em free tier "dorme": o primeiro acesso da madrugada pode
  demorar alguns segundos.
- O `AUTH_SECRET` é um segredo real — rotacione apenas trocando a secret
  nos dois apps e no Google Console.
