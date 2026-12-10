import { loadConfig, requiredOrigins, saveConfig, type ExtensionConfig } from './config.js';
import { element, formField } from './dom.js';

const form = element('options-form', HTMLFormElement);
const message = element('options-message', HTMLParagraphElement);

function input(name: string): HTMLInputElement {
  return formField(form, name, HTMLInputElement);
}

function showMessage(text: string): void {
  message.textContent = text;
  message.hidden = false;
}

/** Endereço sem barra final (`https://x.com/` → `https://x.com`). */
function readAddress(name: string): string {
  return input(name).value.trim().replace(/\/+$/, '');
}

void loadConfig().then((config) => {
  input('webUrl').value = config.webUrl;
  input('apiUrl').value = config.apiUrl;
});

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const config: ExtensionConfig = {
    webUrl: readAddress('webUrl'),
    apiUrl: readAddress('apiUrl'),
  };

  let origins: string[];
  try {
    origins = requiredOrigins(config);
  } catch {
    showMessage('Informe endereços válidos (ex.: https://exemplo.com).');
    return;
  }

  // O Firefox só mostra o pedido de permissão dentro do próprio clique:
  // `permissions.request` precisa ser a primeira chamada assíncrona.
  void browser.permissions
    .request({ origins })
    .then(async (granted) => {
      if (!granted) {
        showMessage('Sem a permissão, a extensão não consegue ler o login nem chamar a API.');
        return;
      }
      await saveConfig(config);
      showMessage('Salvo. Abra a página de um capítulo e clique no ícone da extensão.');
    })
    .catch((error: unknown) => {
      showMessage(error instanceof Error ? error.message : String(error));
    });
});
