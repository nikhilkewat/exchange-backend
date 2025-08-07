export enum OrderType {
  LIMIT = "LIMIT",
  MARKET = "MARKET",
}

export type PlaceOrderRequest = {
  user_id: string;
  market: string;
  type: string;
  bid: boolean;
  size: number;
  price: number;
  stop_price: number;
};

export type PlaceOrderResponse = {
  order_id: string;
};

export type Order = {
  id: string;
  user_id: string;
  market: string;
  order_type: OrderType;
  bid: boolean;
  size: number;
  price: number;
  timestamp: number;
};

export type Trade = {
  id: string;
  order_id: string;
  matched_order_id: string;
  price: number;
  size: number;
  order: Order;
  matched_order: Order;
  timestamp: number;
};

// Interface for Match
export type Match = {
  matched_order_id: string;
  price: number;
  size: number;
};

// Interface for GetOrdersRequest
export type GetOrdersRequest = {
  userId: string; // int64, consider using string for precise 64-bit integers
  market?: string;
};

// Interface for GetOrdersResponse
export type GetOrdersResponse = {
  asks: Order[];
  bids: Order[];
};

// Interface for GetOrderBookRequest
export type GetOrderBookRequest = {
  market: string;
  orderType: string;
};

// Interface for OrderBookData
export type OrderBookData = {
  total_bid_volume: number;
  total_ask_volume: number;
  asks: Order[];
  bids: Order[];
};

// Interface for CancelOrderRequest
export type CancelOrderRequest = {
  orderId: string; // int64, consider using string for precise 64-bit integers
};

// Interface for CancelOrderResponse
export type CancelOrderResponse = {
  message: string;
};

// Interface for GetBestBidRequest
export type GetBestBidRequest = {
  market: string;
};

// Interface for GetBestAskRequest
export type GetBestAskRequest = {
  market: string;
};

// Interface for GetCandlesticksRequest
export type GetCandlesticksRequest = {
  market: string;
  interval: number; // int64, consider using string for precise 64-bit integers
  start_time: string; // string
  end_time: string; // string
};

export type orderId = {
  orderId: string;
};

// Interface for Candlestick
export type Candlestick = {
  timestamp: number; // int64, consider using string for precise 64-bit integers
  open: number;
  high: number;
  low: number;
  close: number;
};

// Interface for MovingAverage
export type MovingAverage = {
  timestamp: number; // int64, consider using string for precise 64-bit integers
  value: number;
};

// Interface for PriceStats
export type PriceStats = {
  open: number;
  high: number;
  low: number;
  close: number;
  change: number;
  amplitude: number;
};

// Interface for CandlestickResponse
export type CandlestickResponse = {
  candlesticks: Candlestick[];
  ma9: MovingAverage[];
  ma200: MovingAverage[];
  stats: PriceStats;
};
