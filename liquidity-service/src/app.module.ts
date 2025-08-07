import { Module } from '@nestjs/common';
import { LiquidityController } from './liquidity/liquidity.controller';
import { LiquidityService } from './liquidity/liquidity.service';

@Module({
  imports: [],
  controllers: [LiquidityController],
  providers: [LiquidityService],
})
export class AppModule {}
