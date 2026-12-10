import {
  extractChapterNumber,
  findComicSiteForUrl,
  parseHttpUrl,
  type ComicUrlCandidate,
} from './comic-url-match.js';

function chapterOf(url: string): string | null {
  return extractChapterNumber(new URL(url));
}

describe('extractChapterNumber', () => {
  it.each([
    ['https://site.com/manga/solo-leveling/chapter-12', '12'],
    ['https://site.com/manga/solo-leveling/chapter-12/', '12'],
    ['https://site.com/manga/solo-leveling/chapter-012', '12'],
    ['https://site.com/manga/solo-leveling/chapter-12.5', '12.5'],
    ['https://site.com/manga/solo-leveling/chapter-12-5', '12.5'],
    ['https://site.com/solo-leveling-chapter-130.html', '130'],
    ['https://site.com/ler/one-piece/capitulo-1100', '1100'],
    ['https://site.com/ler/one-piece/cap%C3%ADtulo-7', '7'],
    ['https://site.com/ler/one-piece/cap-7', '7'],
    ['https://site.com/series/x/ch/45', '45'],
    ['https://site.com/series/x/c45', '45'],
    ['https://site.com/webtoon/x/episode-3', '3'],
    ['https://site.com/webtoon/x/ep_3', '3'],
    ['https://site.com/read?chapter=88', '88'],
    ['https://site.com/read?ep=4,5', '4.5'],
    // o capítulo é o último da rota, não a temporada/volume antes dele
    ['https://site.com/manga/x/chapter-2/page-14', '2'],
  ])('%s → %s', (url, expected) => {
    expect(chapterOf(url)).toBe(expected);
  });

  it.each([
    'https://site.com/read/8f3a2c9d',
    'https://site.com/manga/solo-leveling',
    'https://site.com/manga/catch-22',
    'https://site.com/read?id=123',
  ])('returns null when the URL does not show the chapter: %s', (url) => {
    expect(chapterOf(url)).toBeNull();
  });
});

describe('parseHttpUrl', () => {
  it('accepts http(s) URLs', () => {
    expect(parseHttpUrl(' https://site.com/x ')?.hostname).toBe('site.com');
  });

  it.each(['not a url', 'about:blank', 'moz-extension://abc/popup.html'])(
    'rejects %s',
    (value) => {
      expect(parseHttpUrl(value)).toBeNull();
    },
  );
});

describe('findComicSiteForUrl', () => {
  const soloLeveling: ComicUrlCandidate = {
    id: 'solo',
    url: 'https://www.site.com/manga/solo-leveling',
    currentChapterUrl: null,
  };
  const onePiece: ComicUrlCandidate = {
    id: 'one-piece',
    url: 'https://site.com/manga/one-piece',
    currentChapterUrl: null,
  };

  function find(url: string, candidates: ComicUrlCandidate[]) {
    return findComicSiteForUrl(new URL(url), candidates)?.id ?? null;
  }

  it('matches when the page URL starts with the comic URL (ignoring www)', () => {
    expect(
      find('https://site.com/manga/solo-leveling/chapter-3', [onePiece, soloLeveling]),
    ).toBe('solo');
  });

  it('does not match a comic whose path only shares a prefix of a segment', () => {
    const other: ComicUrlCandidate = {
      id: 'solo-2',
      url: 'https://site.com/manga/solo',
      currentChapterUrl: null,
    };
    expect(find('https://site.com/manga/solo-leveling/chapter-3', [other])).toBeNull();
  });

  it('matches by the template of the last chapter URL read on the site', () => {
    const candidate: ComicUrlCandidate = {
      id: 'tower',
      url: 'https://site.com/series/tower-of-god',
      currentChapterUrl: 'https://site.com/tower-of-god-chapter-12/',
    };
    expect(find('https://site.com/tower-of-god-chapter-13/', [candidate])).toBe('tower');
  });

  it('matches when the comic slug appears in the chapter path', () => {
    const candidate: ComicUrlCandidate = {
      id: 'tower',
      url: 'https://site.com/series/tower-of-god',
      currentChapterUrl: null,
    };
    expect(find('https://site.com/read/tower-of-god/99', [candidate])).toBe('tower');
  });

  it('prefers the stronger evidence over a weaker one', () => {
    const bySlug: ComicUrlCandidate = {
      id: 'slug',
      url: 'https://site.com/series/one-piece',
      currentChapterUrl: null,
    };
    expect(find('https://site.com/manga/one-piece/chapter-1', [bySlug, onePiece])).toBe(
      'one-piece',
    );
  });

  describe('real site (toongod)', () => {
    const tabUrl =
      'https://www.toongod.org/webtoon/noble-lady-reformation-guide/chapter-51/';

    it('extracts the chapter number', () => {
      expect(chapterOf(tabUrl)).toBe('51');
    });

    it('matches by the comic URL', () => {
      const candidate: ComicUrlCandidate = {
        id: 'noble-lady',
        url: 'https://www.toongod.org/webtoon/noble-lady-reformation-guide/',
        currentChapterUrl: null,
      };
      expect(find(tabUrl, [onePiece, candidate])).toBe('noble-lady');
    });

    it('matches by the last chapter URL read when the comic URL differs', () => {
      const candidate: ComicUrlCandidate = {
        id: 'noble-lady',
        url: 'https://toongod.org/other-path',
        currentChapterUrl:
          'https://www.toongod.org/webtoon/noble-lady-reformation-guide/chapter-50/',
      };
      expect(find(tabUrl, [candidate])).toBe('noble-lady');
    });
  });

  it('returns null when two comics match with the same strength', () => {
    const a: ComicUrlCandidate = {
      id: 'a',
      url: 'https://site.com/comic/a',
      currentChapterUrl: 'https://site.com/read/100',
    };
    const b: ComicUrlCandidate = {
      id: 'b',
      url: 'https://site.com/comic/b',
      currentChapterUrl: 'https://site.com/read/200',
    };
    expect(find('https://site.com/read/101', [a, b])).toBeNull();
  });

  it('ignores comics from another domain', () => {
    expect(
      find('https://other.com/manga/solo-leveling/chapter-3', [soloLeveling]),
    ).toBeNull();
  });

  it('ignores invalid stored URLs and root comic URLs', () => {
    const broken: ComicUrlCandidate = { id: 'x', url: 'site.com/x', currentChapterUrl: 'nope' };
    const root: ComicUrlCandidate = {
      id: 'root',
      url: 'https://site.com/',
      currentChapterUrl: null,
    };
    expect(find('https://site.com/manga/x/chapter-1', [broken, root])).toBeNull();
  });
});
