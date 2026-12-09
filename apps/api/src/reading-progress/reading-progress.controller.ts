import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ReadingProgressService } from './reading-progress.service.js';
import { CreateReadingProgressDto } from './dto/create-reading-progress.dto.js';
import { UpdateReadingProgressDto } from './dto/update-reading-progress.dto.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { RequestUser } from '../auth/request-user.js';

@Controller('reading-progress')
export class ReadingProgressController {
  constructor(private readonly readingProgressService: ReadingProgressService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateReadingProgressDto, @CurrentUser() user: RequestUser) {
    return this.readingProgressService.create(dto, user.id);
  }

  @Get()
  findAll(@Query('status') status: string | undefined, @CurrentUser() user: RequestUser) {
    return this.readingProgressService.findAll(status, user.id);
  }

  @Get(':comicId')
  findOne(@Param('comicId') comicId: string, @CurrentUser() user: RequestUser) {
    return this.readingProgressService.findOneByComicId(comicId, user.id);
  }

  /**
   * Cria ou atualiza o progresso do quadrinho.
   * Operação idempotente usada para registrar a última leitura.
   */
  @Put(':comicId')
  upsert(
    @Param('comicId') comicId: string,
    @Body() dto: UpdateReadingProgressDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.readingProgressService.upsert(comicId, dto, user.id);
  }

  @Patch(':comicId')
  update(
    @Param('comicId') comicId: string,
    @Body() dto: UpdateReadingProgressDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.readingProgressService.update(comicId, dto, user.id);
  }

  @Delete(':comicId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('comicId') comicId: string, @CurrentUser() user: RequestUser) {
    return this.readingProgressService.remove(comicId, user.id);
  }
}
