import { Module } from '@nestjs/common';
import { OrderService } from './order.service';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { OrderController } from './order.controller';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from 'src/config/config.service';
import { PrismaService } from 'llt-migrations';
import { ConfigModule } from 'src/config/config.module';
import { UserService } from 'src/user/user.service';
import { SocketServer } from 'src/socketServer/SocketServer';
import { SocketService } from 'src/services/SocketService';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { AppService } from 'src/app.service';
import { PrismaOrderService } from 'src/prisma/prisma.service';
import { PrismaOrderModule } from 'src/prisma/prisma.module';

@Module({
  imports: [
    GrpcClientsModule,
    ConfigModule,
    // PrismaOrderModule
  ],
  controllers: [OrderController],
  providers: [
    OrderService,
    JwtService,
    ConfigService,
    PrismaService,
    UserService,
    AppService,
    PrismaOrderService,
    SocketServer,
  ],
})
export class OrderModule {}
