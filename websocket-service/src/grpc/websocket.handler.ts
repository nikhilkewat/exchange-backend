import { Injectable } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { WsGateway } from '../gateways/ws.gateway';


@Injectable()
export class WebsocketHandler {
  constructor(private readonly wsGateway: WsGateway) {
    console.log('✅ SendNotification handler is active');
  }

  // @GrpcMethod('socket_service', 'SendNotification')
  // sendNotification(payload:{ type: string; message: string } ): { success: boolean } {
  //   console.log("WEBSOCKET GRPC CALL",payload);
  //   this.wsGateway.broadcast(payload.type, payload.message);
  //   return { success: true };
  // }
}
