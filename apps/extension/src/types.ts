/** Formatos das respostas da API usados pela extensão (só os campos lidos). */

export type Site = {
  id: string;
  name: string;
};

export type Comic = {
  id: string;
  title: string;
  readingProgress: { currentChapterNumber: string | null } | null;
};

/** Resposta de `GET /comic-sites/match?url=`. */
export type ComicUrlMatch = {
  url: string;
  chapterNumber: string | null;
  site: Site | null;
  comicSite: {
    id: string;
    comic: Comic;
    site: Site;
  } | null;
};

export type CreatedRecord = {
  id: string;
};
