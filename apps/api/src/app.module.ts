import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { AuthGuard } from './auth/auth.guard';
import { ComicsModule } from './comics/comics.module';
import { SitesModule } from './sites/sites.module';
import { ComicSitesModule } from './comic-sites/comic-sites.module';
import { ReadingProgressModule } from './reading-progress/reading-progress.module';
import { PrismaModule } from './prisma/prisma.module';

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