import { Test, TestingModule } from '@nestjs/testing';
import { ComicsController } from './comics.controller.js';
import { ComicsService } from './comics.service.js';
import { CreateComicDto } from './dto/create-comic.dto.js';

const USER = { id: 'user-1', email: 'user@example.com', name: null, avatar: null };

describe('ComicsController', () => {
  let controller: ComicsController;
  let service: {
    create: jest.Mock;
    findAll: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ComicsController],
      providers: [
        { provide: ComicsService, useValue: service },
      ],
    }).compile();

    controller = module.get<ComicsController>(ComicsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create a comic and return it', async () => {
      const dto: CreateComicDto = { title: 'One Piece' };
      const expected = {
        id: 'uuid-1',
        title: 'One Piece',
        alternativeTitles: [],
        type: 'MANGA',
        status: 'UNKNOWN',
        coverUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      service.create.mockResolvedValue(expected);

      const result = await controller.create(dto, USER);

      expect(service.create).toHaveBeenCalledWith(dto, 'user-1');
      expect(result).toEqual(expected);
    });

    it('should pass full dto to service', async () => {
      const dto: CreateComicDto = {
        title: 'Solo Leveling',
        alternativeTitles: ['나 혼자만 레벨업'],
        type: 'MANHWA',
        status: 'COMPLETED',
        coverUrl: 'https://example.com/cover.jpg',
      };

      service.create.mockResolvedValue({
        id: 'uuid-2',
        title: dto.title,
        alternativeTitles: dto.alternativeTitles,
        type: dto.type,
        status: dto.status,
        coverUrl: dto.coverUrl,
      });

      await controller.create(dto, USER);

      expect(service.create).toHaveBeenCalledWith(dto, 'user-1');
    });
  });

  describe('findAll', () => {
    it('should return all comics', async () => {
      const comics = [
        { id: '1', title: 'Berserk' },
        { id: '2', title: 'One Piece' },
      ];
      service.findAll.mockResolvedValue(comics);

      const result = await controller.findAll({}, USER);

      expect(service.findAll).toHaveBeenCalledWith({}, 'user-1');
      expect(result).toEqual(comics);
    });

    it('should forward query filters to the service', async () => {
      service.findAll.mockResolvedValue([]);

      const result = await controller.findAll({
        search: 'one',
        status: 'READING',
        order: 'recent',
      }, USER);

      expect(service.findAll).toHaveBeenCalledWith({
        search: 'one',
        status: 'READING',
        order: 'recent',
      }, 'user-1');
      expect(result).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('should return a comic when found', async () => {
      const comic = {
        id: 'uuid-1',
        title: 'One Piece',
        alternativeTitles: [],
        type: 'MANGA',
        status: 'ONGOING',
        coverUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      service.findOne.mockResolvedValue(comic);

      const result = await controller.findOne('uuid-1', USER);

      expect(service.findOne).toHaveBeenCalledWith('uuid-1', 'user-1');
      expect(result).toEqual(comic);
    });

    it('should propagate NotFoundException from service', async () => {
      service.findOne.mockRejectedValue(new Error('Not found'));

      await expect(controller.findOne('nonexistent', USER)).rejects.toThrow('Not found');
    });
  });

  describe('update', () => {
    it('should update a comic and return it', async () => {
      const dto = { title: 'New Title' };
      const updated = {
        id: 'uuid-1',
        title: 'New Title',
        alternativeTitles: [],
        type: 'MANGA',
        status: 'ONGOING',
        coverUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      service.update.mockResolvedValue(updated);

      const result = await controller.update('uuid-1', dto, USER);

      expect(service.update).toHaveBeenCalledWith('uuid-1', dto, 'user-1');
      expect(result).toEqual(updated);
    });

    it('should propagate NotFoundException from service', async () => {
      service.update.mockRejectedValue(new Error('Not found'));

      await expect(
        controller.update('nonexistent', { title: 'Test' }, USER),
      ).rejects.toThrow('Not found');
    });

    it('should propagate BadRequestException from service', async () => {
      service.update.mockRejectedValue(new Error('Bad request'));

      await expect(
        controller.update('uuid-1', { title: '' }, USER),
      ).rejects.toThrow('Bad request');
    });
  });

  describe('remove', () => {
    it('should delete a comic and return void', async () => {
      service.remove.mockResolvedValue(undefined);

      const result = await controller.remove('uuid-1', USER);

      expect(service.remove).toHaveBeenCalledWith('uuid-1', 'user-1');
      expect(result).toBeUndefined();
    });

    it('should call service with correct id', async () => {
      service.remove.mockResolvedValue(undefined);

      await controller.remove('my-comic-id', USER);

      expect(service.remove).toHaveBeenCalledWith('my-comic-id', 'user-1');
    });

    it('should propagate NotFoundException from service', async () => {
      service.remove.mockRejectedValue(new Error('Not found'));

      await expect(controller.remove('nonexistent', USER)).rejects.toThrow('Not found');
    });
  });
});
