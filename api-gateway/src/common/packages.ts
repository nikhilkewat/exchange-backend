import { Inject } from '@nestjs/common';
import { ClientProviderOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: join(__dirname, '../../.env') });

export const auth_package: ClientProviderOptions = {
  name: 'AUTH_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'auth',
    protoPath: join(__dirname, '../../../shared/proto/auth.proto'),
    url: process.env.AUTH_SERVICE_URL,
  },
};

export const user_package: ClientProviderOptions = {
  name: 'USER_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'user',
    protoPath: join(__dirname, '../../../shared/proto/user.proto'),
    url: process.env.USER_SERVICE_URL,
  },
};

export const order_package: ClientProviderOptions = {
  name: 'ORDER_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'order',
    protoPath: join(__dirname, '../../../shared/proto/order.proto'),
    url: process.env.ORDER_SERVICE_URL,
  },
};

export const coin_package: ClientProviderOptions = {
  name: 'COIN_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'coins',
    protoPath: join(__dirname, '../../../shared/proto/coins.proto'),
    url: process.env.COIN_SERVICE_URL,
  },
};

// export const wallet_package: ClientProviderOptions = {
//   name: 'WALLET_PACKAGE',
//   transport: Transport.GRPC,
//   options: {
//     package: 'wallet',
//     protoPath: join(__dirname, '../../../shared/proto/wallet.proto'),
//     url: '13.234.100.179:5007',
//   },
// };

export const websocket_package: ClientProviderOptions = {
  name: 'SOCKET_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'websocket',
    protoPath: join(__dirname, '../../../shared/proto/websocket.proto'),
    url: process.env.SOCKET_SERVICE_URL,
  },
};

export const liquidity_package: ClientProviderOptions = {
  name: 'LIQUIDITY_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'liquidity',
    protoPath: join(__dirname, '../../../shared/proto/liquidity.proto'),
    url: process.env.LIQUIDITY_SERVICE_URL,
  },
};

export const wallet_package: ClientProviderOptions = {
  name: 'WALLET_PACKAGE',
  transport: Transport.GRPC,
  options: {
    package: 'wallet',
    protoPath: join(__dirname, '../../../shared/proto/wallet.proto'),
    url: process.env.WALLET_SERVICE_URL,
  },
};
