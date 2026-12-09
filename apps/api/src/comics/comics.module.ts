import { Module } from '@nestjs/common';
import { ComicsService } from './comics.service.js';
import { ComicsController } from './comics.controller.js';

@Module({
  providers: [ComicsService],
  controllers: [ComicsController]
})
export class ComicsModule {}
