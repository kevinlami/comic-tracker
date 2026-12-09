import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ComicsService } from './comics.service.js';
import { CreateComicDto } from './dto/create-comic.dto.js';
import { UpdateComicDto } from './dto/update-comic.dto.js';
import { ListComicsQueryDto } from './dto/list-comics.query.dto.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { RequestUser } from '../auth/request-user.js';

@Controller('comics')
export class ComicsController {
  constructor(private readonly comicsService: ComicsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateComicDto, @CurrentUser() user: RequestUser) {
    return this.comicsService.create(dto, user.id);
  }

  @Get()
  findAll(@Query() query: ListComicsQueryDto, @CurrentUser() user: RequestUser) {
    return this.comicsService.findAll(query, user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comicsService.findOne(id, user.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateComicDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.comicsService.update(id, dto, user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.comicsService.remove(id, user.id);
  }
}
