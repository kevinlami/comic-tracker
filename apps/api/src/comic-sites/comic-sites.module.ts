import { Module } from '@nestjs/common';
import { ComicSitesService } from './comic-sites.service.js';
import { ComicSitesController } from './comic-sites.controller.js';

@Module({
  providers: [ComicSitesService],
  controllers: [ComicSitesController],
})
export class ComicSitesModule {}
