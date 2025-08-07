import { Market } from './Market';
import { NotificationService } from '../services/NotificationService';
import { SocketService } from '../services/SocketService';

function initMarket(socketService: SocketService): void {
    Market.getInstance().attachNotification(new NotificationService(socketService));
    console.log(`RKD Socket Server Initialized`);
}

export { initMarket };
