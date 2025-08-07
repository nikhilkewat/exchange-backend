import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { Order, OrderBook, PlaceOrderDto, PlaceOrderResponse } from './order-book';

// In-memory order book per pair
const orderBooks: Record<string, OrderBook> = {};

@Injectable()
export class LiquidityService {
    // Places an order
    placeOrder(data: PlaceOrderDto): PlaceOrderResponse {
        const { userId, pair, side, price, amount } = data;

        const order: Order = {
            orderId: uuidv4(),
            userId,
            price,
            amount,
        };

        const book = this.getOrderBook(pair);
        book.placeOrder(order, side);

        return {
            success: true,
            orderId: order.orderId,
        };
    }

    // Returns the in-memory order book for a given pair
    public getOrderBook(pair: string): OrderBook {
        if (!orderBooks[pair]) {
            orderBooks[pair] = new OrderBook(pair);
        }
        return orderBooks[pair];
    }
}

// OrderBook class for storing orders per side
// class OrderBook {
//     private buyOrders: Order[] = [];
//     private sellOrders: Order[] = [];

//     placeOrder(order: Order, side: 'BUY' | 'SELL') {
//         if (side === 'BUY') {
//             this.buyOrders.push(order);
//             this.buyOrders.sort((a, b) => b.price - a.price); // highest price first
//         } else {
//             this.sellOrders.push(order);
//             this.sellOrders.sort((a, b) => a.price - b.price); // lowest price first
//         }

//         // You can add matching logic here later
//     }

//     getOrders() {
//         return {
//             buyOrders: this.buyOrders,
//             sellOrders: this.sellOrders,
//         };
//     }
// }
