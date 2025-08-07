import { SocketServer } from '../socketServer/SocketServer';
import { Server } from 'http';
import { Socket } from 'socket.io';
import { UserStore } from '../user/User.model';
import { Market  } from '../socketServer/Market';
// import { TickData } from '../models/TickData';

export class SocketService extends SocketServer {
    constructor(server: Server) {
        super(server, SocketService.onNewConnection);
    }

    static onNewConnection(socket: Socket): void {
       
        console.log("onNewConnection", socket.id)
        try {
            const session = (socket.handshake as any).session;
            if (!session) {
                // throw new Error('User not logged in');
                console.log('User not logged in');
            } else {
                const username = session.userId;
                if (username) {
                    socket.on('message', (type: string, stock: [], send: (tickData: []) => void) => {
                        switch (type) {
                            case 'tickData':
                                // send(TickData.getTickDataForSymbol(stock));
                                break;
                        }
                    });

                    UserStore.setSocketForUser(username, socket);
                    socket.emit('ltpMap', []);
                }
            }
        } catch (ex) {
            socket.disconnect();
        }
    }
}
