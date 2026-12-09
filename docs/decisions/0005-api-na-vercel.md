# 0005 — API NestJS hospedada na Vercel (em vez do Render)

- **Status:** Aceito
- **Data:** 2026-12-09
- **Relacionado:** [0004](0004-autenticacao-google-multiusuario.md)

## Contexto

O web (Next.js) já é publicado na Vercel. A API (NestJS) estava no
plano grátis do Render, que desliga o serviço após ~15 minutos sem
acesso: o primeiro acesso depois disso levava de 30 a 60 segundos, e o
acervo demorava quase um minuto para carregar.

O banco foi migrado do Neon para o Supabase (Postgres puro via Prisma +
`@prisma/adapter-pg`).

## Problema

Como eliminar a espera de ~1 minuto no primeiro acesso, mantendo custo
zero e sem reescrever a API?

## Decisão

1. **A API passa a ser um segundo projeto na Vercel**, com *Root
   Directory* `apps/api`. A Vercel detecta o NestJS sem configuração
   (entrypoint `src/main.ts`) e roda a aplicação como uma Vercel
   Function (Fluid compute). O código da API não muda: o
   `app.listen()` do `main.ts` é suportado.
2. **Em produção, `DATABASE_URL` usa o *Transaction pooler* do Supabase
   (porta 6543).** Funções serverless abrem várias instâncias com
   conexões curtas; o *Transaction pooler* foi feito para isso. Foi
   testado com a API: consultas, consultas paralelas e a transação
   interativa de `reading-progress` funcionam.
3. **Migrations continuam locais, pelo *Session pooler* (porta 5432)**,
   que é a `DATABASE_URL` do `apps/api/.env`.
4. **A API passa a ser ESM** (`"type": "module"` em `apps/api/package.json`).
   O NestJS 12 só é distribuído como ESM; em CommonJS, o `require()` dele
   funcionava no Node local/Render, mas o carregador da Vercel recusa
   (`ERR_REQUIRE_ESM`). Consequências no código:
   - imports relativos terminam em `.js` (ex.: `./app.module.js`), como
     exige o `moduleResolution: nodenext` em ESM;
   - os testes rodam como ESM (`ts-jest` com `useESM`), e
     `test/jest-global.setup.ts` expõe o `jest` global, que o Jest não
     injeta em ESM.
5. O pool do `pg` fica com os padrões (até 10 conexões por instância,
   fechadas após 10 s ociosas): dentro do limite do pooler do Supabase
   no plano grátis.

## Alternativas consideradas

- **Render + ping a cada 10 minutos** (cron-job.org em `/health`):
  grátis e sem mudança de código, mas depende de um serviço externo e
  ainda gerou janelas de `503`.
- **Render pago (Starter):** resolve, mas tem custo mensal.
- **Google Cloud Run / Oracle Cloud Always Free:** grátis, porém exigem
  Docker/cartão ou administrar uma VM.
- **Fly.io / Railway:** sem plano grátis de fato.

## Consequências

- Primeiro acesso após inatividade cai para ~1–2 s; não é mais preciso
  o ping externo.
- Web e API ficam na mesma plataforma, com o mesmo fluxo de deploy por
  push.
- O plano Hobby da Vercel é para uso pessoal/não comercial.
- `AUTH_SECRET` continua precisando ser idêntico entre os dois projetos.
- O Supabase grátis ainda pausa o projeto após 7 dias sem nenhum acesso.
