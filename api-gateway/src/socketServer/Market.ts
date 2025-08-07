import { Notification } from '../socketServer/Notification';


export class Market {
    private static instance: Market;
    private notification?: Notification;

    private constructor() {
    }

    static getInstance(): Market {
        if (!Market.instance) {
            Market.instance = new Market();
        }
        return Market.instance;
    }

    
    getNotification(): Notification | undefined {
        return this.notification;
    }

    attachNotification(notification: Notification): void {
        this.notification = notification;
    }
}
