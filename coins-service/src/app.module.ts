import { Module } from '@nestjs/common';
import { CoinModule } from './coins/coins.module';

@Module({
  imports: [CoinModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
