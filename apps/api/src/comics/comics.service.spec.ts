import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ComicsService } from './comics.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ComicType, ComicStatus } from '../generated/enums.js';

describe('ComicsService', () => {
  let service: ComicsService;
  let prisma: {
    comic: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  const EXPECTED_INCLUDE = {
    readingProgress: {
      include: { comicSite: { include: { site: true } } },
    },
    sites: {
      include: { site: true },
    },
  };

  beforeEach(async () => {
    prisma = {
      comic: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComicsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<ComicsService>(ComicsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a comic with only title', async () => {
      const dto = { title: 'One Piece' };
      const expected = {
        id: 'uuid-1',
        title: 'One Piece',
        alternativeTitles: [],
        type: ComicType.MANGA,
        status: ComicStatus.UNKNOWN,
        coverUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.comic.create.mockResolvedValue(expected);

      const result = await service.create(dto, 'user-1');

      expect(prisma.comic.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          title: 'One Piece',
          alternativeTitles: [],
          type: undefined,
          status: undefined,
          coverUrl: undefined,
        },
      });
      expect(result).toEqual(expected);
    });

    it('should create a comic with all fields', async () => {
      const dto = {
        title: 'Solo Leveling',
        alternativeTitles: ['나 혼자만 레벨업'],
        type: ComicType.MANHWA,
        status: ComicStatus.COMPLETED,
        coverUrl: 'https://example.com/cover.jpg',
      };
      const expected = {
        id: 'uuid-2',
        title: dto.title,
        alternativeTitles: dto.alternativeTitles,
        type: dto.type,
        status: dto.status,
        coverUrl: dto.coverUrl,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.comic.create.mockResolvedValue(expected);

      const result = await service.create(dto, 'user-1');

      expect(prisma.comic.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          title: 'Solo Leveling',
          alternativeTitles: ['나 혼자만 레벨업'],
          type: ComicType.MANHWA,
          status: ComicStatus.COMPLETED,
          coverUrl: 'https://example.com/cover.jpg',
        },
      });
      expect(result).toEqual(expected);
    });

    it('should trim title whitespace', async () => {
      const dto = { title: '  One Piece  ' };
      prisma.comic.create.mockResolvedValue({ id: '1', title: 'One Piece' });

      await service.create(dto, 'user-1');

      expect(prisma.comic.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ title: 'One Piece' }),
        }),
      );
    });

    it('should throw BadRequestException when dto is undefined', async () => {
      await expect(
        service.create(undefined as unknown as { title: string }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when dto is empty', async () => {
      await expect(service.create({} as { title: string }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when title is empty', async () => {
      await expect(service.create({ title: '' }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when title is only whitespace', async () => {
      await expect(service.create({ title: '   ' }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException for invalid type', async () => {
      await expect(
        service.create({ title: 'Test', type: 'INVALID' as ComicType }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for invalid status', async () => {
      await expect(
        service.create({ title: 'Test', status: 'INVALID' as ComicStatus }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept all valid comic types', async () => {
      for (const type of Object.values(ComicType)) {
        prisma.comic.create.mockResolvedValue({ id: '1', type });
        const result = await service.create({ title: 'Test', type }, 'user-1');
        expect(result.type).toBe(type);
      }
    });

    it('should accept all valid comic statuses', async () => {
      for (const status of Object.values(ComicStatus)) {
        prisma.comic.create.mockResolvedValue({ id: '1', status });
        const result = await service.create({ title: 'Test', status }, 'user-1');
        expect(result.status).toBe(status);
      }
    });

    it('should throw BadRequestException when alternativeTitles is not an array', async () => {
      await expect(
        service.create({
          title: 'Test',
          alternativeTitles: 'not-an-array' as unknown as string[],
        }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when alternativeTitles contains non-strings', async () => {
      await expect(
        service.create({
          title: 'Test',
          alternativeTitles: [123, true] as unknown as string[],
        }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept valid alternativeTitles array', async () => {
      prisma.comic.create.mockResolvedValue({ id: '1' });
      await service.create({
        title: 'Test',
        alternativeTitles: ['Alt 1', 'Alt 2'],
      }, 'user-1');
      expect(prisma.comic.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            alternativeTitles: ['Alt 1', 'Alt 2'],
          }),
        }),
      );
    });

    it('should throw BadRequestException when coverUrl is not a string or null', async () => {
      await expect(
        service.create({
          title: 'Test',
          coverUrl: 123 as unknown as string,
        }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept coverUrl as null', async () => {
      prisma.comic.create.mockResolvedValue({ id: '1' });
      await service.create({ title: 'Test', coverUrl: null }, 'user-1');
      expect(prisma.comic.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ coverUrl: null }),
        }),
      );
    });

    it('should accept coverUrl as valid string', async () => {
      prisma.comic.create.mockResolvedValue({ id: '1' });
      await service.create({
        title: 'Test',
        coverUrl: 'https://example.com/cover.jpg',
      }, 'user-1');
      expect(prisma.comic.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            coverUrl: 'https://example.com/cover.jpg',
          }),
        }),
      );
    });

    it('should create a comic with a valid rating', async () => {
      prisma.comic.create.mockResolvedValue({ id: '1', rating: 4 });

      await service.create({ title: 'Test', rating: 4 }, 'user-1');

      expect(prisma.comic.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ rating: 4 }),
        }),
      );
    });

    it('should accept rating as null', async () => {
      prisma.comic.create.mockResolvedValue({ id: '1', rating: null });

      await service.create({ title: 'Test', rating: null }, 'user-1');

      expect(prisma.comic.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ rating: null }),
        }),
      );
    });

    it('should throw BadRequestException for rating below 1', async () => {
      await expect(
        service.create({ title: 'Test', rating: 0 }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for rating above 5', async () => {
      await expect(
        service.create({ title: 'Test', rating: 6 }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for non-integer rating', async () => {
      await expect(
        service.create({ title: 'Test', rating: 2.5 }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for non-numeric rating', async () => {
      await expect(
        service.create({ title: 'Test', rating: '4' as unknown as number }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('findAll', () => {
    it('should return an empty array when no comics exist', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      const result = await service.findAll(undefined, 'user-1');

      expect(result).toEqual([]);
      expect(prisma.comic.findMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', },
        orderBy: { title: 'asc' },
        include: EXPECTED_INCLUDE,
      });
    });

    it('should return comics ordered by title', async () => {
      const comics = [
        { id: '1', title: 'Berserk' },
        { id: '2', title: 'One Piece' },
      ];
      prisma.comic.findMany.mockResolvedValue(comics);

      const result = await service.findAll(undefined, 'user-1');

      expect(result).toEqual(comics);
    });

    it('should filter by title search case-insensitive', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ search: '  one piece  ' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1',  title: { contains: 'one piece', mode: 'insensitive' } },
        }),
      );
    });

    it('should filter by reading status', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'READING' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1',  readingProgress: { status: 'READING' } },
        }),
      );
    });

    it('should include comics without progress when status is PLAN_TO_READ', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'PLAN_TO_READ' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', 
            AND: [
              {
                OR: [
                  { readingProgress: { status: 'PLAN_TO_READ' } },
                  { readingProgress: null },
                ],
              },
            ],
          },
        }),
      );
    });

    it('should require reading history when PLAN_TO_READ is combined with recent', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'PLAN_TO_READ', inactive: 'recent' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: { readingProgress?: unknown; AND?: unknown };
      };
      expect(where).not.toHaveProperty('AND');
      expect(where.readingProgress).toEqual({
        status: 'PLAN_TO_READ',
        lastReadAt: { gte: expect.any(Date) },
      });
    });

    it('should apply the idle period to both branches when PLAN_TO_READ is combined with 1w', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'PLAN_TO_READ', inactive: '1w' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: Record<string, unknown>;
      };
      expect(where).not.toHaveProperty('readingProgress');
      expect(where.AND).toEqual([
        {
          OR: [
            {
              readingProgress: {
                status: 'PLAN_TO_READ',
                lastReadAt: { lte: expect.any(Date) },
              },
            },
            { readingProgress: null },
          ],
        },
      ]);
    });

    it('should keep the never-read filter when PLAN_TO_READ is combined with never', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'PLAN_TO_READ', inactive: 'never' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: Record<string, unknown>;
      };
      expect(where.OR).toEqual([
        { readingProgress: null },
        { readingProgress: { lastReadAt: null } },
      ]);
      expect(where.AND).toEqual([
        {
          OR: [
            { readingProgress: { status: 'PLAN_TO_READ' } },
            { readingProgress: null },
          ],
        },
      ]);
    });

    it('should ignore empty search and status', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ search: '   ', status: '' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user-1', } }),
      );
    });

    it('should order by most recently added when order is recent', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ order: 'recent' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ orderBy: { createdAt: 'desc' } }),
      );
    });

    it('should throw BadRequestException when order is invalid', async () => {
      try {
        await service.findAll({ order: 'whenever' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when status is invalid', async () => {
      try {
        await service.findAll({ status: 'INVALID' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should filter by exact rating', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ rating: ' 4 ' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1',  rating: 4 },
        }),
      );
    });

    it('should filter unrated comics when rating is none', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ rating: 'none' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1',  rating: null },
        }),
      );
    });

    it('should throw BadRequestException when rating filter is invalid', async () => {
      await expect(service.findAll({ rating: '4+' }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.findAll({ rating: '6' }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should filter by linked site', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ site: 'site-abc' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1',  sites: { some: { siteId: 'site-abc' } } },
        }),
      );
    });

    it('should filter comics without sites when site is none', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ site: 'none' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1',  sites: { none: {} } },
        }),
      );
    });

    it('should filter comics linked to at least one active site', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ siteStatus: 'active' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', 
            AND: [{ sites: { some: { site: { isActive: true } } } }],
          },
        }),
      );
    });

    it('should filter comics linked to at least one inactive site', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ siteStatus: 'inactive' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', 
            AND: [{ sites: { some: { site: { isActive: false } } } }],
          },
        }),
      );
    });

    it('should keep both site filters when siteStatus is combined with site', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ site: 'site-abc', siteStatus: 'inactive' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: Record<string, unknown>;
      };
      // `sites` do filtro de site não pode ser sobrescrito pelo de situação.
      expect(where.sites).toEqual({ some: { siteId: 'site-abc' } });
      expect(where.AND).toEqual([
        { sites: { some: { site: { isActive: false } } } },
      ]);
    });

    it('should stack siteStatus on the PLAN_TO_READ branch', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ status: 'PLAN_TO_READ', siteStatus: 'active' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: Record<string, unknown>;
      };
      expect(where.AND).toEqual([
        {
          OR: [
            { readingProgress: { status: 'PLAN_TO_READ' } },
            { readingProgress: null },
          ],
        },
        { sites: { some: { site: { isActive: true } } } },
      ]);
    });

    it('should throw BadRequestException when siteStatus filter is invalid', async () => {
      await expect(service.findAll({ siteStatus: 'yes' }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should filter comics read within the last week when inactive is recent', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ inactive: 'recent' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: { readingProgress: { lastReadAt: { gte: Date } } };
      };
      expect(where.readingProgress.lastReadAt.gte).toBeInstanceOf(Date);
      // Leitura dos últimos 7 dias.
      expect(where.readingProgress.lastReadAt.gte.getTime()).toBeGreaterThan(
        Date.now() - 8 * 24 * 60 * 60 * 1000,
      );
      expect(where.readingProgress.lastReadAt.gte.getTime()).toBeLessThanOrEqual(
        Date.now(),
      );
    });

    it('should filter comics idle for more than a week when inactive is 1w', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ inactive: '1w' }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: { readingProgress: { lastReadAt: { lte: Date } } };
      };
      expect(where.readingProgress.lastReadAt.lte).toBeInstanceOf(Date);
      // Parado desde 7 dias atrás (com folga da própria execução do teste).
      expect(where.readingProgress.lastReadAt.lte.getTime()).toBeGreaterThan(
        Date.now() - 8 * 24 * 60 * 60 * 1000,
      );
      expect(
        where.readingProgress.lastReadAt.lte.getTime(),
      ).toBeLessThanOrEqual(Date.now() - 7 * 24 * 60 * 60 * 1000);
    });

    it('should filter never-read comics when inactive is never', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({ inactive: 'never' }, 'user-1');

      expect(prisma.comic.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: 'user-1', 
            OR: [
              { readingProgress: null },
              { readingProgress: { lastReadAt: null } },
            ],
          },
        }),
      );
    });

    it('should throw BadRequestException when inactive filter is invalid', async () => {
      await expect(service.findAll({ inactive: '3d' }, 'user-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should combine the optional filters with search and status', async () => {
      prisma.comic.findMany.mockResolvedValue([]);

      await service.findAll({
        search: 'berserk',
        status: 'READING',
        rating: '5',
        site: 'site-abc',
        inactive: '2w',
      }, 'user-1');

      const { where } = prisma.comic.findMany.mock.calls[0][0] as {
        where: Record<string, unknown>;
      };
      expect(where).toEqual(
        expect.objectContaining({
          title: { contains: 'berserk', mode: 'insensitive' },
          readingProgress: expect.objectContaining({
            status: 'READING',
            lastReadAt: expect.objectContaining({ lte: expect.any(Date) }),
          }),
          rating: 5,
          sites: { some: { siteId: 'site-abc' } },
        }),
      );
      expect(where).not.toHaveProperty('OR');
    });
  });

  describe('findOne', () => {
    it('should return a comic when found', async () => {
      const comic = {
        id: 'uuid-1',
        title: 'One Piece',
        alternativeTitles: [],
        type: ComicType.MANGA,
        status: ComicStatus.ONGOING,
        coverUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prisma.comic.findFirst.mockResolvedValue(comic);

      const result = await service.findOne('uuid-1', 'user-1');

      expect(prisma.comic.findFirst).toHaveBeenCalledWith({
        where: { userId: 'user-1',  id: 'uuid-1' },
        include: EXPECTED_INCLUDE,
      });
      expect(result).toEqual(comic);
    });

    it('should throw NotFoundException when comic is not found', async () => {
      prisma.comic.findFirst.mockResolvedValue(null);

      try {
        await service.findOne('nonexistent-id', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
      expect(prisma.comic.findFirst).toHaveBeenCalledWith({
        where: { userId: 'user-1',  id: 'nonexistent-id' },
        include: EXPECTED_INCLUDE,
      });
    });
  });

  describe('update', () => {
    const existingComic = {
      id: 'uuid-1',
      title: 'One Piece',
      alternativeTitles: ['ワンピース'],
      type: ComicType.MANGA,
      status: ComicStatus.ONGOING,
      coverUrl: 'https://example.com/cover.jpg',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    beforeEach(() => {
      prisma.comic.findFirst.mockResolvedValue(existingComic);
    });

    it('should update only title', async () => {
      const updated = { ...existingComic, title: 'New Title' };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', { title: 'New Title' }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          title: 'New Title' },
      });
      expect(result).toEqual(updated);
    });

    it('should update only status', async () => {
      const updated = { ...existingComic, status: ComicStatus.COMPLETED };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', {
        status: ComicStatus.COMPLETED,
      }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          status: ComicStatus.COMPLETED },
      });
      expect(result).toEqual(updated);
    });

    it('should update only type', async () => {
      const updated = { ...existingComic, type: ComicType.MANHWA };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', {
        type: ComicType.MANHWA,
      }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          type: ComicType.MANHWA },
      });
      expect(result).toEqual(updated);
    });

    it('should update only alternativeTitles', async () => {
      const updated = {
        ...existingComic,
        alternativeTitles: ['Alt 1', 'Alt 2'],
      };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', {
        alternativeTitles: ['Alt 1', 'Alt 2'],
      }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          alternativeTitles: ['Alt 1', 'Alt 2'] },
      });
      expect(result).toEqual(updated);
    });

    it('should update coverUrl', async () => {
      const updated = {
        ...existingComic,
        coverUrl: 'https://example.com/new-cover.jpg',
      };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', {
        coverUrl: 'https://example.com/new-cover.jpg',
      }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          coverUrl: 'https://example.com/new-cover.jpg' },
      });
      expect(result).toEqual(updated);
    });

    it('should update coverUrl to null', async () => {
      const updated = { ...existingComic, coverUrl: null };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', { coverUrl: null }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          coverUrl: null },
      });
      expect(result).toEqual(updated);
    });

    it('should update multiple fields at once', async () => {
      const updated = {
        ...existingComic,
        title: 'New Title',
        status: ComicStatus.COMPLETED,
        coverUrl: null,
      };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', {
        title: 'New Title',
        status: ComicStatus.COMPLETED,
        coverUrl: null,
      }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          
          title: 'New Title',
          status: ComicStatus.COMPLETED,
          coverUrl: null,
        },
      });
      expect(result).toEqual(updated);
    });

    it('should not send omitted fields to prisma update', async () => {
      prisma.comic.update.mockResolvedValue(existingComic);

      await service.update('uuid-1', { title: 'New Title' }, 'user-1');

      const callData = prisma.comic.update.mock.calls[0][0].data;
      expect(Object.keys(callData)).toEqual(['title']);
    });

    it('should throw NotFoundException for nonexistent id', async () => {
      prisma.comic.findFirst.mockResolvedValue(null);

      try {
        await service.update('nonexistent', { title: 'Test' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }
    });

    it('should throw BadRequestException when title is empty', async () => {
      try {
        await service.update('uuid-1', { title: '' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when title is only whitespace', async () => {
      try {
        await service.update('uuid-1', { title: '   ' }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when alternativeTitles is not an array', async () => {
      try {
        await service.update('uuid-1', {
          alternativeTitles: 'not-an-array' as unknown as string[],
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException for invalid type', async () => {
      try {
        await service.update('uuid-1', {
          type: 'INVALID' as ComicType,
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException for invalid status', async () => {
      try {
        await service.update('uuid-1', {
          status: 'INVALID' as ComicStatus,
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should throw BadRequestException when coverUrl is not a string or null', async () => {
      try {
        await service.update('uuid-1', {
          coverUrl: 123 as unknown as string,
        }, 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
      }
    });

    it('should trim title when updating', async () => {
      prisma.comic.update.mockResolvedValue(existingComic);

      await service.update('uuid-1', { title: '  Trimmed  ' }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          title: 'Trimmed' },
      });
    });

    it('should accept empty alternativeTitles array', async () => {
      const updated = { ...existingComic, alternativeTitles: [] };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', {
        alternativeTitles: [],
      }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          alternativeTitles: [] },
      });
      expect(result).toEqual(updated);
    });

    it('should update only rating', async () => {
      const updated = { ...existingComic, rating: 3 };
      prisma.comic.update.mockResolvedValue(updated);

      const result = await service.update('uuid-1', { rating: 3 }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          rating: 3 },
      });
      expect(result).toEqual(updated);
    });

    it('should clear rating with null', async () => {
      prisma.comic.update.mockResolvedValue({ ...existingComic, rating: null });

      await service.update('uuid-1', { rating: null }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          rating: null },
      });
    });

    it('should not send rating when omitted', async () => {
      prisma.comic.update.mockResolvedValue(existingComic);

      await service.update('uuid-1', { title: 'One Piece' }, 'user-1');

      expect(prisma.comic.update).toHaveBeenCalledWith({
        where: { id: 'uuid-1' },
        data: {
          title: 'One Piece' },
      });
    });

    it('should throw BadRequestException for rating outside 1-5', async () => {
      await expect(
        service.update('uuid-1', { rating: 6 }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.update('uuid-1', { rating: 0 }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.update('uuid-1', { rating: 2.5 }, 'user-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('should delete an existing comic', async () => {
      prisma.comic.deleteMany.mockResolvedValue({ count: 1 });

      await service.remove('uuid-1', 'user-1');

      expect(prisma.comic.deleteMany).toHaveBeenCalledWith({
        where: { id: 'uuid-1', userId: 'user-1' },
      });
    });

    it('should throw NotFoundException when comic does not exist', async () => {
      prisma.comic.deleteMany.mockResolvedValue({ count: 0 });

      try {
        await service.remove('nonexistent-id', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(NotFoundException);
      }

      expect(prisma.comic.deleteMany).toHaveBeenCalledWith({
        where: { id: 'nonexistent-id', userId: 'user-1' },
      });
    });

    it('should not call delete when id is nonexistent', async () => {
      prisma.comic.deleteMany.mockResolvedValue({ count: 0 });

      try {
        await service.remove('nonexistent-id', 'user-1');
      } catch {
        // expected
      }

      expect(prisma.comic.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.comic.deleteMany).toHaveBeenCalledWith({
        where: { id: 'nonexistent-id', userId: 'user-1' },
      });
    });

    it('should rethrow non-P2025 errors from Prisma', async () => {
      const dbError = Object.assign(new Error('Connection refused'), {
        code: 'P1001',
        clientVersion: '7.0.0',
      });
      prisma.comic.deleteMany.mockRejectedValue(dbError);

      try {
        await service.remove('uuid-1', 'user-1');
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Connection refused');
      }
    });
  });
});
