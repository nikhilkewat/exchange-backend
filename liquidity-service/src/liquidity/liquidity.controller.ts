import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { LiquidityService } from './liquidity.service';

@Controller()
export class LiquidityController {
  constructor(private readonly service: LiquidityService) {}

  @GrpcMethod('LiquidityService', 'PlaceOrder')
  placeOrder(data: any) {
    return this.service.placeOrder(data);
  }

  @GrpcMethod('LiquidityService', 'GetOrderBook')
  getOrderBook(data: { pair: string }) {
    return this.service.getOrderBook(data.pair);
  }
}
