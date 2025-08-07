import { Module } from '@nestjs/common';
import { S3Controller } from './s3.controller';
import { S3Service } from './s3.service';
import { JwtService } from '@nestjs/jwt';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { UserService } from 'src/user/user.service';
import { ConfigService } from 'src/config/config.service';
import { PrismaService } from 'llt-migrations';

@Module({
  providers: [S3Service, JwtService, UserService, ConfigService, PrismaService],
  controllers: [S3Controller],
  imports: [GrpcClientsModule],
})
export class S3Module {}
