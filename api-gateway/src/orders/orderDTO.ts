import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsPositive, IsString, IsUUID } from 'class-validator';

export class Order {
  @IsUUID()
  @IsNotEmpty()
  userId: string;

  @IsNotEmpty()
  market: string;

  @IsNotEmpty()
  type: string;

  @IsNotEmpty()
  bid: boolean;

  @IsPositive()
  @IsNotEmpty()
  size: number;

  @IsPositive()
  price: number;

  @IsPositive()
  stopPrice: number;

  @IsNotEmpty()
  currency: string;
}

export enum OrderType {
  LIMIT = 'LIMIT',
  MARKET = 'MARKET',
}

export class CandleStick {
  market: string;
  interval: number;
  startTime: string;
  endTime: string;
}

export class CandelStickOHLC {
  symbol: string;
  interval: string;
  from: number;
  to: number;
}

export class ParentTradeResponse {
  trades: ParentTrade[];
}

export class ParentTrade {
  id: string;
  size: number;
  price: number;
  timestamp: string;
  executedOrder: number;
  orderId: string;
  matchedOrderId: string;
  order: ParentOrder;
  matchedOrder: ParentOrder;
}

export class ParentOrder {
  id: string;
  userId: string;
  market: string;
  price: number;
  timestamp: string;
  originalSize: number;
  status: string;
  bid: boolean;
}

export interface OHLCV {
  datetime: Date;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export class UserOrders {
  @IsNotEmpty()
  @IsUUID()
  userId: string;

  @IsString()
  market?: string;
}
