import { Module } from '@nestjs/common';
import { DashboardController } from './dashbaord.controller';
import { DashboardService } from './dashboard.service';
import { PrismaService } from 'llt-migrations';
import { JwtService } from '@nestjs/jwt';
import { ConfigModule } from '@nestjs/config';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { UserService } from 'src/user/user.service';

@Module({
  imports: [GrpcClientsModule, ConfigModule],
  controllers: [DashboardController],
  providers: [DashboardService, PrismaService, JwtService, UserService],
})
export class DashBoardModule {}
