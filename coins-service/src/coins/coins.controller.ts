import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { CoinService } from './coins.service';
import { GetCoinsParams } from './coins.DTO';
import { CoinIdRequest, CoinTransactionString } from '@rk/shared-types';

@Controller()
export class CoinsController {
  constructor(private readonly coinsService: CoinService) {}

  @GrpcMethod('coins_service', 'GetAllCoins')
  async getAllCoins(getCallCoins: GetCoinsParams) {
    return { coins: await this.coinsService.getAllCoins(getCallCoins) };
  }

  @GrpcMethod('coins_service', 'GetCoinDetail')
  async getSpecificCoin(coinId: string) {
    return { coin: await this.coinsService.getCoinDetail(coinId) };
  }

  @GrpcMethod('coins_service', 'ArchiveCoin')
  async archiveCoin(coinId: CoinIdRequest) {
    return { coin: await this.coinsService.archiveCoin(coinId.coinId) };
  }

  @GrpcMethod('coins_service', 'CoinSupport')
  async getAllCoinsSupport({ page, limit }) {
    return { response: await this.coinsService.allowedPairs() };
  }

  @GrpcMethod('coins_service', 'IsTransactionValid')
  async isValidTransaction(data: CoinTransactionString) {
    const { coinString } = data;

    return {
      isValid: await this.coinsService.isCoinTransactionValid(coinString),
    };
  }

  @GrpcMethod('coins_service', 'SyncCoinDetails')
  async syncCoinDetail({ sync }) {
    return { response: await this.coinsService.syncCoinDetailsOneTime(sync) };
  }

  @GrpcMethod('coins_service', 'CreateCoin')
  async createCoin(payload) {
    return { response: await this.coinsService.createCoin(payload) };
  }

  @GrpcMethod('coins_service', 'GetSymbolDetail')
  async getSymbolDetail({ symbol }) {
    return { coin: await this.coinsService.getSymbolDetail(symbol) };
  }
}
