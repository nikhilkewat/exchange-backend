export type TransactionType =
  | 'MARKET'
  | 'LIMIT'
  | 'STOP_MARKET'
  | 'LIMIT_MARKET';

export interface BrokerageResponse {
  isValidTransaction: boolean;
  orderAmount: number;
  brokrageAmount: number;
  currency: string;
  userWalletAddress: string;
}
