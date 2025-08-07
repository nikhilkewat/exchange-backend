import { Market } from '../socketServer/Market';

export interface IUser {
    id: number;
    name: string;
    holdings: [];
    orders: [];
}

export class User {
    id: number;
    private name: string;
    holdings: [];
    orders: [];

    constructor(id:number,name: string, balance: number, holdings?: []) {
        this.id = id; //User.nextId++;
        this.name = name;
        this.holdings = [];
        this.orders = [];
    }

    getId(): number {
        return this.id;
    }

    getName(): string {
        return this.name;
    }

    /**
     * When an order is updated(fully/partially filled), update Holdings, Wallet and User's OrderStore.
     * Call confirmorder so that the user can see that order has been updated in their orderstore.
     * Update user's wallet and holding.
     * @param order Order which has been updated.
     */
    async notifyOrderUpdate(order: []): Promise<void> {
        Market.getInstance().getNotification()?.notifyOrderUpdate(this, order);
    }

    /**
     * When an order is added to the queue, this function is called.
     * @param order Order which is added.
     */
    notifyOrderAdd(order: []): void {
        Market.getInstance().getNotification()?.notifyOrderUpdate(this, order);
    }
}
