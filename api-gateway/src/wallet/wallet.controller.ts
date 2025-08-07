import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { WalletService } from './wallet.service';
import { Roles } from 'src/decorators/roles.decorators';
import { fireblocks } from 'src/common/fireblocks';
import { JwtAuthGuard } from 'src/auth/jwt/jwt.guard';
import {
  CreateUserWallet,
  CreateWalletDTO,
  Transaction,
  WalletDepositAddress,
} from './wallet.DTO';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { lastValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { ResponseService } from 'src/response/response.service';
import * as fs from 'fs';

import * as crypto from 'crypto';

@Controller('wallet')
export class WalletController {
  private readonly publicKey: string;
  constructor(
    private readonly walletService: WalletService,
    private readonly grpcClients: GrpcClientsService,
    private readonly configService: ConfigService,
    private readonly responseService: ResponseService,
  ) {
    this.publicKey =
      fs.readFileSync(process.env.PRIVATE_KEY_PATH!, 'utf8') ||
      'YOUR_PUBLIC_KEY_HERE';
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get('balance/:currency')
  getBalance(@Param('currency') currency, @Req() req: any) {
    const userId = req.user.sub;
    return this.walletService.getUserWalletBalance(userId, currency);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get('details/:id')
  getWalletDetails(@Param('id') userId) {
    return this.walletService.getWalletDetails(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('addWallet')
  async addWallet(@Body() createWallet: CreateUserWallet) {
    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('WALLET_EVENTS') || '',
        message: 'true',
      }),
    );
    return this.walletService.addUserWallet(createWallet);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('credit')
  async creditBalance(@Body() credit: Transaction) {
    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('WALLET_EVENTS') || '',
        message: 'true',
      }),
    );
    return this.walletService.credit(credit);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('withdraw')
  async withdrawBalance(@Body() withdraw: Transaction) {
    const socketClient = this.grpcClients.getSocketClient();
    await lastValueFrom(
      socketClient.SendNotification({
        type: this.configService.get('WALLET_EVENTS') || '',
        message: 'true',
      }),
    );
    return this.walletService.withdraw(withdraw);
  }

  // @Post('create_user_wallet')
  // async createUserWallet(@Body() data: CreateWalletDTO) {
  //   return this.walletService.createUserWallet(data);
  // }

  // @Post('get_deposit_address')
  // getVaultAddress(@Body() data: WalletDepositAddress) {
  //   return this.walletService.getDepositAddress(data);
  // }

  @Post('AssetTransfer')
  async assetTransfer(@Body() data: any) {
    try {
      const socketClient = this.grpcClients.getSocketClient();
      await lastValueFrom(
        socketClient.SendNotification({
          type: this.configService.get('WALLET_EVENTS') || '',
          message: 'true',
        }),
      );
      return this.walletService.assetTransaction(data);
    } catch (error) {
      console.log(error);
    }
  }

  @Post('webHooks')
  async webHook(
    @Body() payload: any,
    @Headers('x-webhook-secret') signature: string,
  ) {
    // await fireblocks.
    // Log payload and signature for debugging
    console.log('Payload:', payload);
    console.log('Signature:', signature);

    const { type, data } = payload;
    const { source, destination, amount, assetId, status, txHash } = data;

    // Determine if it's a credit or withdraw
    let transactionType: 'credit' | 'withdraw';
    if (destination?.type === 'VAULT_ACCOUNT') {
      transactionType = 'credit';
    } else if (source?.type === 'VAULT_ACCOUNT') {
      transactionType = 'withdraw';
    } else {
      transactionType = 'credit';
    }

    switch (transactionType) {
      case 'credit':
        await this.walletService.handleAssetWebhookCredited(data);
        break;

      case 'withdraw':
        await this.walletService.handleWebHookAssetWithdraw(data);
        break;
    }
  }
}
