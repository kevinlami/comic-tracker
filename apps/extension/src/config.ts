/** Endereços do Comic Tracker usados pela extensão (página de opções). */
export type ExtensionConfig = {
  /** Web (Next.js): de onde vem o cookie de sessão do login Google. */
  webUrl: string;
  /** API (NestJS): onde a leitura é consultada e registrada. */
  apiUrl: string;
};

/**
 * Padrão: o ambiente local do `pnpm dev`. O web usa `localhost` (não
 * `127.0.0.1`): é o host do `AUTH_URL`, onde o cookie de sessão é gravado.
 */
const DEFAULT_CONFIG: ExtensionConfig = {
  webUrl: 'http://localhost:3001',
  apiUrl: 'http://localhost:3000',
};

function readUrl(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

export async function loadConfig(): Promise<ExtensionConfig> {
  const stored = await browser.storage.local.get(['webUrl', 'apiUrl']);
  return {
    webUrl: readUrl(stored.webUrl, DEFAULT_CONFIG.webUrl),
    apiUrl: readUrl(stored.apiUrl, DEFAULT_CONFIG.apiUrl),
  };
}

export async function saveConfig(config: ExtensionConfig): Promise<void> {
  await browser.storage.local.set(config);
}

/**
 * Permissões de host necessárias: ler o cookie do web e chamar a API.
 * Lança `TypeError` quando algum endereço não é uma URL válida.
 */
export function requiredOrigins(config: ExtensionConfig): string[] {
  return [config.webUrl, config.apiUrl].map((url) => `${new URL(url).origin}/*`);
}
