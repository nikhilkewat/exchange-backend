import { Injectable, Inject, OnModuleInit } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import {
  AuthServiceClient,
  CoinsServiceClient,
  OrderServiceClient,
  UserServiceClient,
  WalletServiceClient,
  SocketServiceClient
} from './service-clients';

@Injectable()
export class GrpcClientsService implements OnModuleInit {
  private authClient: AuthServiceClient;
  private userClient: UserServiceClient;
  private orderClient: OrderServiceClient;
  private coinClient: CoinsServiceClient;
  private walletClient: WalletServiceClient;
  private socketClient: SocketServiceClient

  constructor(
    @Inject('AUTH_PACKAGE') private readonly authGrpc: ClientGrpc,
    @Inject('USER_PACKAGE') private readonly userGrpc: ClientGrpc,
    @Inject('ORDER_PACKAGE') private readonly orderGrpc: ClientGrpc,
    @Inject('COIN_PACKAGE') private readonly coingrpc: ClientGrpc,
    @Inject('WALLET_PACKAGE') private readonly walletgrpc: ClientGrpc,
    @Inject('SOCKET_PACKAGE') private readonly socketgrpc: ClientGrpc,
  ) { }

  onModuleInit() {
    this.authClient =
      this.authGrpc.getService<AuthServiceClient>('auth_service');
    this.userClient =
      this.userGrpc.getService<UserServiceClient>('user_service');
    this.orderClient =
      this.orderGrpc.getService<OrderServiceClient>('order_service');
    this.coinClient =
      this.coingrpc.getService<CoinsServiceClient>('coins_service');
    this.walletClient =
      this.walletgrpc.getService<WalletServiceClient>('wallet_service');
    this.socketClient =
      this.socketgrpc.getService<SocketServiceClient>('socket_service');
  }

  getAuthClient(): AuthServiceClient {
    return this.authClient;
  }

  getUserClient(): UserServiceClient {
    return this.userClient;
  }

  getOrderClient(): OrderServiceClient {
    return this.orderClient;
  }

  getCoinClient(): CoinsServiceClient {
    return this.coinClient;
  }

  getWalletClient(): WalletServiceClient {
    return this.walletClient;
  }

  getSocketClient(): SocketServiceClient {
    return this.socketClient;
  }
}
