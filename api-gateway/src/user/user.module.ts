import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { JwtService } from '@nestjs/jwt';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { OrderService } from 'src/orders/order.service';
import { ConfigService } from 'src/config/config.service';
import { PrismaService } from 'llt-migrations';
import { PrismaOrderService } from 'src/prisma/prisma.service';

@Module({
  imports: [GrpcClientsModule],
  providers: [
    UserService,
    JwtService,
    OrderService,
    ConfigService,
    PrismaService,
    PrismaOrderService,
  ],
  controllers: [UserController],
})
export class UserModule {}
