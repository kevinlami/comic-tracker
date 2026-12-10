# 0006 — Extensão Firefox: identificar a obra pela URL da aba

- **Status:** Aceito
- **Data:** 2026-12-10
- **Relacionado:** [0001](0001-remover-chapter-apenas-ultima-leitura.md),
  [0002](0002-url-do-capitulo-por-vinculo.md),
  [0004](0004-autenticacao-google-multiusuario.md)

## Contexto

Registrar a leitura exige abrir o Comic Tracker, achar a obra e digitar o
capítulo e a URL. O usuário lê nos próprios sites de leitura: a página
aberta no navegador já diz qual obra e (muitas vezes) qual capítulo está
sendo lido.

## Problema

Como, a partir da aba aberta, identificar a obra e o capítulo e registrar a
leitura (ou cadastrar a obra) sem scraping, sem uma nova forma de login e
sem duplicar regras de negócio fora da API?

## Decisão

1. **Extensão Firefox (Manifest V3) em `apps/extension`**, no monorepo: um
   popup e uma página de opções, em TypeScript compilado com `tsc` (sem
   bundler e sem dependências de runtime). Só a **URL da aba** é lida —
   nenhum conteúdo de página é acessado (sem scraping).
2. **Identificação na API**: `GET /comic-sites/match?url=` devolve o
   vínculo (`ComicSite`) a que a URL pertence, o site cadastrado do mesmo
   domínio e o capítulo extraído da URL. A heurística (pura, em
   `comic-sites/comic-url-match.ts`) usa, do indício mais forte ao mais
   fraco: a URL da aba começa com a URL da obra; tem o mesmo "molde" da
   última URL lida no site (só os números mudam); o slug da obra aparece
   no caminho. Empate entre obras diferentes = sem resultado (é melhor o
   usuário escolher do que atualizar a obra errada).
3. **Capítulo, URL e data**: a extensão preenche o que conseguir
   identificar; o que não for identificado (ex.: URLs com id opaco) fica
   **em branco** para o usuário informar. Sem capítulo, o registro mantém
   o capítulo anterior e atualiza URL e data.
4. **Autenticação reaproveitando a sessão do web**: a extensão lê o cookie
   de sessão do Auth.js do domínio do web (permissão `cookies`) e o envia
   como `Bearer` — exatamente o que o web já faz (ADR 0004). Nada muda na
   API; deslogar do web desloga a extensão.
5. **Escritas pelos endpoints existentes**: atualizar = `PUT
   /reading-progress/:comicId` (ADR 0001/0002); cadastrar = `POST /sites`
   (se o domínio não tiver site), `POST /comics`, `POST /comic-sites` (a
   URL da aba vira a URL da obra no site) e o `PUT` acima com status
   `READING`.
6. **Endereços configuráveis** (opções da extensão) e permissões de host
   opcionais, pedidas apenas para os endereços do web e da API.

## Alternativas consideradas

| Alternativa | Resultado |
|---|---|
| **Heurística de identificação na própria extensão** | Regra de negócio no cliente e lista completa de vínculos baixada a cada clique. |
| **Token próprio da extensão (login separado ou "API key")** | Novo fluxo de login e armazenamento de credenciais; a sessão do web já resolve. |
| **Endpoint único "cadastrar obra pela URL"** | Atômico, mas duplica o cadastro de obra/vínculo/progresso. Pode ser adotado se as falhas parciais incomodarem. |
| **Repositório separado para a extensão** | Contrato com a API sem versionamento conjunto. |

## Consequências

- **Positivas:** registro da leitura em um clique a partir da página do
  capítulo; nenhuma mudança na autenticação; a heurística é testável e fica
  junto do domínio (`comic-sites`).
- **Negativas:** a identificação é heurística — sites com URLs opacas podem
  não ser reconhecidos (o popup cai no cadastro). O cadastro pela extensão
  são várias requisições: se falhar no meio, a obra fica criada sem vínculo
  (o popup avisa). A extensão precisa ser instalada como temporária ou
  assinada pela Mozilla (AMO, distribuição não listada).
- **Cascatas:** o nome do cookie de sessão é compartilhado entre o web, a
  API e a extensão; mudar a configuração de cookies do Auth.js afeta os três.
