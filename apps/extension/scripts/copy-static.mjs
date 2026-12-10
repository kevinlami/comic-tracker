// Copia os arquivos estáticos (manifest, HTML, CSS) para `dist/`, ao lado
// do JavaScript gerado pelo `tsc`: `dist/` é a pasta carregada no Firefox.
import { cpSync } from 'node:fs';

cpSync(new URL('../static/', import.meta.url), new URL('../dist/', import.meta.url), {
  recursive: true,
});
