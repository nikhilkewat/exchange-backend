import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { UserWalletService } from './userWallet.service';
import { GrpcMethod } from '@nestjs/microservices';

@Controller('wallet')
export class UserWalletController {
  constructor(private readonly userWalletService: UserWalletService) {}

  @GrpcMethod('wallet_service', 'getWalletDetails')
  async getWalletDetails({ userId }) {
    return {
      userWalletInfo: await this.userWalletService.getWalletsDetails(userId),
    };
  }

  @GrpcMethod('wallet_service', 'deposit')
  deposit({ walletAddress, amount, operation }) {
    return this.userWalletService.deposit(walletAddress, amount, operation);
  }

  @GrpcMethod('wallet_service', 'withdraw')
  withdraw({ walletAddress, amount, beneficiaryId, operation }) {
    return this.userWalletService.withdraw(
      walletAddress,
      amount,
      beneficiaryId,
      operation,
    );
  }

  @GrpcMethod('wallet_service', 'addWallet')
  addUserWallet({ userId, currency, amount, kind }) {
    return this.userWalletService.addUserWallet(
      userId,
      currency,
      amount,
      kind,
      // coinId,
    );
  }

  @GrpcMethod('wallet_service', 'balance')
  async balance({ userId, currency }) {
    return this.userWalletService.getUserBalance(userId, currency);
  }

  @GrpcMethod('wallet_service', 'assetDeposit')
  tradeAssetDeposit({ walletAddress, amount, operation, orderId }) {
    return this.userWalletService.tradeDeposit(
      walletAddress,
      amount,
      operation,
      orderId,
    );
  }

  @GrpcMethod('wallet_service', 'assetWithdraw')
  tradeAssetWithdraw({ walletAddress, amount, operation, orderId }) {
    return this.userWalletService.tradeWithdraw(
      walletAddress,
      amount,
      operation,
      orderId,
    );
  }

  // @GrpcMethod('wallet_service', 'brokage')
  // async brokage({ bid, transType, transactionAmount, currency, userId }) {
  //   console.log('{ bid, transType, transactionAmount, currency, userId }', {
  //     bid,
  //     transType,
  //     transactionAmount,
  //     currency,
  //     userId,
  //   });
  //   return this.userWalletService.brokage(
  //     bid,
  //     transType,
  //     transactionAmount,
  //     currency,
  //     userId,
  //   );
  // }

  // @GrpcMethod('wallet_service', 'transferAmount')
  // async transferAmount({ fromWalletAddress, toWalletAddress, amount }) {
  //   return this.userWalletService.transferAmount(
  //     fromWalletAddress,
  //     toWalletAddress,
  //     amount,
  //   );
  // }
}
