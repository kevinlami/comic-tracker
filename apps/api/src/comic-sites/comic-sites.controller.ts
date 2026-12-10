import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ComicSitesService } from './comic-sites.service.js';
import { CreateComicSiteDto } from './dto/create-comic-site.dto.js';
import { UpdateComicSiteDto } from './dto/update-comic-site.dto.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { RequestUser } from '../auth/request-user.js';

@Controller('comic-sites')
export class ComicSitesController {
  constructor(private readonly comicSitesService: ComicSitesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateComicSiteDto, @CurrentUser() user: RequestUser) {
    return this.comicSitesService.create(dto, user.id);
  }

  @Get()
  findAll(@Query('siteId') siteId: string | undefined, @CurrentUser() user: RequestUser) {
    return this.comicSitesService.findAll(siteId, user.id);
  }

  /** Identifica obra e capítulo pela URL da página de leitura (extensão). */
  @Get('match')
  match(@Query('url') url: string | undefined, @CurrentUser() user: RequestUser) {
    return this.comicSitesService.matchByUrl(url, user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comicSitesService.findOne(id, user.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateComicSiteDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.comicSitesService.update(id, dto, user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comicSitesService.remove(id, user.id);
  }
}
