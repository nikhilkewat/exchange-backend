import { Module } from '@nestjs/common';
import { UserWalletController } from './userWallet.controller';
import { UserWalletService } from './userWallet.service';
import { ConfigService } from 'src/config/config.service';
import { PrismaService } from 'llt-migrations';

@Module({
  imports: [],
  controllers: [UserWalletController],
  providers: [UserWalletService, PrismaService, ConfigService],
})
export class UserWalletModule {}
