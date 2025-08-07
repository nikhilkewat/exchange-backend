import {
  CancelOrderRequest,
  GetBestAskRequest,
  GetBestBidRequest,
  GetCandlesticksRequest,
  GetOrderBookRequest,
  GetOrdersRequest,
  orderId,
  PlaceOrderRequest,
} from '@rk/shared-types';

export interface OrderServiceClient {
  PlaceOrder(data: PlaceOrderRequest): any;
  GetOrders(data: GetOrdersRequest): any;
  GetOrderBook(data: GetOrderBookRequest): any;
  CancelOrder(data: CancelOrderRequest): any;
  GetBestBid(data: GetBestBidRequest): any;
  GetBestAsk(data: GetBestAskRequest): any;
  GetCandlesticks(data: GetCandlesticksRequest): any;
  OldGetCandlesticks(data: GetCandlesticksRequest): any;
  GetOrderDetails(data: orderId): any;
  GetMarketLastTrade(data: { market: string }): any;
  GetTradesByMarket(data: {
    market: string;
    startTime?: string;
    endTime?: string;
  }): any;
}
