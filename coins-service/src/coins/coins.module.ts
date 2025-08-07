import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { CoinService } from './coins.service';
import { CoinsController } from './coins.controller';
import { PrismaService } from 'llt-migrations';

@Module({
  controllers: [CoinsController],
  imports: [HttpModule],
  providers: [CoinService, PrismaService],
})
export class CoinModule {}
