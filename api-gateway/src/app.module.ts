import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { AuthModule } from './auth/auth.module';
import { ConfigModule } from '@nestjs/config';
import { join } from 'path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WalletController } from './wallet/wallet.controller';
import { OrderModule } from './orders/order.module';
import { OrderController } from './orders/order.controller';
import { OrderService } from './orders/order.service';
import { GrpcClientsService } from './libs/grpc-clients/grpc-clients.service';
import { CoinsModule } from './coins/coins.module';
import { WalletModule } from './wallet/wallet.module';
import { S3Service } from './s3/s3.service';
import { S3Module } from './s3/s3.module';
import { DashBoardModule } from './dashboard/dashboard.module';
import { GrpcClientsModule } from './libs/grpc-clients/grpc-clients.module';
import { PrismaOrderService } from 'src/prisma/prisma.service';
import { FireblocksModule } from './fireblocks/fireblocks.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: join(__dirname, '../.env'),
    }),
    UserModule,
    AuthModule,
    OrderModule,
    CoinsModule,
    WalletModule,
    S3Module,
    DashBoardModule,
    GrpcClientsModule,
    FireblocksModule,
  ],
  controllers: [AppController],
  providers: [AppService, S3Service, PrismaOrderService],
})
export class AppModule {}
