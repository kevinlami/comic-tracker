import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateComicSiteDto } from './dto/create-comic-site.dto.js';
import { UpdateComicSiteDto } from './dto/update-comic-site.dto.js';
import { Prisma } from '../generated/client.js';
import {
  extractChapterNumber,
  findComicSiteForUrl,
  normalizeHost,
  parseHttpUrl,
} from './comic-url-match.js';

@Injectable()
export class ComicSitesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateComicSiteDto, userId: string) {
    if (!dto || typeof dto.comicId !== 'string' || dto.comicId.trim().length === 0) {
      throw new BadRequestException('comicId is required and must not be empty');
    }

    if (typeof dto.siteId !== 'string' || dto.siteId.trim().length === 0) {
      throw new BadRequestException('siteId is required and must not be empty');
    }

    if (typeof dto.url !== 'string' || dto.url.trim().length === 0) {
      throw new BadRequestException('url is required and must not be empty');
    }

    const comic = await this.prisma.comic.findFirst({
      where: { id: dto.comicId, userId },
    });
    if (!comic) {
      throw new NotFoundException(`Comic with id "${dto.comicId}" not found`);
    }

    const site = await this.prisma.site.findFirst({
      where: { id: dto.siteId, userId },
    });
    if (!site) {
      throw new NotFoundException(`Site with id "${dto.siteId}" not found`);
    }

    try {
      return await this.prisma.comicSite.create({
        data: {
          comicId: dto.comicId,
          siteId: dto.siteId,
          url: dto.url.trim(),
        },
        include: {
          comic: true,
          site: true,
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as { code: string }).code === 'P2002'
      ) {
        throw new ConflictException(
          `A ComicSite with comicId "${dto.comicId}" and siteId "${dto.siteId}" already exists`,
        );
      }
      throw error;
    }
  }

  /**
   * Lista os vínculos, com filtro opcional por site (`?siteId=`).
   *
   * O quadrinho volta com o progresso de leitura aninhado — é o que a
   * tela de detalhe do site exibe (status, capítulo e "lido há X").
   * Com `siteId`, a existência do site é validada antes (404).
   */
  async findAll(siteId: string | undefined, userId: string) {
    let filter: Prisma.ComicSiteWhereInput = { comic: { userId } };

    if (siteId !== undefined) {
      if (typeof siteId !== 'string' || siteId.trim().length === 0) {
        throw new BadRequestException('siteId must be a non-empty string');
      }

      const normalizedSiteId = siteId.trim();
      const site = await this.prisma.site.findFirst({
        where: { id: normalizedSiteId, userId },
      });
      if (!site) {
        throw new NotFoundException(
          `Site with id "${normalizedSiteId}" not found`,
        );
      }

      filter = { ...filter, siteId: normalizedSiteId };
    }

    return this.prisma.comicSite.findMany({
      where: filter,
      include: {
        comic: { include: { readingProgress: true } },
        site: true,
      },
    });
  }

  /**
   * Identifica, pela URL de uma página de leitura, o vínculo (obra + site)
   * a que ela pertence e o número do capítulo — usado pela extensão do
   * navegador (decisão `docs/decisions/0006`). Nenhum site é acessado: é
   * só heurística sobre a URL e os vínculos já cadastrados.
   *
   * - `comicSite`: vínculo encontrado (com obra e progresso) ou `null`;
   * - `site`: site cadastrado do mesmo domínio (o do vínculo, se houver),
   *   para cadastrar uma obra nova já no site certo;
   * - `chapterNumber`: capítulo extraído da URL ou `null` quando ela não o
   *   deixa claro.
   */
  async matchByUrl(rawUrl: string | undefined, userId: string) {
    if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
      throw new BadRequestException('url is required and must not be empty');
    }

    const tabUrl = parseHttpUrl(rawUrl);
    if (!tabUrl) {
      throw new BadRequestException('url must be a valid http(s) URL');
    }

    const comicSites = await this.prisma.comicSite.findMany({
      where: { comic: { userId } },
      include: {
        comic: { include: { readingProgress: true } },
        site: true,
      },
    });
    const comicSite = findComicSiteForUrl(tabUrl, comicSites);

    const site = comicSite?.site ?? (await this.findSiteByHost(tabUrl, userId));

    return {
      url: tabUrl.toString(),
      chapterNumber: extractChapterNumber(tabUrl),
      site,
      comicSite,
    };
  }

  /** Site do usuário com o mesmo domínio da URL (ativos primeiro). */
  private async findSiteByHost(url: URL, userId: string) {
    const host = normalizeHost(url.hostname);
    const sites = await this.prisma.site.findMany({
      where: { userId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return (
      sites.find((site) => {
        const baseUrl = parseHttpUrl(site.baseUrl);
        return baseUrl !== null && normalizeHost(baseUrl.hostname) === host;
      }) ?? null
    );
  }

  async findOne(id: string, userId: string) {
    const comicSite = await this.prisma.comicSite.findFirst({
      where: { id, comic: { userId } },
      include: {
        comic: true,
        site: true,
      },
    });

    if (!comicSite) {
      throw new NotFoundException(`ComicSite with id "${id}" not found`);
    }

    return comicSite;
  }

  async update(id: string, dto: UpdateComicSiteDto, userId: string) {
    await this.findOne(id, userId);

    if (dto.comicId !== undefined) {
      if (typeof dto.comicId !== 'string' || dto.comicId.trim().length === 0) {
        throw new BadRequestException('comicId must be a non-empty string');
      }
      const comic = await this.prisma.comic.findFirst({
        where: { id: dto.comicId, userId },
      });
      if (!comic) {
        throw new NotFoundException(`Comic with id "${dto.comicId}" not found`);
      }
    }

    if (dto.siteId !== undefined) {
      if (typeof dto.siteId !== 'string' || dto.siteId.trim().length === 0) {
        throw new BadRequestException('siteId must be a non-empty string');
      }
      const site = await this.prisma.site.findFirst({
        where: { id: dto.siteId, userId },
      });
      if (!site) {
        throw new NotFoundException(`Site with id "${dto.siteId}" not found`);
      }
    }

    if (dto.url !== undefined) {
      if (typeof dto.url !== 'string' || dto.url.trim().length === 0) {
        throw new BadRequestException('url must be a non-empty string');
      }
    }

    const data: Record<string, unknown> = {};

    if (dto.comicId !== undefined) {
      data.comicId = dto.comicId;
    }
    if (dto.siteId !== undefined) {
      data.siteId = dto.siteId;
    }
    if (dto.url !== undefined) {
      data.url = dto.url.trim();
    }

    try {
      return await this.prisma.comicSite.update({
        where: { id },
        data,
        include: {
          comic: true,
          site: true,
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Error &&
        'code' in error &&
        (error as { code: string }).code === 'P2002'
      ) {
        throw new ConflictException(
          `A ComicSite with the given comicId and siteId already exists`,
        );
      }
      throw error;
    }
  }

  async remove(id: string, userId: string) {
    const deleted = await this.prisma.comicSite.deleteMany({
      where: { id, comic: { userId } },
    });

    if (deleted.count === 0) {
      throw new NotFoundException(`ComicSite with id "${id}" not found`);
    }
  }
}
