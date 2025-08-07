import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({ cors: true })
export class WsGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  sendToUser(userId: string, data: any) {
    this.server.to(userId).emit('notification', data);
  }

  broadcast(type: string, data: any) {
    this.server.emit(type, data);
  }

  handleConnection(socket: Socket) {
    this.server.emit('connected', { userId: socket.id });
    const userId = socket.handshake.query.userId;
    if (userId) {
      socket.join(userId);
    }
  }

  afterInit(server: Server) {
    console.log('WebSocket Initialized');
  }

  // async handleConnection(client: Socket) {
  //   try {
  //     const token = client.handshake.auth?.token;
  //     const payload = this.jwtService.verify(token);
  //     client.data.userId = payload.sub;
  //     this.logger.log(`Client connected: ${client.id}, UserID: ${payload.sub}`);
  //   } catch (err) {
  //     this.logger.error('Unauthorized WebSocket connection');
  //     client.disconnect();
  //   }
  // }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
    this.server.emit('user:disconnected', { userId: client.data?.userId });
  }

  @SubscribeMessage('game:slotFilled')
  async handleSlotFilled(
    @MessageBody() data: { gameId: string; slotId: string; users: string[] },
  ) {
    const room = `${data.gameId}-${data.slotId}`;

    this.server.to(room).emit('slot:filled', {
      users: data.users,
      room,
    });
  }
}
