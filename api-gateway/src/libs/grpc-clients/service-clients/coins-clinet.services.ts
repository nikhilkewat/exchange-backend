import {
  CoinIdRequest,
  CoinSymbolRequest,
  CoinTransactionString,
  CreateCoinPayload,
  GetCoinsParams,
} from '@rk/shared-types';

export interface CoinsServiceClient {
  GetAllCoins(params: GetCoinsParams): any;
  GetCoinDetail(request: CoinIdRequest): any;
  ArchiveCoin(params: CoinIdRequest): any;
  CoinSupport(params: any): any;
  IsTransactionValid(params: CoinTransactionString): any;
  SyncCoinDetails(params: any): any;
  CreateCoin(params: CreateCoinPayload): any;
  GetSymbolDetail(params: CoinSymbolRequest): any;
}
