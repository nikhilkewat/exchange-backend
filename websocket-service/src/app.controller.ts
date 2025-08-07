import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';
import { WsGateway } from './gateways/ws.gateway';
import { GrpcMethod } from '@nestjs/microservices';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService, private readonly wsGateway: WsGateway) { }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @GrpcMethod('socket_service', 'SendNotification')
  sendNotification(payload: { type: string; message: string }): { success: boolean } {
    this.wsGateway.broadcast(payload.type, payload.message);
    return { success: true };
  }


}
