export type GetCoinsParams = {
  start: number;
  limit: number;
  type?: string;
};

export type CoinIdRequest = {
  coinId: string;
};

export type CoinSymbolRequest = {
  symbol: string;
};

export type Coin = {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  percentChange24h: number;
  marketCapUsd: number;
  volume24: number;
};

export type CoinsResponse = {
  coins: Coin[];
};

export type CoinResponse = {
  coin: Coin;
};

export type CoinTransactionString = {
  coinString: string;
};

export type CreateCoinPayload = {
  name?: string;
  bifurcation?: string;
  nameId?: string;
  symbol?: string;
  priceUsd?: string;
  coinId?: bigint | string;
  contractAddress?: string;
  descriptionId?: string;
  imageUrl?: string;
  blockchainSites?: string;
  platformDecimals?: string;
  chain?: string;
  depositFee?: number;
  withdrawFee?: number;
  minDepositAmount?: number;
  minWithdrawAmount?: number;
  precision?: number;
  blockchainKey?: string;
};
