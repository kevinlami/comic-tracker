/**
 * Identificação do quadrinho e do capítulo a partir da URL de uma página de
 * leitura (usada pela extensão do navegador — decisão `docs/decisions/0006`).
 *
 * Tudo aqui é heurística sobre a URL informada: nenhum site é acessado.
 */

/** Vínculo candidato: as URLs já cadastradas de uma obra em um site. */
export type ComicUrlCandidate = {
  id: string;
  url: string;
  currentChapterUrl: string | null;
};

type UrlParts = {
  host: string;
  /** Segmentos do caminho, decodificados, em minúsculas e sem acentos. */
  segments: string[];
};

/** Força do indício: o mais forte vence; empate entre obras = sem resultado. */
const MATCH_STRENGTH = {
  /** A URL da aba começa com a URL da obra (`/manga/x` → `/manga/x/cap-2`). */
  comicUrlPrefix: 3,
  /** Mesmo "molde" da última URL lida, mudando só os números. */
  chapterUrlTemplate: 2,
  /** O identificador (slug) da obra aparece no caminho da aba. */
  comicSlug: 1,
} as const;

/** Slugs curtos demais (`/m`, `/read`) geram falsos positivos. */
const MIN_SLUG_LENGTH = 4;

const CHAPTER_KEYWORDS =
  'chapters?|chap|ch|capitulos?|cap|episodes?|ep|c';

/**
 * Palavra-chave de capítulo seguida do número, no início de um trecho do
 * caminho: `chapter-12`, `cap_7.5`, `ch/3`, `episode-12-5` (= 12.5).
 */
const PATH_CHAPTER_PATTERN = new RegExp(
  `(?:^|[/_.-])(?:${CHAPTER_KEYWORDS})[-_./ ]*(\\d{1,5}(?:[.,-]\\d{1,3})?)(?=$|[/_.-])`,
  'g',
);

/** Parâmetros de query que costumam trazer o capítulo (`?chapter=12`). */
const QUERY_CHAPTER_KEYS = [
  'chapter',
  'chap',
  'ch',
  'capitulo',
  'cap',
  'episode',
  'ep',
];

const QUERY_CHAPTER_VALUE = /^\d{1,5}(?:[.,]\d{1,3})?$/;

/** Converte texto em URL http(s) válida; `null` caso contrário. */
export function parseHttpUrl(value: string): URL | null {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Domínio comparável: minúsculo e sem `www.`. */
export function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^www\./, '');
}

function normalizeText(value: string): string {
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // segmento com `%` inválido: usa o texto cru
  }
  return decoded
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function toParts(url: URL): UrlParts {
  return {
    host: normalizeHost(url.hostname),
    segments: url.pathname
      .split('/')
      .filter((segment) => segment.length > 0)
      .map(normalizeText),
  };
}

function toPartsFromText(value: string | null): UrlParts | null {
  if (value === null) {
    return null;
  }
  const url = parseHttpUrl(value);
  return url ? toParts(url) : null;
}

/** `12`, `012`, `12,5`, `12-5` → `12` / `12.5` (formato aceito pela API). */
function normalizeChapterNumber(raw: string): string | null {
  const value = Number(raw.replace(/[,-]/, '.'));
  return Number.isFinite(value) ? String(value) : null;
}

/**
 * Número do capítulo encontrado na URL, ou `null` quando a URL não o deixa
 * claro (ex.: `/read/8f3a2c`): nesse caso o usuário informa manualmente.
 *
 * Considera a última ocorrência do caminho — o capítulo costuma ser o fim
 * da rota — e, sem ela, os parâmetros de query mais comuns.
 */
export function extractChapterNumber(url: URL): string | null {
  const path = toParts(url).segments.join('/');
  const pathMatches = [...path.matchAll(PATH_CHAPTER_PATTERN)];
  const lastPathMatch = pathMatches.at(-1);
  if (lastPathMatch) {
    return normalizeChapterNumber(lastPathMatch[1]);
  }

  for (const key of QUERY_CHAPTER_KEYS) {
    const value = url.searchParams.get(key)?.trim();
    if (value && QUERY_CHAPTER_VALUE.test(value)) {
      return normalizeChapterNumber(value);
    }
  }

  return null;
}

function startsWithSegments(segments: string[], prefix: string[]): boolean {
  return (
    prefix.length > 0 &&
    prefix.length <= segments.length &&
    prefix.every((segment, index) => segments[index] === segment)
  );
}

/** Caminho com todo número trocado por `#`: o "molde" das URLs de capítulo. */
function chapterTemplate(segments: string[]): string {
  return segments.join('/').replace(/\d+/g, '#');
}

/**
 * Algum segmento é exatamente o slug — aceitando o trecho do capítulo no
 * fim (`tower-of-god-chapter-12.html` → `tower-of-god`). Um slug que só é
 * início de outro (`solo` em `solo-leveling`) não conta.
 */
function containsSlug(segments: string[], slug: string): boolean {
  return segments.some(
    (segment) =>
      segment === slug ||
      segment.replace(/\.html?$/, '').replace(PATH_CHAPTER_PATTERN, '') === slug,
  );
}

/**
 * Força do indício de que a aba pertence ao vínculo — `0` quando não há.
 * Só compara URLs do mesmo domínio.
 */
function matchStrength(tab: UrlParts, candidate: ComicUrlCandidate): number {
  const comic = toPartsFromText(candidate.url);
  const lastChapter = toPartsFromText(candidate.currentChapterUrl);

  if (comic?.host === tab.host && startsWithSegments(tab.segments, comic.segments)) {
    return MATCH_STRENGTH.comicUrlPrefix;
  }

  if (
    lastChapter?.host === tab.host &&
    lastChapter.segments.length === tab.segments.length &&
    lastChapter.segments.length > 0 &&
    chapterTemplate(lastChapter.segments) === chapterTemplate(tab.segments)
  ) {
    return MATCH_STRENGTH.chapterUrlTemplate;
  }

  const slug = comic?.segments.at(-1);
  if (
    comic?.host === tab.host &&
    slug !== undefined &&
    slug.length >= MIN_SLUG_LENGTH &&
    containsSlug(tab.segments, slug)
  ) {
    return MATCH_STRENGTH.comicSlug;
  }

  return 0;
}

/**
 * Vínculo (obra em um site) a que a URL da aba pertence, ou `null`.
 *
 * Vence o indício mais forte; se duas obras diferentes empatam no mesmo
 * nível, a URL é ambígua e nada é retornado — melhor o usuário escolher do
 * que atualizar a obra errada.
 */
export function findComicSiteForUrl<T extends ComicUrlCandidate>(
  tabUrl: URL,
  candidates: T[],
): T | null {
  const tab = toParts(tabUrl);
  let best: T | null = null;
  let bestStrength = 0;
  let tied = false;

  for (const candidate of candidates) {
    const strength = matchStrength(tab, candidate);
    if (strength > bestStrength) {
      best = candidate;
      bestStrength = strength;
      tied = false;
    } else if (strength > 0 && strength === bestStrength) {
      tied = true;
    }
  }

  return tied ? null : best;
}
