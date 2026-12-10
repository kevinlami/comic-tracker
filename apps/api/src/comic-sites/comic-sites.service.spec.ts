import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { ComicSitesService } from './comic-sites.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('ComicSitesService', () => {
  let service: ComicSitesService;
  let prisma: {
    comicSite: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      deleteMany: jest.Mock;
    };
    comic: {
      findFirst: jest.Mock;
    };
    site: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
    };
  };

  const existingComic = {
    id: 'comic-1',
    title: 'Solo Leveling',
    alternativeTitles: [],
    type: 'MANHWA',
    status: 'COMPLETED',
    coverUrl: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const existingSite = {
    id: 'site-1',
    name: 'MangaPlus',
    baseUrl: 'https://mangaplus.shueisha.co.jp',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const existingComicSite = {
    id: 'cs-1',
    comicId: 'comic-1',
    siteId: 'site-1',
    url: 'https://mangaplus.shueisha.co.jp/solo-leveling',
    createdAt: new Date(),
    updatedAt: new Date(),
    comic: existingComic,
    site: existingSite,
  };

  beforeEach(async () => {
    prisma = {
      comicSite: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      comic: {
        findFirst: jest.fn(),
      },
      site: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComicSitesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ComicSitesService>(ComicSitesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    beforeEach(() => {
      prisma.comic.findFirst.mockResolvedValue(existingComic);
      prisma.site.findFirst.mockResolvedValue(existingSite);
    });

    it('should create a ComicSite correctly', async () => {
      prisma.comicSite.create.mockResolvedValue(existingComicSite);

      const dto = {
        comicId: 'comic-1',
        siteId: 'site-1',
        url: 'https://mangaplus.shueisha.co.jp/solo-leveling',
      };

      const result = await service.create(dto, 'user-1');

      expect(prisma.comicSite.create).toHaveBeenCalledWith({
        data: {
          comicId: 'comic-1',
          siteId: 'site-1',
          url: 'https://mangaplus.shueisha.co.jp/solo-leveling',
        },
        include: { comic: true, site: true },
      });
      expect(result).toEqual(existingComicSite);
    });

    it('should trim url', async () => {
      prisma.comicSite.create.mockResolvedValue(existingComicSite);

      await service.create({
        comicId: 'comic-1',
        siteId: 'site-1',
        url: '  https://example.com  ',
      }, 'user-1');

      expect(prisma.comicSite.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ url: 'https://example.com' }),
        }),
      );
    });

    it('should throw BadRequestException when dto is undefined', async () => {
      try {
        await service.create(undefined as unknown as { comicId: string; siteId: string; url: string }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when comicId is empty', async () => {
      try {
        await service.create({ comicId: '', siteId: 'site-1', url: 'https://example.com' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when siteId is empty', async () => {
      try {
        await service.create({ comicId: 'comic-1', siteId: '', url: 'https://example.com' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when url is empty', async () => {
      try {
        await service.create({ comicId: 'comic-1', siteId: 'site-1', url: '' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw NotFoundException when comic does not exist', async () => {
      prisma.comic.findFirst.mockResolvedValue(null);

      try {
        await service.create({
          comicId: 'nonexistent',
          siteId: 'site-1',
          url: 'https://example.com',
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });

    it('should throw NotFoundException when site does not exist', async () => {
      prisma.site.findFirst.mockResolvedValue(null);

      try {
        await service.create({
          comicId: 'comic-1',
          siteId: 'nonexistent',
          url: 'https://example.com',
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });

    it('should throw ConflictException for duplicate comicId+siteId', async () => {
      prisma.comicSite.create.mockRejectedValue(
        Object.assign(new Error('Unique constraint failed'), {
          code: 'P2002',
          clientVersion: '7.0.0',
          meta: { target: ['comicId', 'siteId'] },
        }),
      );

      try {
        await service.create({
          comicId: 'comic-1',
          siteId: 'site-1',
          url: 'https://example.com',
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(ConflictException);
      }
    });

    it('should rethrow non-P2002 errors', async () => {
      prisma.comicSite.create.mockRejectedValue(
        Object.assign(new Error('Connection refused'), {
          code: 'P1001',
          clientVersion: '7.0.0',
        }),
      );

      try {
        await service.create({
          comicId: 'comic-1',
          siteId: 'site-1',
          url: 'https://example.com',
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Connection refused');
      }
    });
  });

  describe('findAll', () => {
    it('should return all ComicSites', async () => {
      prisma.comicSite.findMany.mockResolvedValue([existingComicSite]);

      const result = await service.findAll(undefined, 'user-1');

      expect(result).toEqual([existingComicSite]);
    });

    it('should include comic (with reading progress) and site', async () => {
      prisma.comicSite.findMany.mockResolvedValue([existingComicSite]);

      await service.findAll(undefined, 'user-1');

      expect(prisma.comicSite.findMany).toHaveBeenCalledWith({
        where: { comic: { userId: 'user-1' } },
        include: { comic: { include: { readingProgress: true } }, site: true },
      });
    });

    it('should return empty array when no ComicSites exist', async () => {
      prisma.comicSite.findMany.mockResolvedValue([]);

      const result = await service.findAll(undefined, 'user-1');

      expect(result).toEqual([]);
    });

    it('should filter by siteId when informed', async () => {
      prisma.site.findFirst.mockResolvedValue(existingSite);
      prisma.comicSite.findMany.mockResolvedValue([existingComicSite]);

      const result = await service.findAll('site-1', 'user-1');

      expect(prisma.site.findFirst).toHaveBeenCalledWith({
        where: { id: 'site-1', userId: 'user-1' },
      });
      expect(prisma.comicSite.findMany).toHaveBeenCalledWith({
        where: { comic: { userId: 'user-1' }, siteId: 'site-1' },
        include: { comic: { include: { readingProgress: true } }, site: true },
      });
      expect(result).toEqual([existingComicSite]);
    });

    it('should trim siteId before filtering', async () => {
      prisma.site.findFirst.mockResolvedValue(existingSite);
      prisma.comicSite.findMany.mockResolvedValue([]);

      await service.findAll('  site-1  ', 'user-1');

      expect(prisma.site.findFirst).toHaveBeenCalledWith({
        where: { id: 'site-1', userId: 'user-1' },
      });
      expect(prisma.comicSite.findMany).toHaveBeenCalledWith({
        where: { comic: { userId: 'user-1' }, siteId: 'site-1' },
        include: { comic: { include: { readingProgress: true } }, site: true },
      });
    });

    it('should throw BadRequestException when siteId is empty', async () => {
      try {
        await service.findAll('   ', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }

      expect(prisma.site.findFirst).not.toHaveBeenCalled();
      expect(prisma.comicSite.findMany).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the site does not exist', async () => {
      prisma.site.findFirst.mockResolvedValue(null);

      try {
        await service.findAll('nonexistent', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
        expect((error as Error).message).toBe(
          'Site with id "nonexistent" not found',
        );
      }

      expect(prisma.comicSite.findMany).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a ComicSite when found', async () => {
      prisma.comicSite.findFirst.mockResolvedValue(existingComicSite);

      const result = await service.findOne('cs-1', 'user-1');

      expect(prisma.comicSite.findFirst).toHaveBeenCalledWith({
        where: { id: 'cs-1', comic: { userId: 'user-1' } },
        include: { comic: true, site: true },
      });
      expect(result).toEqual(existingComicSite);
    });

    it('should throw NotFoundException when ComicSite is not found', async () => {
      prisma.comicSite.findFirst.mockResolvedValue(null);

      try {
        await service.findOne('nonexistent', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });
  });

  describe('update', () => {
    beforeEach(() => {
      prisma.comicSite.findFirst.mockResolvedValue(existingComicSite);
    });

    it('should update only url', async () => {
      const updated = { ...existingComicSite, url: 'https://new-url.com' };
      prisma.comicSite.update.mockResolvedValue(updated);

      const result = await service.update('cs-1', { url: 'https://new-url.com' }, 'user-1');

      expect(prisma.comicSite.update).toHaveBeenCalledWith({
        where: { id: 'cs-1' },
        data: { url: 'https://new-url.com' },
        include: { comic: true, site: true },
      });
      expect(result).toEqual(updated);
    });

    it('should update comicId and verify new comic exists', async () => {
      const newComic = { ...existingComic, id: 'comic-2', title: 'One Piece' };
      prisma.comic.findFirst.mockResolvedValue(newComic);
      const updated = { ...existingComicSite, comicId: 'comic-2', comic: newComic };
      prisma.comicSite.update.mockResolvedValue(updated);

      const result = await service.update('cs-1', { comicId: 'comic-2' }, 'user-1');

      expect(prisma.comic.findFirst).toHaveBeenCalledWith({ where: { id: 'comic-2', userId: 'user-1' } });
      expect(result).toEqual(updated);
    });

    it('should update siteId and verify new site exists', async () => {
      const newSite = { ...existingSite, id: 'site-2', name: 'Viz' };
      prisma.site.findFirst.mockResolvedValue(newSite);
      const updated = { ...existingComicSite, siteId: 'site-2', site: newSite };
      prisma.comicSite.update.mockResolvedValue(updated);

      const result = await service.update('cs-1', { siteId: 'site-2' }, 'user-1');

      expect(prisma.site.findFirst).toHaveBeenCalledWith({ where: { id: 'site-2', userId: 'user-1' } });
      expect(result).toEqual(updated);
    });

    it('should update multiple fields at once', async () => {
      const newSite = { ...existingSite, id: 'site-2', name: 'Viz' };
      prisma.site.findFirst.mockResolvedValue(newSite);
      const updated = {
        ...existingComicSite,
        url: 'https://new-url.com',
        siteId: 'site-2',
        site: newSite,
      };
      prisma.comicSite.update.mockResolvedValue(updated);

      const result = await service.update('cs-1', {
        url: 'https://new-url.com',
        siteId: 'site-2',
      }, 'user-1');

      expect(prisma.comicSite.update).toHaveBeenCalledWith({
        where: { id: 'cs-1' },
        data: { url: 'https://new-url.com', siteId: 'site-2' },
        include: { comic: true, site: true },
      });
      expect(result).toEqual(updated);
    });

    it('should not send omitted fields to prisma update', async () => {
      prisma.comicSite.update.mockResolvedValue(existingComicSite);

      await service.update('cs-1', { url: 'https://new-url.com' }, 'user-1');

      const callData = prisma.comicSite.update.mock.calls[0][0].data;
      expect(Object.keys(callData)).toEqual(['url']);
    });

    it('should throw NotFoundException when ComicSite does not exist', async () => {
      prisma.comicSite.findFirst.mockResolvedValue(null);

      try {
        await service.update('nonexistent', { url: 'https://example.com' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });

    it('should throw NotFoundException when new comic does not exist', async () => {
      prisma.comic.findFirst.mockResolvedValue(null);

      try {
        await service.update('cs-1', { comicId: 'nonexistent' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });

    it('should throw NotFoundException when new site does not exist', async () => {
      prisma.site.findFirst.mockResolvedValue(null);

      try {
        await service.update('cs-1', { siteId: 'nonexistent' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });

    it('should throw BadRequestException when url is empty', async () => {
      try {
        await service.update('cs-1', { url: '' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when comicId is empty', async () => {
      try {
        await service.update('cs-1', { comicId: '' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when siteId is empty', async () => {
      try {
        await service.update('cs-1', { siteId: '' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw ConflictException for duplicate comicId+siteId', async () => {
      prisma.comic.findFirst.mockResolvedValue({ ...existingComic, id: 'comic-2' });
      prisma.comicSite.update.mockRejectedValue(
        Object.assign(new Error('Unique constraint failed'), {
          code: 'P2002',
          clientVersion: '7.0.0',
        }),
      );

      try {
        await service.update('cs-1', { comicId: 'comic-2' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(ConflictException);
      }
    });

    it('should rethrow non-P2002/P2025 errors', async () => {
      prisma.comicSite.update.mockRejectedValue(
        Object.assign(new Error('Connection refused'), {
          code: 'P1001',
          clientVersion: '7.0.0',
        }),
      );

      try {
        await service.update('cs-1', { url: 'https://example.com' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Connection refused');
      }
    });
  });

  describe('remove', () => {
    it('should delete an existing ComicSite', async () => {
      prisma.comicSite.deleteMany.mockResolvedValue({ count: 1 });

      await service.remove('cs-1', 'user-1');

      expect(prisma.comicSite.deleteMany).toHaveBeenCalledWith({
        where: { id: 'cs-1', comic: { userId: 'user-1' } },
      });
    });

    it('should throw NotFoundException when ComicSite does not exist', async () => {
      prisma.comicSite.deleteMany.mockResolvedValue({ count: 0 });

      try {
        await service.remove('nonexistent', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }

      expect(prisma.comicSite.deleteMany).toHaveBeenCalledWith({
        where: { id: 'nonexistent', comic: { userId: 'user-1' } },
      });
    });

    it('should rethrow non-P2025 errors', async () => {
      prisma.comicSite.deleteMany.mockRejectedValue(
        Object.assign(new Error('Connection refused'), {
          code: 'P1001',
          clientVersion: '7.0.0',
        }),
      );

      try {
        await service.remove('cs-1', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Connection refused');
      }
    });
  });

  describe('matchByUrl', () => {
    const chapterUrl =
      'https://mangaplus.shueisha.co.jp/solo-leveling/chapter-13';

    it('returns the linked comic, its site and the chapter from the URL', async () => {
      prisma.comicSite.findMany.mockResolvedValue([existingComicSite]);

      const result = await service.matchByUrl(chapterUrl, 'user-1');

      expect(prisma.comicSite.findMany).toHaveBeenCalledWith({
        where: { comic: { userId: 'user-1' } },
        include: {
          comic: { include: { readingProgress: true } },
          site: true,
        },
      });
      expect(result).toEqual({
        url: chapterUrl,
        chapterNumber: '13',
        site: existingSite,
        comicSite: existingComicSite,
      });
      expect(prisma.site.findMany).not.toHaveBeenCalled();
    });

    it('returns only the site of the same domain when no comic matches', async () => {
      const otherSite = { ...existingSite, id: 'site-2', baseUrl: 'https://other.com' };
      prisma.comicSite.findMany.mockResolvedValue([]);
      prisma.site.findMany.mockResolvedValue([otherSite, existingSite]);

      const result = await service.matchByUrl(
        'https://mangaplus.shueisha.co.jp/new-comic/read/abc',
        'user-1',
      );

      expect(prisma.site.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      });
      expect(result.site).toBe(existingSite);
      expect(result.comicSite).toBeNull();
      expect(result.chapterNumber).toBeNull();
    });

    it('returns no site when the domain is unknown', async () => {
      prisma.comicSite.findMany.mockResolvedValue([]);
      prisma.site.findMany.mockResolvedValue([existingSite]);

      const result = await service.matchByUrl('https://unknown.com/x', 'user-1');

      expect(result.site).toBeNull();
      expect(result.comicSite).toBeNull();
    });

    it.each([undefined, '', '   ', 'not a url', 'about:blank'])(
      'throws BadRequestException for url %p',
      async (url) => {
        await expect(service.matchByUrl(url, 'user-1')).rejects.toBeInstanceOf(
          BadRequestException,
        );
        expect(prisma.comicSite.findMany).not.toHaveBeenCalled();
      },
    );
  });
});
