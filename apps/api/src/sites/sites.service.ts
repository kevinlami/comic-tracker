import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateSiteDto } from './dto/create-site.dto.js';
import { UpdateSiteDto } from './dto/update-site.dto.js';

@Injectable()
export class SitesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateSiteDto, userId: string) {
    if (!dto || typeof dto.name !== 'string' || dto.name.trim().length === 0) {
      throw new BadRequestException('name is required and must not be empty');
    }

    if (
      typeof dto.baseUrl !== 'string' ||
      dto.baseUrl.trim().length === 0
    ) {
      throw new BadRequestException(
        'baseUrl is required and must not be empty',
      );
    }

    if (dto.isActive !== undefined && typeof dto.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }

    try {
      return await this.prisma.site.create({
        data: {
          name: dto.name.trim(),
          baseUrl: dto.baseUrl.trim(),
          isActive: dto.isActive,
          userId,
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as { code: string }).code === 'P2002'
      ) {
        throw new ConflictException(`A site with name "${dto.name.trim()}" already exists`);
      }
      throw error;
    }
  }

  async findAll(userId: string) {
    return this.prisma.site.findMany({
      where: { userId },
      orderBy: {
        name: 'asc',
      },
    });
  }

  async findOne(id: string, userId: string) {
    const site = await this.prisma.site.findFirst({ where: { id, userId } });

    if (!site) {
      throw new NotFoundException(`Site with id "${id}" not found`);
    }

    return site;
  }

  async update(id: string, dto: UpdateSiteDto, userId: string) {
    await this.findOne(id, userId);

    if (dto.name !== undefined) {
      if (typeof dto.name !== 'string' || dto.name.trim().length === 0) {
        throw new BadRequestException('name must be a non-empty string');
      }
    }

    if (dto.baseUrl !== undefined) {
      if (typeof dto.baseUrl !== 'string' || dto.baseUrl.trim().length === 0) {
        throw new BadRequestException('baseUrl must be a non-empty string');
      }
    }

    if (dto.isActive !== undefined && typeof dto.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }

    const data: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      data.name = dto.name.trim();
    }
    if (dto.baseUrl !== undefined) {
      data.baseUrl = dto.baseUrl.trim();
    }
    if (dto.isActive !== undefined) {
      data.isActive = dto.isActive;
    }

    try {
      return await this.prisma.site.update({
        where: { id },
        data,
      });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as { code: string }).code === 'P2002'
      ) {
        throw new ConflictException(
          `A site with name "${dto.name?.trim()}" already exists`,
        );
      }
      throw error;
    }
  }

  async remove(id: string, userId: string) {
    const deleted = await this.prisma.site.deleteMany({
      where: { id, userId },
    });

    if (deleted.count === 0) {
      throw new NotFoundException(`Site with id "${id}" not found`);
    }
  }
}
