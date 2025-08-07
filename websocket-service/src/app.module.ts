import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WsGateway } from './gateways/ws.gateway';
import { WebsocketHandler } from './grpc/websocket.handler';

@Module({
  imports: [],
  controllers: [AppController],
  providers: [AppService,WebsocketHandler,WsGateway],
})
export class SocketModule {}
