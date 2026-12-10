import { ApiError, createApiClient, readSessionToken, type ApiClient } from './api-client.js';
import { loadConfig, requiredOrigins, type ExtensionConfig } from './config.js';
import { element, formField } from './dom.js';
import type { ComicUrlMatch, CreatedRecord } from './types.js';

/** Mesmo formato aceito pela API: até 3 casas decimais. */
const CHAPTER_NUMBER_PATTERN = /^\d+(\.\d{1,3})?$/;

const statusMessage = element('status-message', HTMLParagraphElement);
const statusAction = element('status-action', HTMLButtonElement);
const form = element('reading-form', HTMLFormElement);
const matchInfo = element('match-info', HTMLElement);
const comicTitle = element('comic-title', HTMLParagraphElement);
const comicMeta = element('comic-meta', HTMLParagraphElement);
const newComicFields = element('new-comic-fields', HTMLFieldSetElement);
const knownSite = element('known-site', HTMLParagraphElement);
const siteNameField = element('site-name-field', HTMLLabelElement);
const formError = element('form-error', HTMLParagraphElement);
const submitButton = element('submit-button', HTMLButtonElement);

function input(name: string): HTMLInputElement {
  return formField(form, name, HTMLInputElement);
}

function select(name: string): HTMLSelectElement {
  return formField(form, name, HTMLSelectElement);
}

function showStatus(message: string, action?: { label: string; run: () => void }): void {
  statusMessage.textContent = message;
  statusMessage.hidden = false;
  statusAction.hidden = action === undefined;
  if (action) {
    statusAction.textContent = action.label;
    statusAction.onclick = action.run;
  }
}

function openTab(url: string): void {
  void browser.tabs.create({ url }).then(() => window.close());
}

/** Data/hora local no formato do `<input type="datetime-local">`. */
function toDateTimeLocal(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

type ReadingValues = {
  /** `null` quando o campo ficou vazio: mantém o capítulo já registrado. */
  chapterNumber: string | null;
  chapterUrl: string;
  readAt: string;
};

type ReadingFormParse = { ok: true; values: ReadingValues } | { ok: false; message: string };

function parseReadingFields(): ReadingFormParse {
  const chapter = input('chapter').value.trim().replace(',', '.');
  if (chapter.length > 0 && !CHAPTER_NUMBER_PATTERN.test(chapter)) {
    return { ok: false, message: 'Capítulo inválido: use um número (ex.: 12 ou 12.5).' };
  }

  const readAt = new Date(input('readAt').value);
  if (Number.isNaN(readAt.getTime())) {
    return { ok: false, message: 'Informe a data da leitura.' };
  }

  return {
    ok: true,
    values: {
      chapterNumber: chapter.length > 0 ? chapter : null,
      chapterUrl: input('chapterUrl').value.trim(),
      readAt: readAt.toISOString(),
    },
  };
}

/** Corpo do `PUT /reading-progress/:comicId` (registro da última leitura). */
function progressPayload(values: ReadingValues, comicSiteId: string) {
  return {
    comicSiteId,
    currentChapterUrl: values.chapterUrl,
    lastReadAt: values.readAt,
    ...(values.chapterNumber !== null ? { currentChapterNumber: values.chapterNumber } : {}),
  };
}

/**
 * Cadastra a obra encontrada na aba: o site (se ainda não existir), a obra,
 * o vínculo com a URL da aba e a leitura atual. São chamadas separadas aos
 * endpoints que o web já usa; se uma etapa falhar depois de criar a obra, o
 * erro aponta para concluir pelo Comic Tracker.
 */
async function createComicFromTab(
  api: ApiClient,
  match: ComicUrlMatch,
  values: ReadingValues,
): Promise<string> {
  const title = input('title').value.trim();
  if (title.length === 0) {
    throw new Error('Informe o título da obra.');
  }

  let siteId = match.site?.id;
  if (siteId === undefined) {
    const siteName = input('siteName').value.trim();
    if (siteName.length === 0) {
      throw new Error('Informe o nome do site.');
    }
    const site = await api<CreatedRecord>('/sites', 'POST', {
      name: siteName,
      baseUrl: new URL(match.url).origin,
    });
    siteId = site.id;
  }

  const comic = await api<CreatedRecord>('/comics', 'POST', {
    title,
    type: select('type').value,
  });

  try {
    const comicSite = await api<CreatedRecord>('/comic-sites', 'POST', {
      comicId: comic.id,
      siteId,
      url: match.url,
    });
    await api(`/reading-progress/${comic.id}`, 'PUT', {
      ...progressPayload(values, comicSite.id),
      status: 'READING',
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `A obra foi criada, mas o vínculo ou a leitura falhou (${reason}). Conclua pelo Comic Tracker.`,
    );
  }

  return comic.id;
}

function fillForm(match: ComicUrlMatch): void {
  input('chapter').value = match.chapterNumber ?? '';
  input('chapterUrl').value = match.url;
  input('readAt').value = toDateTimeLocal(new Date());

  const comicSite = match.comicSite;
  if (comicSite) {
    const lastChapter = comicSite.comic.readingProgress?.currentChapterNumber;
    matchInfo.hidden = false;
    comicTitle.textContent = comicSite.comic.title;
    comicMeta.textContent =
      `${comicSite.site.name} · ` +
      (lastChapter ? `último capítulo lido: ${lastChapter}` : 'nenhum capítulo registrado');
    // Um fieldset desabilitado não é validado nem exibido.
    newComicFields.disabled = true;
    submitButton.textContent = 'Atualizar leitura';
    return;
  }

  matchInfo.hidden = true;
  newComicFields.disabled = false;
  if (match.site) {
    knownSite.textContent = `Site: ${match.site.name}`;
    siteNameField.hidden = true;
  } else {
    knownSite.textContent = '';
    siteNameField.hidden = false;
    input('siteName').value = new URL(match.url).hostname.replace(/^www\./, '');
  }
  submitButton.textContent = 'Adicionar obra';
}

function handleSubmit(api: ApiClient, match: ComicUrlMatch, config: ExtensionConfig) {
  return async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    formError.hidden = true;

    const parsed = parseReadingFields();
    if (!parsed.ok) {
      formError.textContent = parsed.message;
      formError.hidden = false;
      return;
    }

    submitButton.disabled = true;
    try {
      let comicId: string;
      if (match.comicSite) {
        comicId = match.comicSite.comic.id;
        await api(
          `/reading-progress/${comicId}`,
          'PUT',
          progressPayload(parsed.values, match.comicSite.id),
        );
      } else {
        comicId = await createComicFromTab(api, match, parsed.values);
      }

      form.hidden = true;
      showStatus(match.comicSite ? 'Leitura atualizada.' : 'Obra adicionada.', {
        label: 'Abrir no Comic Tracker',
        run: () => openTab(new URL(`/comics/${comicId}`, config.webUrl).toString()),
      });
    } catch (error) {
      formError.textContent = error instanceof Error ? error.message : String(error);
      formError.hidden = false;
    } finally {
      submitButton.disabled = false;
    }
  };
}

function showLogin(config: ExtensionConfig): void {
  showStatus('Entre no Comic Tracker neste navegador para usar a extensão.', {
    label: 'Fazer login',
    run: () => openTab(new URL('/login', config.webUrl).toString()),
  });
}

async function start(): Promise<void> {
  element('options-button', HTMLButtonElement).onclick = () => {
    void browser.runtime.openOptionsPage().then(() => window.close());
  };

  const config = await loadConfig();
  const hasPermission = await browser.permissions
    .contains({ origins: requiredOrigins(config) })
    .catch(() => false);
  if (!hasPermission) {
    showStatus('Configure os endereços do Comic Tracker e autorize o acesso.', {
      label: 'Abrir opções',
      run: () => void browser.runtime.openOptionsPage().then(() => window.close()),
    });
    return;
  }

  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const tabUrl = tab?.url;
  if (!tabUrl || !/^https?:\/\//.test(tabUrl)) {
    showStatus('Abra a página de leitura de um capítulo para usar a extensão.');
    return;
  }

  const token = await readSessionToken(config.webUrl);
  if (!token) {
    showLogin(config);
    return;
  }

  const api = createApiClient(config, token);
  let match: ComicUrlMatch;
  try {
    match = await api<ComicUrlMatch>(`/comic-sites/match?url=${encodeURIComponent(tabUrl)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      showLogin(config);
      return;
    }
    showStatus(error instanceof Error ? error.message : String(error));
    return;
  }

  statusMessage.hidden = true;
  fillForm(match);
  form.hidden = false;
  form.onsubmit = handleSubmit(api, match, config);
}

start().catch((error: unknown) => {
  showStatus(error instanceof Error ? error.message : String(error));
});
