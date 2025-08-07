import { Module } from '@nestjs/common';
import { GrpcClientsService } from './grpc-clients.service';
import { ClientsModule, Transport } from '@nestjs/microservices';
import {
  auth_package,
  coin_package,
  order_package,
  user_package,
  wallet_package,
  websocket_package
} from 'src/common/packages';

@Module({
  imports: [
    ClientsModule.register([
      auth_package,
      user_package,
      order_package,
      coin_package,
      wallet_package,
      websocket_package
    ]),
  ],
  providers: [GrpcClientsService],
  exports: [GrpcClientsService],
})
export class GrpcClientsModule { }
