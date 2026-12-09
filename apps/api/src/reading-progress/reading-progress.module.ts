import { Module } from '@nestjs/common';
import { ReadingProgressService } from './reading-progress.service.js';
import { ReadingProgressController } from './reading-progress.controller.js';

@Module({
  providers: [ReadingProgressService],
  controllers: [ReadingProgressController],
})
export class ReadingProgressModule {}
