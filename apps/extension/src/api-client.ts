import type { ExtensionConfig } from './config.js';

/**
 * Nomes do cookie de sessão do Auth.js (http no dev, https em produção) —
 * os mesmos que o web envia à API (`apps/web/services/api-client.ts`).
 */
const SESSION_COOKIE_NAMES = ['authjs.session-token', '__Secure-authjs.session-token'];

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Token da sessão do web (login Google). A API aceita esse mesmo token como
 * `Authorization: Bearer` (decisão `docs/decisions/0004`); `null` quando o
 * usuário não está logado no Comic Tracker neste navegador.
 */
export async function readSessionToken(webUrl: string): Promise<string | null> {
  const cookies = await browser.cookies.getAll({ url: webUrl });
  for (const name of SESSION_COOKIE_NAMES) {
    const cookie = cookies.find((item) => item.name === name);
    if (cookie && cookie.value.length > 0) {
      return cookie.value;
    }
  }
  return null;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && 'message' in body) {
      const message = (body as { message: unknown }).message;
      if (typeof message === 'string' && message.length > 0) {
        return message;
      }
    }
  } catch {
    // corpo não-JSON — usa a mensagem genérica abaixo
  }
  return `A API retornou o erro ${response.status}.`;
}

type HttpMethod = 'GET' | 'POST' | 'PUT';

/** Cliente da API autenticado com o token da sessão do web. */
export type ApiClient = <T>(path: string, method?: HttpMethod, json?: unknown) => Promise<T>;

export function createApiClient(config: ExtensionConfig, token: string): ApiClient {
  return async <T>(path: string, method: HttpMethod = 'GET', json?: unknown): Promise<T> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    };
    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetch(new URL(path, config.apiUrl), {
        method,
        headers,
        body: json !== undefined ? JSON.stringify(json) : undefined,
      });
    } catch {
      throw new ApiError(0, 'Não foi possível conectar à API. Confira o endereço nas opções.');
    }

    if (!response.ok) {
      throw new ApiError(response.status, await readErrorMessage(response));
    }
    return (await response.json()) as T;
  };
}
