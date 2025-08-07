import { ClientGrpc } from '@nestjs/microservices';
import {
  AuthServiceClient,
  CoinsServiceClient,
  OrderServiceClient,
  UserServiceClient,
  WalletServiceClient,
  SocketServiceClient
} from './service-clients';

export interface GrpcClients {
  authClient: AuthServiceClient;
  userClient: UserServiceClient;
  orderClient: OrderServiceClient;
  coinClient: CoinsServiceClient;
  walletClinet: WalletServiceClient;
  socketClient: SocketServiceClient;
}

export function getGrpcClients(
  authGrpc: ClientGrpc,
  userGrpc: ClientGrpc,
  orderGrpc: ClientGrpc,
  coinGrpc: ClientGrpc,
  walletgrpc: ClientGrpc,
  socketgrpc: ClientGrpc
): GrpcClients {
  return {
    authClient: authGrpc.getService<AuthServiceClient>('auth_service'),
    userClient: userGrpc.getService<UserServiceClient>('user_service'),
    orderClient: orderGrpc.getService<OrderServiceClient>('order_service'),
    coinClient: coinGrpc.getService<CoinsServiceClient>('coins_service'),
    walletClinet: walletgrpc.getService<WalletServiceClient>('wallet_service'),
    socketClient: socketgrpc.getService<SocketServiceClient>('socket_service')
  };
}
