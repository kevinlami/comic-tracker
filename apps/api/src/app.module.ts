import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { AuthGuard } from './auth/auth.guard.js';
import { ComicsModule } from './comics/comics.module.js';
import { SitesModule } from './sites/sites.module.js';
import { ComicSitesModule } from './comic-sites/comic-sites.module.js';
import { ReadingProgressModule } from './reading-progress/reading-progress.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    AuthModule,
    PrismaModule,
    ComicsModule,
    SitesModule,
    ComicSitesModule,
    ReadingProgressModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Guard global: todo endpoint exige token, salvo @Public().
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}