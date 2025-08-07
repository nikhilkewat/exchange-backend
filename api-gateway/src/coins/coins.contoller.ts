import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CoinService } from './coins.service';
import { Roles } from 'src/decorators/roles.decorators';
import { JwtAuthGuard } from 'src/auth/jwt/jwt.guard';
import { CreateCoinPayload } from '@rk/shared-types';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { lastValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { CoinsList, CreateCoinsPairs } from './coins.dto';

@Controller('coins')
export class CoinsController {
  constructor(
    private readonly coinsService: CoinService,
    private readonly grpcClients: GrpcClientsService,
    private readonly configService: ConfigService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('createPair')
  async createPair(@Body() payload: CreateCoinsPairs) {
    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('COIN_EVENTS') || '',
        message: 'true',
      }),
    );

    return this.coinsService.createPair(payload);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('createCoin')
  async createCoins(@Body() payload: CreateCoinPayload) {
    const socketClient = this.grpcClients.getSocketClient();

    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('COIN_EVENTS') || '',
        message: 'true',
      }),
    );
    return this.coinsService.createCoins(payload);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('syncCoinDetails')
  syncCoinDetails(@Body('sync') sync) {
    return this.coinsService.syncCoinDetails(sync);
  }

  // @UseGuards(JwtAuthGuard)
  // @Roles('ADMIN', 'USER')
  @Get('coinSupport')
  async getCoinSupport() {
    return this.coinsService.getCoins();
  }

  @Get()
  getAllCoins(@Query() coinList: CoinsList) {
    const { start, limit, type } = coinList;
    return this.coinsService.getAllCoins({ start, limit, type });
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get('/:id')
  getCoinById(@Param('id') coinId) {
    return this.coinsService.getCoinDetails(coinId);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('/:id')
  async archiveCoin(@Param('id') coinId) {
    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('COIN_EVENTS') || '',
        message: 'true',
      }),
    );
    return this.coinsService.archiveCoin(coinId);
  }
}
