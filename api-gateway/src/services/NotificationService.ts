import { Notification } from '../socketServer/Notification';
import { User} from '../user/User';
import { UserDetails, UserStore } from '../user/User.model';
import { SocketService } from './SocketService';

export interface LtpUpdate {
    stock: [];
    lastTradePrice: number;
    time: Date;
    quantity: number;
}

export interface OrderUpdate {
    user: UserDetails;
    order: [];
}

export class NotificationService implements Notification {
    socketService: SocketService;
    constructor(socketService: SocketService) {
        this.socketService = socketService;
    }

    notifyLtpUpdate(instrument: '', lastTradePrice: 0,sellprice:0,buyprice:0, time: Date, quantity: 0): void {
        this.socketService.broadcast('ltpUpdate', { instrument, lastTradePrice,sellprice,buyprice, time, quantity });
    }
    notifyMarketDepth(depth: any): void{
        this.socketService.broadcast('marketDepth', depth);
    }

    notifyOrderUpdate(user: any, order: any): void {
        // const socket = UserStore.findUserByUsername(user.getName())?.socket;
        const socket = user?.socket;
        if (socket) {
            this.socketService.send(socket, 'orderUpdate', {
                clientid: order.clientId, //user: UserStore.getUserDetails(user)
                order: order, //OrderRepository.getOrderDetails(order)
            });
        }
    }

    notifyTradeUpdate(user: any, order: any): void {
        // const socket = UserStore.findUserByUsername(user.getName())?.socket;
        const socket = user?.socket;
        if (socket) {
            this.socketService.send(socket, 'tradeUpdate', {
                clientid: order.clientId, //user: UserStore.getUserDetails(user)
                order: order, //OrderRepository.getOrderDetails(order)
            });
        }
    }
    notifyOrderCancelUpdate(user: any, data: any): void {
        // const socket = UserStore.findUserByUsername(user.getName())?.socket;
        const socket = user?.socket;
        if (socket) {
            this.socketService.send(socket, 'cancelUpdate', data);
        }
    }

}
