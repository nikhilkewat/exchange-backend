/**
 * Implement this interface and attach it to Market using attachNotification to get notified about updates
 */
export interface Notification {
    /**
     * Called when a stock's value is updated
     */
    notifyLtpUpdate(instrument: string, lastTradePrice: number,sellprice:number,buyprice:number, time: Date, quantity: number): void;

    /**
     * Called when an order gets Confirmed or Partially Filled
     * Other than user's 'orders' getting updated, there could also be updates to 'holdings', 'wallet'
     */
    notifyOrderUpdate(user: any, order: []): void;
    notifyTradeUpdate(user: any, order: []): void;
    notifyOrderCancelUpdate(user: any, data: any): void;
    notifyMarketDepth(depth: any): void;

}
