# Deploy da aplicação online

Este guia leva o Comic Tracker para a internet com custo zero
(planos grátis): frontend e API em **Vercel** (dois projetos), banco em
**Supabase**, e login com **Google OAuth**.

Fluxo final:

```
[Browser]  →  Vercel (Next.js web)  →  Vercel (API NestJS)  →  Supabase (PostgreSQL)
   ↑________________ login Google OAuth (Google Cloud Console)
```

---

## 0. Pré-requisitos

- Repositório Git com todo o código (o deploy importa de um repositório
  GitHub/GitLab).
- Contas nas plataformas: Vercel e Supabase (ambas com plano grátis).
- Um projeto no **Google Cloud Console** para gerar as credenciais OAuth.

---

## 1. Banco de dados no Supabase

> Histórico: o banco ficou no Neon de 2026-11-03 até a migração para o
> Supabase. A app usa Postgres puro (Prisma + `@prisma/adapter-pg`), então
> a troca de provedor só muda a `DATABASE_URL`. A API ficou no Render até a
> ida para a Vercel (decisão `docs/decisions/0005`).

### 1.1 Criar o projeto

1. No [Supabase](https://supabase.com), **New project** (região
   `South America (São Paulo)`, ou a mais próxima da Vercel, ex.: `us-east`).
   Guarde a senha do banco.
2. **Desative a Data API** (Project Settings → Data API → desligar).
   O Supabase expõe o schema `public` via REST com a chave `anon`; como
   a app não usa a Data API nem RLS, deixá-la ligada exporia as tabelas.
3. **Connect → Connection string**: há duas URLs, ambas com
   `?uselibpqcompat=true&sslmode=require` no final (ver `apps/api/.env.example`):
   - **Session pooler** (porta 5432): `DATABASE_URL` do `apps/api/.env`
     local — usada para `prisma migrate`, seed e scripts.
   - **Transaction pooler** (porta 6543, mesmo host): `DATABASE_URL` da
     API na Vercel — feita para muitas conexões curtas de funções serverless.
   - Não use a conexão direta (`db.<ref>.supabase.co`): é só IPv6.
   - Se a senha tiver caracteres especiais (`@`, `#`, `/`…), codifique-os
     na URL (ex.: `@` → `%40`).

### 1.2 Copiar os dados do Neon

Requer `pg_dump`/`pg_restore` (PostgreSQL client ≥ versão do servidor;
instalador do PostgreSQL ou `scoop install postgresql`). Use a URL
**direta** (sem `-pooler`) do Neon como origem:

```bash
# 1. Dump do Neon (schema public: tabelas + _prisma_migrations + dados)
pg_dump "<NEON_URL_SEM_POOLER>" --schema=public --no-owner --no-privileges -Fc -f comic_tracker.dump

# 2. Restore no Supabase
pg_restore -d "<SUPABASE_SESSION_POOLER_URL>" --no-owner --no-privileges comic_tracker.dump
```

> `schema "public" already exists` no restore é esperado e pode ser ignorado.
> Nas URLs passadas ao `pg_dump`/`pg_restore` use só `?sslmode=require`
> (o `uselibpqcompat` é parâmetro do driver Node, não do libpq).

### 1.3 Validar e trocar

1. Aponte `DATABASE_URL` (`apps/api/.env`) para o Supabase e rode
   `pnpm --filter api exec prisma migrate deploy` → deve responder
   "No pending migrations".
2. Compare as contagens de linhas das tabelas entre Neon e Supabase
   (Supabase → Table Editor, ou `select count(*)` em cada tabela).
3. Atualize `DATABASE_URL` no projeto da API na Vercel (passo 2) e faça redeploy.
4. Teste login e acervo online. Só então apague o projeto Neon.

---

## 2. API na Vercel

A Vercel detecta o NestJS sem configuração (entrypoint `src/main.ts`) e
roda a API como uma Vercel Function — o primeiro acesso após inatividade
leva ~1–2 s.

1. No [Vercel](https://vercel.com), **Add New → Project**, importando o
   mesmo repositório (é um **segundo** projeto, separado do web).
2. Preencha:
   - **Project Name**: `comic-tracker-api`
   - **Root Directory**: `apps/api`
   - **Framework Preset**: `NestJS` (detectado automaticamente)
   - Build/Output: deixe os padrões.
3. **Environment Variables** (ambiente *Production*):
   | Variável | Valor |
   |---|---|
   | `DATABASE_URL` | a URL do Supabase — **Transaction pooler**, porta 6543 (passo 1) |
   | `CORS_ORIGINS` | `https://seu-app.vercel.app` (domínio do web) |
   | `AUTH_SECRET` | **a mesma secret do web** — veja passo 4 |
4. **Deploy**. Anote o domínio (ex.: `https://comic-tracker-api.vercel.app`)
   e teste `/health` → `{"status":"ok"}`.

---

## 3. Web/Next.js na Vercel

1. No [Vercel](https://vercel.com), **Add New → Project**, importando o
   repositório.
2. Em **Root Directory** selecione `apps/web`.
3. Na aba **Settings → Environment Variables**, adicione:
   | Variável | Valor |
   |---|---|
   | `API_URL` | a URL da API na Vercel (passo 2) |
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

Aplique as migrations e o seed no **ambiente local**, com a `DATABASE_URL`
do `apps/api/.env` apontando para o *Session pooler* do Supabase:

```bash
pnpm db:generate
pnpm db:migrate --filter api        # aplica as migrations do User e afins
pnpm --filter api db:seed           # sites de exemplo (usuário seed@comictracker.app)
```

> Não coloque `db:migrate` no *build* da Vercel: o build usa o
> *Transaction pooler*, que não serve para migrations.

---

## 6. Adotar os dados locais existentes (primeira vez)

Depois de fazer login uma vez no ambiente online (criando o seu `User`),
transfira os quadrinhos/sites que já existiam localmente:

```bash
pnpm --filter api db:adopt seuemail@gmail.com
```

Esse script move os registros "órfãos" (sem `userId`) para o seu usuário.
Rode-o apontando a `DATABASE_URL` do Supabase. Execute **antes** de novos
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

- **`AUTH_SECRET` idêntico** entre os dois projetos da Vercel e o local é obrigatório —
  a API decripta o token de sessão emitido pelo web. Se divergir, todo
  login devolve "Sessão expirada".
- **`CORS_ORIGINS`** da API deve conter exatamente o domínio do web
  (sem barra final).
- O Supabase grátis **pausa o projeto após 7 dias sem nenhum acesso**;
  reative em Supabase → projeto → *Restore*.
- O `AUTH_SECRET` é um segredo real — rotacione apenas trocando a secret
  nos dois apps e no Google Console.
