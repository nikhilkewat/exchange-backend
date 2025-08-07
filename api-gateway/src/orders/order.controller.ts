import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { CandleStick, CandelStickOHLC, Order, UserOrders } from './orderDTO';
import { JwtAuthGuard } from 'src/auth/jwt/jwt.guard';
import { Roles } from 'src/decorators/roles.decorators';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { lastValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';

@Controller('orders')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly grpcClients: GrpcClientsService,
    private readonly configService: ConfigService,
  ) {}

  @Get('getOrderDetails/:orderId')
  async getOrderDetails(@Param('orderId') orderId) {
    return this.orderService.getorderById(orderId);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('user')
  async getOrders(@Body() payload: UserOrders) {
    const { userId, market } = payload;
    const existingUserId = userId;
    return this.orderService.getOrders(existingUserId, market);
  }

  // @UseGuards(JwtAuthGuard)
  // @Roles('ADMIN', 'USER')
  @Post('orderBook')
  async getOrderBook(
    @Body('market') market: string,
    @Body('orderType') orderType: string,
  ) {
    return this.orderService.getOrderBook(market, orderType);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post()
  async placeOrder(@Body() order: Order, @Req() req) {
    order.userId = req.user.sub;

    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('ORDER_EVENTS') || '',
        message: 'true',
      }),
    );

    //  console.log('marketLastTransaction', marketLastTransaction);
    return this.orderService.placeOrder(order);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Delete(':orderId')
  async cancelOrder(@Param('orderId') orderId: string) {
    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('ORDER_EVENTS') || '',
        message: 'true',
      }),
    );
    return this.orderService.cancelOrder(orderId);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get('bestBid')
  async getBestBid(@Body('market') market: string) {
    return this.orderService.getBestBid(market);
  }
  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get('bestAsk')
  async getBestAsk(@Body('market') market: string) {
    return this.orderService.getBestAsk(market);
  }

  // @UseGuards(JwtAuthGuard)
  // @Roles('ADMIN', 'USER')
  // @Post('candleSticks/stats')
  // async getCandleSticks(@Body() payload: CandleStick) {
  //   // console.log('PAYLOAD', payload);
  //   const candles: any = await this.orderService.getCandelSticks(payload);
  //   // console.log(candles)
  //   let csticks = await candles.candlesticks.map((x) => ({
  //     ...x,
  //     datetime: x.timestamp,
  //     timestamp: Math.floor(new Date(x.timestamp).getTime() / 1000),
  //   }));
  //   csticks = csticks.sort((a, b) => a.timestamp - b.timestamp);
  //   return {
  //     ...candles,
  //     candlesticks: csticks,
  //   };
  // }

  // @Post('newQuerycandelSticks/stats')
  // async getNewCandelSticks(@Body() payload: CandelStick) {
  //   // console.log('PAYLOAD', payload);
  //   const candles: any = await this.orderService.getNewCandelSticks(payload);
  //   // console.log(candles)
  //   let csticks = await candles.candlesticks.map((x) => ({
  //     ...x,
  //     datetime: x.timestamp,
  //     timestamp: Math.floor(new Date(x.timestamp).getTime() / 1000),
  //   }));
  //   csticks = csticks.sort((a, b) => a.timestamp - b.timestamp);
  //   return {
  //     ...candles,
  //     candlesticks: csticks,
  //   };
  // }

  // @Post('mockcandelSticks/stats')
  // async getMockCandelSticks(@Body() payload: CandelStickOHLC) {
  //   return this.orderService.getOHLC({ ...payload });
  // }

  @Get('geLatestMarketOrder')
  async geLatestMarketOrder(@Body('market') market) {
    return this.orderService.getMarketLastTrade(market);
  }

  @Post('getMarketLastTrades')
  async getMarketTrades(
    @Body() payload: { market: string; startTime: string; endTime: string },
  ) {
    return this.orderService.getMarketTrades(payload);
  }

  @Post('candelStickController')
  async niksCandle(@Body() payload: CandleStick) {
    return {
      candlesticks: await this.orderService.getMarketOHLCV(
        payload.market,
        payload.startTime,
        payload.endTime,
        payload.interval,
      ),
    } as any;
  }
  // @Post('candelStickV2')
  // async getCandelStickVersion(@Body() payload: CandelStick) {
  //   return {
  //     candlesticks: await this.orderService.getMarketOHLCV(
  //       payload.market,
  //       payload.startTime,
  //       payload.endTime,
  //       payload.interval,
  //     ),
  //   };
  // }
}
