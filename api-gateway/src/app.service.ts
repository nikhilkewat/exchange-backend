import { Injectable } from '@nestjs/common';
import { lastValueFrom } from 'rxjs';
import { GrpcClientsService } from './libs/grpc-clients/grpc-clients.service';

@Injectable()
export class AppService {
  constructor(private readonly grpcClients: GrpcClientsService) { }

  getHello(): string {
    return '<b style="font-size:xx-large"> Exchange Server v1.0 </b>';
  }

  async notify(type: string, message: string) {
    return await lastValueFrom(
      this.grpcClients.getSocketClient().SendNotification({ type, message }),
    );
  }
}
