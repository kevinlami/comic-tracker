/** Elemento da página pelo `id`, já com o tipo conferido. */
export function element<T extends HTMLElement>(id: string, type: { new (): T }): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) {
    throw new Error(`Elemento #${id} não encontrado na página.`);
  }
  return found;
}

/** Campo de um formulário pelo `name`, já com o tipo conferido. */
export function formField<T extends Element>(
  form: HTMLFormElement,
  name: string,
  type: { new (): T },
): T {
  const found = form.elements.namedItem(name);
  if (!(found instanceof type)) {
    throw new Error(`Campo "${name}" não encontrado no formulário.`);
  }
  return found;
}
