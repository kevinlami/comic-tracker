# Extensão Firefox do Comic Tracker

Identifica o quadrinho pela URL da aba aberta e registra a leitura — ou
cadastra a obra quando ela ainda não existe. Decisão:
[`docs/decisions/0006`](../../docs/decisions/0006-extensao-firefox.md).

## Como funciona

1. Ao clicar no ícone, o popup envia a URL da aba para
   `GET /comic-sites/match?url=` (a API identifica a obra e o capítulo).
2. **Obra encontrada:** mostra título e último capítulo lido; capítulo, URL
   e data vêm preenchidos com o que foi identificado (o que não foi fica em
   branco). "Atualizar leitura" grava pelo `PUT /reading-progress/:comicId`.
3. **Obra não encontrada:** formulário com título e tipo (e o nome do site,
   se o domínio não estiver cadastrado). "Adicionar obra" cria site, obra,
   vínculo e a leitura.

O login é o mesmo do web: a extensão usa o cookie de sessão do Comic
Tracker neste navegador. Se não houver sessão, o popup leva à tela de login.

## Build

```bash
pnpm --filter extension build   # gera apps/extension/dist
```

## Instalar no Firefox (desenvolvimento)

1. Acesse `about:debugging#/runtime/this-firefox`.
2. **Carregar extensão temporária…** → selecione `apps/extension/dist/manifest.json`.
3. Abra as **opções** da extensão, informe os endereços do web e da API
   (padrão: `pnpm dev` local) e autorize o acesso.

Extensões temporárias somem ao fechar o Firefox. Para uso permanente,
assine a extensão como "não listada" no [AMO](https://addons.mozilla.org/developers/)
(ex.: `npx web-ext sign --channel=unlisted`) e instale o `.xpi` gerado.
