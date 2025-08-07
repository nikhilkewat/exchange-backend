export type OrderSide = 'BUY' | 'SELL';

export interface Order {
  orderId: string;
  userId: string;
  price: number;
  amount: number;
}

// DTO for placing an order
export interface PlaceOrderDto {
  userId: string;
  pair: string;
  side: 'BUY' | 'SELL';
  price: number;
  amount: number;
}

// Response format
export interface PlaceOrderResponse {
  success: boolean;
  orderId: string;
}



export class OrderBook {
  public bids: Order[] = [];
  public asks: Order[] = [];

  constructor(private pair: string) {}

  public placeOrder(order: Order, side: OrderSide) {
    const book = side === 'BUY' ? this.bids : this.asks;
    book.push(order);
    this.sortOrders();
    return this.matchOrders();
  }

  private matchOrders() {
    const trades: any[] = [];

    while (this.bids.length && this.asks.length) {
      const highestBid = this.bids[0];
      const lowestAsk = this.asks[0];

      if (highestBid.price >= lowestAsk.price) {
        const tradedAmount = Math.min(highestBid.amount, lowestAsk.amount);
        highestBid.amount -= tradedAmount;
        lowestAsk.amount -= tradedAmount;

        trades.push({
          price: lowestAsk.price,
          amount: tradedAmount,
          buyOrderId: highestBid.orderId,
          sellOrderId: lowestAsk.orderId,
        });

        if (highestBid.amount === 0) this.bids.shift();
        if (lowestAsk.amount === 0) this.asks.shift();
      } else {
        break;
      }
    }

    return trades;
  }

  private sortOrders() {
    this.bids.sort((a, b) => b.price - a.price); // Descending
    this.asks.sort((a, b) => a.price - b.price); // Ascending
  }

  public getOrderBook() {
    return {
      bids: this.bids,
      asks: this.asks,
    };
  }
}
