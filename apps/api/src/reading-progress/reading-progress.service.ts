import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReadingProgressDto } from './dto/create-reading-progress.dto.js';
import { UpdateReadingProgressDto } from './dto/update-reading-progress.dto.js';
import { ReadingStatus } from '../generated/enums.js';
import { Prisma } from '../generated/client.js';
import { validateReadingStatus } from '../common/reading-status.js';

const CHAPTER_NUMBER_REGEX = /^-?\d+(\.\d{1,3})?$/;

const PROGRESS_INCLUDE = {
  comic: true,
  comicSite: { include: { site: true } },
};

type ProgressFields = {
  currentChapterNumber?: string | null;
  currentChapterUrl?: string | null;
  comicSiteId?: string | null;
  status?: string;
  lastReadAt?: string | null;
};

/**
 * Destino da URL do capítulo: a URL pertence ao vínculo (`ComicSite`), não ao
 * progresso — cada site guarda a última URL lida nele.
 */
type ChapterUrlTarget = {
  comicSiteId: string;
  currentChapterUrl: string | null;
};

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

@Injectable()
export class ReadingProgressService {
  constructor(private readonly prisma: PrismaService) {}

  private validateChapterNumber(value: unknown): void {
    if (value === undefined || value === null) {
      return;
    }
    if (typeof value !== 'string') {
      throw new BadRequestException('currentChapterNumber must be a string or null');
    }
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      throw new BadRequestException('currentChapterNumber must not be empty');
    }
    if (!CHAPTER_NUMBER_REGEX.test(trimmed)) {
      throw new BadRequestException(
        'currentChapterNumber must be a valid decimal with at most 3 decimal places',
      );
    }
  }

  private validateChapterUrl(value: unknown): void {
    if (value === undefined || value === null) {
      return;
    }
    if (typeof value !== 'string') {
      throw new BadRequestException('currentChapterUrl must be a string or null');
    }
    if (value.trim().length === 0) {
      throw new BadRequestException('currentChapterUrl must not be empty');
    }
  }

  private validateComicSiteId(value: unknown): void {
    if (value === undefined || value === null) {
      return;
    }
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('comicSiteId must be a non-empty string or null');
    }
  }

  private validateLastReadAt(value: unknown): void {
    if (value === undefined || value === null) {
      return;
    }
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException('lastReadAt must be a non-empty ISO 8601 string or null');
    }
    if (Number.isNaN(new Date(value.trim()).getTime())) {
      throw new BadRequestException('lastReadAt must be a valid ISO 8601 date');
    }
  }

  /** Data informada (ISO) convertida, ou `null` quando limpa. */
  private parseLastReadAt(value: string | null | undefined): Date | null | undefined {
    if (value === undefined || value === null) {
      return value;
    }
    return new Date(value.trim());
  }

  private validateChapterFields(dto: ProgressFields): void {
    this.validateChapterNumber(dto.currentChapterNumber);
    this.validateChapterUrl(dto.currentChapterUrl);
    this.validateComicSiteId(dto.comicSiteId);
    this.validateLastReadAt(dto.lastReadAt);
  }

  private async assertComicSiteBelongsToComic(
    comicSiteId: string,
    comicId: string,
    userId: string,
  ): Promise<void> {
    const comicSite = await this.prisma.comicSite.findFirst({
      where: { id: comicSiteId, comic: { userId } },
    });
    if (!comicSite) {
      throw new NotFoundException(`ComicSite with id "${comicSiteId}" not found`);
    }
    if (comicSite.comicId !== comicId) {
      throw new BadRequestException(
        `ComicSite with id "${comicSiteId}" does not belong to Comic "${comicId}"`,
      );
    }
  }

  /** URL aparada — ou `null`/`undefined` quando limpa/ausente no PATCH. */
  private normalizeChapterUrl(dto: ProgressFields): string | null | undefined {
    const value = dto.currentChapterUrl;
    if (value === undefined || value === null) {
      return value;
    }
    return value.trim();
  }

  /**
   * Resolve o vínculo que recebe a URL do capítulo.
   *
   * O destino é o `comicSiteId` enviado ou — quando o PATCH não envia o site —
   * o site já apontado pelo progresso. Sem vínculo não há onde gravar: informar
   * uma URL nesse caso é erro; limpar (`null`) é ignorado, pois não existe
   * vínculo alvo.
   */
  private resolveChapterUrlTarget(
    url: string | null | undefined,
    dtoSiteId: string | null | undefined,
    currentSiteId: string | null | undefined,
  ): ChapterUrlTarget | null {
    if (url === undefined) {
      return null;
    }

    const targetSiteId =
      dtoSiteId !== undefined ? dtoSiteId : (currentSiteId ?? null);

    if (url === null) {
      return targetSiteId === null
        ? null
        : { comicSiteId: targetSiteId, currentChapterUrl: null };
    }

    if (targetSiteId === null) {
      throw new BadRequestException(
        'comicSiteId is required to save currentChapterUrl',
      );
    }

    return { comicSiteId: targetSiteId, currentChapterUrl: url };
  }

  /**
   * Grava a URL do capítulo no vínculo de destino.
   */
  private async saveChapterUrl(
    client: Pick<PrismaService, 'comicSite'>,
    target: ChapterUrlTarget,
  ): Promise<void> {
    await client.comicSite.update({
      where: { id: target.comicSiteId },
      data: { currentChapterUrl: target.currentChapterUrl },
    });
  }

  /**
   * Executa a operação de progresso e, quando houver URL a gravar, a escrita no
   * vínculo na mesma transação — progresso e `ComicSite` não divergem.
   */
  private async persistProgress<T>(
    target: ChapterUrlTarget | null,
    operation: (client: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (target === null) {
      return operation(this.prisma);
    }

    return this.prisma.$transaction(async (tx) => {
      await this.saveChapterUrl(tx, target);
      return operation(tx);
    });
  }

  /**
   * Site atual do progresso: destino da URL quando o PATCH não envia
   * `comicSiteId`. Escopado ao usuário: o quadrinho pertence ao dono.
   */
  private async resolveCurrentComicSiteId(
    comicId: string,
    userId: string,
  ): Promise<string | null> {
    const progress = await this.prisma.readingProgress.findFirst({
      where: { comicId, comic: { userId } },
      select: { comicSiteId: true },
    });
    return progress?.comicSiteId ?? null;
  }

  /**
   * Monta os dados de criação: valores aparados e `lastReadAt` derivado
   * de existir informação de capítulo.
   *
   * A URL do capítulo não é gravada aqui: ela fica no vínculo (`ComicSite`).
   */
  private buildCreateData(comicId: string, dto: ProgressFields) {
    const currentChapterNumber =
      typeof dto.currentChapterNumber === 'string'
        ? dto.currentChapterNumber.trim()
        : dto.currentChapterNumber;
    const currentChapterUrl =
      typeof dto.currentChapterUrl === 'string'
        ? dto.currentChapterUrl.trim()
        : dto.currentChapterUrl;
    const hasChapterInfo = currentChapterNumber != null || currentChapterUrl != null;

    return {
      comicId,
      currentChapterNumber,
      comicSiteId: dto.comicSiteId,
      status: dto.status as ReadingStatus | undefined,
      // Data explícita (importação com histórico) vence a data de agora.
      lastReadAt:
        dto.lastReadAt !== undefined
          ? this.parseLastReadAt(dto.lastReadAt) ?? null
          : hasChapterInfo
            ? new Date()
            : null,
    };
  }

  /**
   * Monta os dados de atualização apenas com os campos enviados (PATCH),
   * aplicando as regras de `lastReadAt`.
   *
   * `currentChapterUrl` não entra nos dados do progresso — é gravada no
   * vínculo —, mas continua contando como informação de capítulo.
   */
  private buildUpdateData(dto: ProgressFields): Record<string, unknown> {
    const data: Record<string, unknown> = {};

    if (dto.currentChapterNumber !== undefined) {
      data.currentChapterNumber =
        typeof dto.currentChapterNumber === 'string'
          ? dto.currentChapterNumber.trim()
          : dto.currentChapterNumber;
    }
    if (dto.comicSiteId !== undefined) {
      data.comicSiteId = dto.comicSiteId;
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }

    const chapterTouched =
      dto.currentChapterNumber !== undefined || dto.currentChapterUrl !== undefined;
    if (chapterTouched) {
      const bothCleared =
        dto.currentChapterNumber === null && dto.currentChapterUrl === null;
      const anyInformed =
        dto.currentChapterNumber != null || dto.currentChapterUrl != null;

      if (bothCleared) {
        data.lastReadAt = null;
      } else if (anyInformed) {
        data.lastReadAt = new Date();
      }
    }

    // Data explícita (importação com histórico) vence as regras acima.
    if (dto.lastReadAt !== undefined) {
      data.lastReadAt = this.parseLastReadAt(dto.lastReadAt) ?? null;
    }

    return data;
  }

  async create(dto: CreateReadingProgressDto, userId: string) {
    if (!dto || typeof dto.comicId !== 'string' || dto.comicId.trim().length === 0) {
      throw new BadRequestException('comicId is required and must not be empty');
    }

    this.validateChapterFields(dto);
    validateReadingStatus(dto.status);

    const comic = await this.prisma.comic.findFirst({
      where: { id: dto.comicId, userId },
    });
    if (!comic) {
      throw new NotFoundException(`Comic with id "${dto.comicId}" not found`);
    }

    if (dto.comicSiteId !== undefined && dto.comicSiteId !== null) {
      await this.assertComicSiteBelongsToComic(dto.comicSiteId, dto.comicId, userId);
    }

    const urlTarget = this.resolveChapterUrlTarget(
      this.normalizeChapterUrl(dto),
      dto.comicSiteId,
      null,
    );

    try {
      return await this.persistProgress(urlTarget, (client) =>
        client.readingProgress.create({
          data: this.buildCreateData(dto.comicId, dto),
          include: PROGRESS_INCLUDE,
        }),
      );
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `A ReadingProgress already exists for comicId "${dto.comicId}"`,
        );
      }
      throw error;
    }
  }

  /**
   * Lista o progresso ordenado pelas últimas leituras
   * (`lastReadAt` desc, quadrinhos nunca lidos no fim).
   *
   * `status` filtra pelo status de leitura quando informado.
   */
  async findAll(status: string | undefined, userId: string) {
    const normalizedStatus =
      typeof status === 'string' && status.trim().length > 0
        ? status.trim()
        : undefined;

    validateReadingStatus(normalizedStatus);

    return this.prisma.readingProgress.findMany({
      where: {
        comic: { userId },
        ...(normalizedStatus !== undefined
          ? { status: normalizedStatus as ReadingStatus }
          : {}),
      },
      orderBy: { lastReadAt: { sort: 'desc', nulls: 'last' } },
      include: PROGRESS_INCLUDE,
    });
  }

  async findOneByComicId(comicId: string, userId: string) {
    const readingProgress = await this.prisma.readingProgress.findFirst({
      where: { comicId, comic: { userId } },
      include: PROGRESS_INCLUDE,
    });

    if (!readingProgress) {
      throw new NotFoundException(
        `ReadingProgress for comic with id "${comicId}" not found`,
      );
    }

    return readingProgress;
  }

  async update(comicId: string, dto: UpdateReadingProgressDto, userId: string) {
    const existing = await this.findOneByComicId(comicId, userId);

    this.validateChapterFields(dto);
    validateReadingStatus(dto.status);

    if (dto.comicSiteId !== undefined && dto.comicSiteId !== null) {
      await this.assertComicSiteBelongsToComic(dto.comicSiteId, comicId, userId);
    }

    const urlTarget = this.resolveChapterUrlTarget(
      this.normalizeChapterUrl(dto),
      dto.comicSiteId,
      existing.comicSiteId,
    );

    try {
      return await this.persistProgress(urlTarget, (client) =>
        client.readingProgress.update({
          where: { comicId, comic: { userId } },
          data: this.buildUpdateData(dto),
          include: PROGRESS_INCLUDE,
        }),
      );
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `A ReadingProgress already exists for comicId "${comicId}"`,
        );
      }
      throw error;
    }
  }

  /**
   * Cria ou atualiza o progresso em uma única operação atômica
   * (`upsert` do Prisma → `INSERT ... ON CONFLICT` no Postgres).
   *
   * É o ponto de entrada pensado para a futura extensão do navegador:
   * uma única requisição para registrar a última leitura, sem risco de
   * 409 quando duas chamadas chegam ao mesmo tempo.
   */
  async upsert(comicId: string, dto: UpdateReadingProgressDto, userId: string) {
    if (typeof comicId !== 'string' || comicId.trim().length === 0) {
      throw new BadRequestException('comicId is required and must not be empty');
    }

    this.validateChapterFields(dto);
    validateReadingStatus(dto.status);

    const comic = await this.prisma.comic.findFirst({
      where: { id: comicId, userId },
    });
    if (!comic) {
      throw new NotFoundException(`Comic with id "${comicId}" not found`);
    }

    if (dto.comicSiteId !== undefined && dto.comicSiteId !== null) {
      await this.assertComicSiteBelongsToComic(dto.comicSiteId, comicId, userId);
    }

    const urlTarget = this.resolveChapterUrlTarget(
      this.normalizeChapterUrl(dto),
      dto.comicSiteId,
      dto.comicSiteId === undefined && dto.currentChapterUrl !== undefined
        ? await this.resolveCurrentComicSiteId(comicId, userId)
        : null,
    );

    try {
      return await this.persistProgress(urlTarget, (client) =>
        client.readingProgress.upsert({
          where: { comicId, comic: { userId } },
          create: this.buildCreateData(comicId, dto),
          update: this.buildUpdateData(dto),
          include: PROGRESS_INCLUDE,
        }),
      );
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException(
          `A ReadingProgress already exists for comicId "${comicId}"`,
        );
      }
      throw error;
    }
  }

  async remove(comicId: string, userId: string) {
    const deleted = await this.prisma.readingProgress.deleteMany({
      where: { comicId, comic: { userId } },
    });

    if (deleted.count === 0) {
      throw new NotFoundException(
        `ReadingProgress for comic with id "${comicId}" not found`,
      );
    }
  }
}
