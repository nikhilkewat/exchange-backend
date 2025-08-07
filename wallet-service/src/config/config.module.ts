import { Module } from '@nestjs/common';
import { ConfigService } from './config.service';
import { PrismaService } from 'llt-migrations';

@Module({
  providers: [ConfigService, PrismaService],
  exports: [ConfigService],
})
export class ConfigModule {}
