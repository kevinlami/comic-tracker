import { Module } from '@nestjs/common';
import { SitesService } from './sites.service.js';
import { SitesController } from './sites.controller.js';

@Module({
  providers: [SitesService],
  controllers: [SitesController],
})
export class SitesModule {}
