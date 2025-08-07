import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import {
  CandleStick,
  Order,
  CandelStickOHLC,
  ParentTradeResponse,
  OHLCV,
} from './orderDTO';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from 'src/config/config.service';
import { faker } from '@faker-js/faker';
import * as moment from 'moment';
import { SocketService } from 'src/services/SocketService';
import { PrismaOrderService } from 'src/prisma/prisma.service';
// import { Prisma } from 'src/prisma/generated/prisma';

@Injectable()
export class OrderService {
  constructor(
    private readonly grpcClients: GrpcClientsService,
    private readonly configService: ConfigService,
    private readonly orderPrismaService: PrismaOrderService,
  ) {}

  async getMarketOHLCV(
    market: string,
    startTime: string,
    endTime: string,
    intervalSeconds: number = 60,
  ): Promise<OHLCV[]> {
    try {
      // Validate inputs
      if (!market || !startTime || !endTime) {
        throw new Error('Market, startTime, and endTime are required');
      }
      if (isNaN(intervalSeconds) || intervalSeconds <= 0) {
        throw new Error('intervalSeconds must be a positive number');
      }

      const start = new Date(startTime);
      const end = new Date(endTime);
      if (start >= end) {
        throw new Error('startTime must be before endTime');
      }

      const query = `
      WITH RECURSIVE
      trade_data AS (
        SELECT
          date_bin('${intervalSeconds} seconds'::interval, t.trade_timestamp AT TIME ZONE 'UTC', '${start.toISOString()}'::timestamp) AS interval_start,
          t.price,
          t.size,
          t.trade_timestamp AT TIME ZONE 'UTC' as trade_timestamp
        FROM trades t
        JOIN orders o ON o.id = t.order_id
        WHERE o.market = '${market}'
          AND t.trade_timestamp AT TIME ZONE 'UTC' >= '${start.toISOString()}'
          AND t.trade_timestamp AT TIME ZONE 'UTC' < '${end.toISOString()}'
      ),
      ohlcv AS (
        SELECT
          interval_start,
          (SELECT price FROM trade_data t2 WHERE t2.interval_start = t1.interval_start ORDER BY t2.trade_timestamp ASC LIMIT 1) AS open,
          MAX(price) AS high,
          MIN(price) AS low,
          (SELECT price FROM trade_data t2 WHERE t2.interval_start = t1.interval_start ORDER BY t2.trade_timestamp DESC LIMIT 1) AS close,
          COALESCE(SUM(size), 0) AS volume
        FROM trade_data t1
        GROUP BY interval_start
      ),
      time_series AS (
        SELECT generate_series(
          '${start.toISOString()}'::timestamp,
          '${end.toISOString()}'::timestamp,
          '${intervalSeconds} seconds'::interval
        ) AS interval_start
      ),
      base_data AS (
        SELECT
          ts.interval_start,
          o.open,
          o.high,
          o.low,
          o.close,
          COALESCE(o.volume, 0) AS volume
        FROM time_series ts
        LEFT JOIN ohlcv o ON ts.interval_start = o.interval_start
      ),
      first_valid_row AS (
        SELECT *
        FROM base_data
        WHERE open IS NOT NULL
        ORDER BY interval_start
        LIMIT 1
      ),
      recursive_filled AS (
        SELECT * FROM first_valid_row
        UNION ALL
        SELECT
          bd.interval_start,
          COALESCE(bd.open, rf.close) AS open,
          COALESCE(bd.high, rf.close) AS high,
          COALESCE(bd.low, rf.close) AS low,
          COALESCE(bd.close, rf.close) AS close,
          bd.volume
        FROM base_data bd
        JOIN recursive_filled rf
          ON bd.interval_start = rf.interval_start + INTERVAL '${intervalSeconds} seconds'
        WHERE bd.interval_start > rf.interval_start
      )
      SELECT
        interval_start AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata' AS interval_start,
        EXTRACT(EPOCH FROM interval_start AT TIME ZONE 'UTC')::text AS timestamp,
        open,
        high,
        low,
        close,
        volume
      FROM recursive_filled
      ORDER BY interval_start;
    `;

      const results: any[] =
        await this.orderPrismaService.$queryRawUnsafe<any[]>(query);

      if (!results.length) {
        return [];
      }
      const istResults = results.map((result) => {
        return {
          ...result,
          interval_start: moment(result.interval_start)
            .local()
            .format('YYYY-MM-DD HH:mm:ss'), //this.convertUTCtoIST(result.interval_start), // Convert to Date object for consistency
          timestamp: Number(result.timestamp), // Update timestamp to IST epoch
          open: Number(result.open),
          high: Number(result.high),
          low: Number(result.low),
          close: Number(result.close),
          volume: Number(result.volume),
        };
      });
      return istResults;
    } catch (error) {
      console.error(`Failed to fetch OHLCV data for market ${market}:`, error);
      throw new Error(
        `Failed to fetch OHLCV data for market ${market}: ${(error as Error).message}`,
      );
    }
  }

  async getorderById(orderId) {
    const data = await firstValueFrom(
      this.grpcClients.getOrderClient().GetOrderDetails({ orderId }),
    );
    return data;
  }

  async getOrders(userId: string, market?: string) {
    const data = await firstValueFrom(
      this.grpcClients.getOrderClient().GetOrders({ userId, market }),
    );
    const response = this.transformResponse(data);
    return response;
  }

  getOrderType(data: any) {
    if (data?.orderType === 1) {
      return 'MARKET';
    } else {
      return 'LIMIT';
    }
  }

  getMeanPrice(orders) {
    let totalPrice = 0;

    const orderLength = orders?.length;

    for (const order of orders) {
      totalPrice += order.price;
    }

    const result = totalPrice / orderLength;
    return result;
  }

  async getCoinPrice(orders) {
    const { market } = orders;
    const coinSymbol = market.split('/')[1];

    const { coin }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().GetSymbolDetail({ symbol: coinSymbol }),
    );

    const priceUsd = coin?.priceUsd || 0;

    return Number(priceUsd);
  }

  async transformResponse(input) {
    const output = {
      bids: [],
      asks: [],
      all: [],
    };

    const processMatchedOrders = async (order, matchedOrders) => {
      const orders = Array.isArray(matchedOrders) ? matchedOrders : [];

      return Promise.all(
        orders
          .filter((mo) => mo?.parentId === order.id || order.id === mo?.id)
          .map(async (mo) => ({
            id: mo.id || '',
            userId: mo.userId || '',
            market: mo.market || '',
            bid: mo.bid || false,
            price: mo.price || 0,
            timestamp: mo.timestamp || '',
            tradeSize: mo.executedSize || null,
            makerFee: mo.makerFee || 0,
            takerFee: mo.takerFee || 0,
            tradedPrice:
              mo.executedOrder ||
              mo.price ||
              (await this.getCoinPrice?.(mo)) ||
              null,
          })),
      );
    };

    const bids: any =
      input.bids && Array.isArray(input.bids)
        ? await Promise.all(
            input.bids.map(async (bid) => {
              const matched = await processMatchedOrders(
                bid,
                input.MatchedOrder || [],
              );
              return {
                id: bid.id || '',
                userId: bid.userId || '',
                market: bid.market || '',
                price: bid.price || (await this.getCoinPrice?.(bid)) || 0,
                timestamp: bid.timestamp || '',
                originalSize: bid.originalSize || 0,
                status: bid.status || '',
                bids: true,
                orderType: 'BUY',
                size: bid.size || 0,
                displayStatus: this.getDisplayStatus?.(bid) || '',
                matchedOrders: matched,
                orderPlacedType: this.getOrderType?.(bid) || '',
                tradedPrice:
                  bid.executedOrder || (await this.getCoinPrice?.(bid)) || null,
                tradeSize: bid.executedSize || null,
                meanMatchPrice:
                  bid.meanMatchPrice || this.getMeanPrice?.(matched) || null,
              };
            }),
          )
        : [];

    const asks: any =
      input.asks && Array.isArray(input.asks)
        ? await Promise.all(
            input.asks.map(async (ask) => {
              const matched = await processMatchedOrders(
                ask,
                input.MatchedOrder || [],
              );
              return {
                id: ask.id || '',
                userId: ask.userId || '',
                market: ask.market || '',
                price: ask.price || (await this.getCoinPrice?.(ask)) || 0,
                timestamp: ask.timestamp || '',
                originalSize: ask.originalSize || 0,
                status: ask.status || '',
                bids: false,
                displayStatus: this.getDisplayStatus?.(ask) || '',
                size: ask.size || 0,
                orderType: 'SELL',
                matchedOrders: matched,
                orderPlacedType: this.getOrderType?.(ask) || '',
                tradedPrice:
                  ask.executedOrder || (await this.getCoinPrice?.(ask)) || null,
                tradeSize: ask.executedSize || null,
                meanMatchPrice:
                  ask.meanMatchPrice || this.getMeanPrice?.(matched) || null,
              };
            }),
          )
        : [];

    output.bids = bids;
    output.asks = asks;
    let f = [...bids, ...asks];
    output.all =
      f.length > 0
        ? ([...bids, ...asks].sort((a, b) => b.timestamp - a.timestamp) as any)
        : [];
    return output;
  }

  getDisplayStatus(data) {
    if (data.status === 'CANCELED') {
      return 'CANCELLED';
    } else if (!data.size) {
      return 'COMPLETED';
    } else if (data.size > 0 && data.size < data.originalSize) {
      return 'PARTIAL';
    } else {
      return 'PENDING';
    }
  }

  calculateOrderProfitLoss(payload, currentPriceUsd) {
    const currentPrice = parseFloat(currentPriceUsd); // Convert priceUsd to number

    let bidResults = [];
    let askResults = [];

    // Process bids (buy orders)
    if (payload?.bids?.length) {
      bidResults = payload.bids.map((order) => {
        const orderPrice = order.price;
        const quantity = order.size;

        return {
          type: 'buy',
          orderPrice: orderPrice || currentPrice || null,
          quantity: quantity || null,
          volume: (orderPrice || 0) * (quantity || 0),
        };
      });
    }

    // Process asks (sell orders)

    if (payload?.asks?.length) {
      askResults = payload.asks.map((order) => {
        const orderPrice = order.price;
        const quantity = order.size;

        return {
          type: 'sell',
          orderPrice: orderPrice || null,
          quantity: quantity || null,
          volume: (orderPrice || 0) * (quantity || 0),
        };
      });
    }

    const bidPercentage =
      (payload.totalBidVolume * 100) /
      (payload.totalBidVolume + payload.totalAskVolume);
    const askPercentage =
      (payload.totalAskVolume * 100) /
      (payload.totalBidVolume + payload.totalAskVolume);
    return {
      bids: bidResults,
      asks: askResults,
      totalBidVolume: payload.totalBidVolume || 0,
      totalAskVolume: payload.totalAskVolume || 0,
      bidPercentage,
      askPercentage,
    };
  }

  async getOrderBook(market: string, orderType: string) {
    const [orderBook, marketLastTransaction]: any = await Promise.all([
      firstValueFrom(
        this.grpcClients.getOrderClient().GetOrderBook({ market, orderType }),
      ),
      this.getMarketLastTrade(market),
    ]);

    if (!orderBook.asks && !orderBook.bids) return {};

    const coinSymbol = market.split('/')[1];

    const { coin }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().GetSymbolDetail({ symbol: coinSymbol }),
    );

    const currentPriceUsd = coin.priceUsd;

    const results = this.calculateOrderProfitLoss(orderBook, currentPriceUsd);
    // console.log('marketLastTransaction', marketLastTransaction);
    return {
      ...results,
      marketLastTransactionPrice: marketLastTransaction?.price || null,
      bid: marketLastTransaction?.bid || null,
    };
  }

  async placeOrder(order: Order) {
    const coins: any = await firstValueFrom(
      this.grpcClients
        .getCoinClient()
        .IsTransactionValid({ coinString: order.market }),
    );
    const { isValid } = coins;
    if (!isValid) {
      return new HttpException(
        'Grouped transaction Is Invalid',
        HttpStatus.BAD_REQUEST,
      );
    }

    const { userId } = order;

    const data = await firstValueFrom(
      this.grpcClients.getOrderClient().PlaceOrder({
        user_id: userId,
        stop_price: order.stopPrice,
        ...order,
      }),
    );

    return data;
  }

  async cancelOrder(orderId: string) {
    const data = await this.grpcClients
      .getOrderClient()
      .CancelOrder({ orderId });
    return data;
  }

  async getBestBid(market: string) {
    const data = await this.grpcClients.getOrderClient().GetBestBid({ market });
    return data;
  }

  async getBestAsk(market: string) {
    const data = await this.grpcClients.getOrderClient().GetBestAsk({ market });
    return data;
  }

  timeCheck(label, dateString) {
    const format = 'YYYY-MM-DD HH:mm:ss';
    const time = moment(dateString, format, true);

    if (!time.isValid()) {
      console.error(
        `Invalid date for ${label}: ${dateString}. Expected format: ${format}`,
      );
      return null;
    }
    // console.log(`${label}: ${time.toISOString()}`);
    return dateString;
  }

  async getCandelSticks(candelSickParams: CandleStick) {
    const { startTime, endTime } = candelSickParams;

    const candelStickStartTime = this.timeCheck('Start Time', startTime);
    const candelStickEndTime = this.timeCheck('End Time', endTime);

    if (!startTime || !endTime) {
      throw new Error('Invalid date format');
    }
    const data = await firstValueFrom(
      this.grpcClients.getOrderClient().OldGetCandlesticks({
        start_time: candelStickStartTime,
        end_time: candelStickEndTime,
        ...candelSickParams,
      }),
    );
    const normalizedData = this.normalizeApiResponse(data, false);

    return normalizedData;
  }

  getResolutionInSeconds(interval: string): number {
    const match = interval.match(/^(\d+)([smhdw])$/);
    if (!match) throw new Error('Invalid interval format');

    const [_, valueStr, unit] = match;
    const value = parseInt(valueStr, 10);

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 86400;
      case 'w':
        return value * 86400 * 7;
      default:
        throw new Error('Unsupported time unit');
    }
  }

  async getOHLC(data: CandelStickOHLC) {
    const { symbol, interval, from, to } = data;
    // console.log(from, new Date(from * 1000));
    // const trades = await this.prisma.trade.findMany({
    //   where: {
    //     symbol,
    //     timestamp: {
    //       gte: new Date(from * 1000),
    //       lte: new Date(to * 1000),
    //     },
    //   },
    //   orderBy: { timestamp: 'asc' },
    // });
    const now = Math.floor(Date.now() / 1000);
    const oneHourAgo = now - 3600;
    let trades: Trade[] = [];
    const seedLimit = Math.floor(Math.random() * (120 - 50 + 1)) + 50;
    for (let i = 0; i < seedLimit; i++) {
      const timestamp = new Date((oneHourAgo + i * 2) * 1000); // every 2 seconds
      const price = faker.number.float({
        min: 2900,
        max: 3100,
        multipleOf: 0.01,
      });
      const quantity = faker.number.float({
        min: 0.001,
        max: 0.5,
        multipleOf: 0.001,
      });

      trades.push({
        symbol,
        price,
        quantity,
        timestamp,
      });
    }
    const resolution = this.getResolutionInSeconds(interval); // 1m = 60, 5m = 300, etc.
    return this.groupTradesToOHLC(trades, resolution);
  }

  groupTradesToOHLC(trades: Trade[], interval: number): Candle[] {
    const ohlcMap = new Map<number, Candle>();

    for (const trade of trades) {
      const bucket = Math.floor((trade.timestamp as any) / interval) * interval;

      if (!ohlcMap.has(bucket)) {
        ohlcMap.set(bucket, {
          time: bucket,
          open: trade.price,
          high: trade.price,
          low: faker.number.float({ min: 2900, max: 3100, multipleOf: 0.01 }),
          close: faker.number.float({ min: 2900, max: 3100, multipleOf: 0.01 }),
          volume: trade.quantity,
        });
      } else {
        const candle = ohlcMap.get(bucket)!;
        candle.high = Math.max(candle.high, trade.price);
        candle.low = Math.min(candle.low, trade.price);
        candle.close = trade.price;
        candle.volume += trade.quantity;
      }
    }

    return [...ohlcMap.values()];
  }

  defaultOrderStructure = {
    id: null,
    userId: null,
    originalSize: 0,
    size: 0,
    market: null,
    orderType: null,
    bid: false,
    price: 0,
    timestamp: null,
    status: null,
    orderTimestamp: null,
  };

  normalizeOrderData = (order: any) => {
    return {
      ...this.defaultOrderStructure,
      ...order,
    };
  };

  getRandomNumber(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  getRecentTimestamp() {
    const now = new Date();
    const randomOffset = this.getRandomNumber(0, 60 * 60 * 1000);
    const recentTime = new Date(now.getTime() - randomOffset);
    return recentTime.toISOString();
  }

  defaultCandelStickStructure = (defaultValue) => ({
    // timestamp: this.getRecentTimestamp(),
    open: defaultValue ? 0 : this.getRandomNumber(90, 500),
    high: defaultValue ? 0 : this.getRandomNumber(90, 500),
    low: defaultValue ? 0 : this.getRandomNumber(90, 500),
    close: defaultValue ? 0 : this.getRandomNumber(90, 500),
    volume: defaultValue ? 0 : this.getRandomNumber(90, 500),
  });

  defaultma9Structure = () => ({
    timestamp: this.getRecentTimestamp(),
    value: this.getRandomNumber(90, 500),
  });

  defaultma200Structure = () => ({
    timestamp: this.getRecentTimestamp(),
    value: this.getRandomNumber(90, 500),
  });

  defaultStatsStructure = () => ({
    open: this.getRandomNumber(90, 110),
    high: this.getRandomNumber(90, 110),
    low: this.getRandomNumber(90, 110),
    close: this.getRandomNumber(90, 110),
  });

  normalizeApiResponse(apiResponse, defaultValue) {
    const normalizedResponse = JSON.parse(JSON.stringify(apiResponse || {}));

    normalizedResponse.candlesticks = Array.isArray(
      normalizedResponse.candlesticks,
    )
      ? normalizedResponse.candlesticks.map((candle) => ({
          ...this.defaultCandelStickStructure(defaultValue),
          ...candle,
        }))
      : [this.defaultCandelStickStructure(defaultValue)];

    // Normalize ma9
    normalizedResponse.ma9 = Array.isArray(normalizedResponse.ma9)
      ? normalizedResponse.ma9.map((ma) => ({
          ...this.defaultma9Structure(),
          ...ma,
        }))
      : [this.defaultma9Structure()];

    // Normalize ma200
    normalizedResponse.ma200 = Array.isArray(normalizedResponse.ma200)
      ? normalizedResponse.ma200.map((ma) => ({
          ...this.defaultma200Structure(),
          ...ma,
        }))
      : [this.defaultma200Structure()];

    // Normalize stats
    normalizedResponse.stats = normalizedResponse.stats
      ? { ...this.defaultStatsStructure(), ...normalizedResponse.stats }
      : this.defaultStatsStructure();

    return normalizedResponse;
  }

  async getMarketLastTrade(market: string) {
    try {
      const data = await firstValueFrom(
        this.grpcClients.getOrderClient().GetMarketLastTrade({ market }),
      );

      const order = this.normalizeOrderData(data);

      return order;
    } catch (error) {
      console.log(error);
      return null;
    }
  }

  async getExecutedOrderPrice(trade: any, market: string) {
    if (trade?.executedOrder || trade?.matchedOrder?.price) {
      return trade?.executedOrder || trade?.matchedOrder?.price;
    }

    const coinSymbol = market.split('/')[1];
    const { coin }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().GetSymbolDetail({ symbol: coinSymbol }),
    );

    return Number(coin?.priceUsd) || 0;
  }

  async getMarketTrades(payload) {
    try {
      const { trades }: any = await firstValueFrom(
        this.grpcClients.getOrderClient().GetTradesByMarket({
          ...payload,
        }),
      );

      if (!trades || !trades.length) {
        return { data: [] };
      }

      const normalizedTrades = await Promise.all(
        trades.map(async (trade) => ({
          id: trade?.id ?? '', // Default to empty string if missing
          size: trade?.size ?? 0, // Default to 0 if missing
          price: trade?.price ?? 0, // Default to 0 if missing
          timestamp: trade?.timestamp ?? '', // Default to empty string
          executedOrder: await this.getExecutedOrderPrice(
            trade,
            trade?.order?.market ?? '',
          ),
          //trade?.executedOrder || trade?.matchedOrder?.price || 0, // Default to 0
          orderId: trade?.orderId ?? '', // Default to empty string
          matchedOrderId: trade?.matchedOrderId ?? '', // Default to empty string
          bid: trade?.matchedOrder?.bid || false,
          order: trade?.order
            ? {
                id: trade?.order?.id ?? '',
                userId: trade?.order?.userId ?? '',
                market: trade?.order?.market ?? '',
                price: trade?.order?.price ?? 0,
                timestamp: trade?.order?.timestamp ?? '',
                originalSize: trade?.order?.originalSize ?? 0,
                status: trade?.order?.status ?? '',
              }
            : null, // Set to null if order is missing
          matchedOrder: trade?.matchedOrder
            ? {
                id: trade?.matchedOrder?.id ?? '',
                userId: trade?.matchedOrder?.userId ?? '',
                market: trade?.matchedOrder?.market ?? '',
                price: trade?.matchedOrder?.price ?? 0,
                timestamp: trade?.matchedOrder?.timestamp ?? '',
                originalSize: trade?.matchedOrder?.originalSize ?? 0,
                status: trade?.matchedOrder?.status ?? '',
              }
            : null, // Set to null if matchedOrder is missing
        })),
      );

      return { data: normalizedTrades };
    } catch (error) {
      console.log(error);
      return;
    }
  }

  async getNewCandelSticks(candelSickParams: CandleStick) {
    const { startTime, endTime } = candelSickParams;

    const candelStickStartTime = this.timeCheck('Start Time', startTime);
    const candelStickEndTime = this.timeCheck('End Time', endTime);

    if (!startTime || !endTime) {
      throw new Error('Invalid date format');
    }
    const data = await firstValueFrom(
      this.grpcClients.getOrderClient().GetCandlesticks({
        start_time: candelStickStartTime,
        end_time: candelStickEndTime,
        ...candelSickParams,
      }),
    );
    // console.log('data', data);
    const normalizedData = this.normalizeApiResponse(data, true);

    return normalizedData;
  }
}

type Trade = {
  id?: string;
  symbol?: string;
  price: number;
  quantity: number;
  side?: 'buy' | 'sell';
  timestamp: Date;
};

type Candle = {
  symbol?: string;
  interval?: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
