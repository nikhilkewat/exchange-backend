import { Module } from '@nestjs/common';
// import { AppController } from './app.controller';
// import { AppService } from './app.service';
// import { WalletModule } from './wallet/wallet.module';
// import { WalletController } from './wallet/wallet..controller';
// import { WalletService } from './wallet/wallet.service';

// @Module({
//   imports: [WalletModule],
//   controllers: [AppController,WalletController],
//   providers: [AppService,WalletService],
import { UserWalletModule } from './userWallet/userWallet.module';

@Module({
  imports: [UserWalletModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
