import { Module } from '@nestjs/common';
import { WalletController } from './wallet.controller';
import { WalletService } from './wallet.service';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from 'llt-migrations';
import { UserService } from 'src/user/user.service';
import { ConfigService } from 'src/config/config.service';
import { OrderService } from 'src/orders/order.service';
import { PrismaOrderService } from 'src/prisma/prisma.service';
import { PrismaOrderModule } from 'src/prisma/prisma.module';
import { ResponseService } from 'src/response/response.service';
import { FireblocksService } from 'src/fireblocks/fireblocks.service';

@Module({
  imports: [GrpcClientsModule],
  controllers: [WalletController],
  providers: [
    WalletService,
    JwtService,
    UserService,
    PrismaService,
    ConfigService,
    OrderService,
    PrismaOrderService,
    PrismaService,
    ResponseService,
    FireblocksService,
  ],
})
export class WalletModule {}
