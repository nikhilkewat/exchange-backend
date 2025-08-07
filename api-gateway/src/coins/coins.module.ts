import { Module } from '@nestjs/common';
import { CoinService } from './coins.service';
import { GrpcClientsModule } from 'src/libs/grpc-clients/grpc-clients.module';
import { CoinsController } from './coins.contoller';
import { JwtService } from '@nestjs/jwt';
import { UserService } from 'src/user/user.service';
import { PrismaService } from 'llt-migrations';
import { FireblocksService } from 'src/fireblocks/fireblocks.service';

@Module({
  imports: [GrpcClientsModule],
  controllers: [CoinsController],
  providers: [
    CoinService,
    JwtService,
    UserService,
    PrismaService,
    FireblocksService,
  ],
})
export class CoinsModule {}
