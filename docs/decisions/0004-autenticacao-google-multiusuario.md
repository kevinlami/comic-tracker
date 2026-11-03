# 0004 — Login com conta Google e dados por usuário

- **Status:** Aceito
- **Data:** 2026-11-02

## Contexto

O Comic Tracker era uma aplicação pessoal que rodava só localmente, com
banco PostgreSQL local e sem nenhuma autenticação. O usuário decidiu
disponibilizar a aplicação online para qualquer pessoa, permitindo que
**cada conta Google cadastre e acesse apenas os próprios dados**.

Isso exige autenticação e, junto, um isolamento por usuário em todo o
modelo de dados.

## Problema

Como autenticar o usuário, proteger a API e garantir que ninguém leia ou
escreva dados que não são seus — sem reescrever o fluxo atual de
cadastros (feito manualmente) nem adicionar uma nova fonte de verdade?

Restrições herdadas do projeto: YAGNI/simplicidade, sem estado global
desnecessário, escopo mínimo e a operação da API via serviços + Server
Actions no Next.js.

## Decisão

1. **Login via "Continar com Google" (OAuth)** no frontend (Next.js), com
   o Auth.js v5. A sessão é **JWT (stateless)**: o web não consulta um
   banco de sessões; ele guarda um token assinado/criptografado no cookie.
   As páginas protegidas ficam num route group `(app)` com o layout que
   exige sessão e redireciona para `/login` quando não há.
2. **API valida o token por conta própria.** O Auth.js v5 criptografa
   (JWE) a sessão com uma chave derivada do `AUTH_SECRET`. A API NestJS
   usa a mesma `AUTH_SECRET` e decripta o token com `@auth/core/jwt`
   `decode`, obtendo o e-mail do Google e criando/atualizando o `User`
   (upsert por e-mail). Isso dispensa uma chamada extra do frontend à
   API para "trocar" a sessão, sem banco de sessões no backend.
3. **`AUTH_SECRET` compartilhado**: idêntico no web e na API (é o elo de
   confiança entre os dois). Deve constar em variáveis de ambiente com o
   mesmo valor em ambos.
4. **Isolamento por usuário**: `Comic` e `Site` ganham um `userId`
   obrigatório (FK para `User`); `ComicSite` e `ReadingProgress` são
   acessados **através** das relações (`comic.userId`). Todos os services
   da API recebem o `userId` do token autenticado (`AuthGuard` global,
   decorator `@CurrentUser`) e escopam toda query por ele — inclusive os
   `where`/upsert do `reading-progress`. Rotas inexistentes ou de outro
   usuário devolvem `404`.
5. **Regras de domínio por usuário**: `Site.name` deixa de ser único
   isolado e passa a ser único **por usuário** (`@@unique([userId, name])`).
   Recursos "de exemplo" (seed) passam a pertencer a um usuário do seed.
6. **Migração de dados existentes**: script `pnpm --filter api db:adopt`
   transfere os registros "órfãos" (sem `userId`) para o e-mail informado
   após o primeiro login.

## Alternativas consideradas

| Alternativa | Resultado |
|---|---|
| **A) Auth.js + validação do JWE na API com `AUTH_SECRET` compartilhado** (adotada) | Uma fonte de verdade (o token da sessão), sem endpoint extra nem banco de sessões; a API confia no web pela secret. |
| **B) Web troca a sessão por um token custom na API** | Endpoint e armazenamento extras; uma segunda fonte de verdade e mais superfície de erro — além de duplicar o tempo da requisição. |
| **C) `User` apenas com lista branca de e-mails (só você)** | Fácil, porém contraria a decisão de abrir para qualquer conta Google com dados próprios. |
| **D) Middleware só no Next.js, API sem auth** | Deixaria a API aberta — qualquer cliente poderia ler/escrever dados.

## Consequências

- **Positivas:** multi-usuário com login padrão da indústria; cada conta
  enxerga apenas o próprio acervo; a API é protegida de ponta a ponta
  (não basta chamar os endpoints sem token); deploy simplificado pelo JWE
  stateless.
- **Negativas:** exigência das credenciais OAuth do Google (Google Cloud
  Console) e de manter `AUTH_SECRET` idêntico nos dois apps; o token do
  cookie precisa seguir o `salt` correto do cookie (http vs https) — a
  API tenta os dois. Dados pessoais "que existiam sem dono" precisam da
  adoção via `db:adopt`.
- **Cascatas:** qualquer require/escopo novo de dados deve ser filtrado
  por `userId`; o `AuthGuard` global é padrão por exceção (`@Public()`),
  então um endpoint novo é protegido por omissão; o `AUTH_SECRET` precisa
  ser rotacionado como qualquer secret e trocado juntos nos dois apps.
