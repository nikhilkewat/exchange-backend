import { Module } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { GoogleStrategy } from './google.strategy';
import { JwtAuthGuard } from './jwt/jwt.guard';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { join } from 'path';
import { AuthController } from './auth.controller';
import { auth_package, user_package } from 'src/common/packages';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { UserService } from 'src/user/user.service';
import { PrismaService } from 'llt-migrations';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRETE,
      signOptions: { expiresIn: '10h' },
    }),
    ClientsModule.register([auth_package, user_package]),
    GrpcClientsModule,
  ],
  providers: [
    AuthService,
    JwtAuthGuard,
    JwtService,
    UserService,
    PrismaService,
  ],
  exports: [AuthService, JwtModule, JwtService],
  controllers: [AuthController],
})
export class AuthModule {}
