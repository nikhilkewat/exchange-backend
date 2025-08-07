import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { WalletService } from './wallet.service';

@Controller()
export class WalletController {
  constructor(private readonly service: WalletService) {}

  @GrpcMethod('wallet_service', 'GetBalance')
  getBalance({ userId }: { userId: string }) {
    return this.service.getBalance(userId);
  }

  @GrpcMethod('wallet_service', 'Deposit')
  deposit(data: any) {
    return this.service.deposit(data);
  }

  @GrpcMethod('wallet_service', 'Withdraw')
  withdraw(data: any) {
    return this.service.withdraw(data);
  }

  @GrpcMethod('wallet_service', 'adjust')
  async handleTradeMatched(data: any) {
    const { buyerId, sellerId, price, quantity, total } = data;

    // Buyer pays USDT, receives BTC
    await this.service.adjustBalance(buyerId, 'USDT', -total);
    await this.service.adjustBalance(buyerId, 'BTC', quantity);

    // Seller receives USDT, gives BTC
    await this.service.adjustBalance(sellerId, 'BTC', -quantity);
    await this.service.adjustBalance(sellerId, 'USDT', total);
  }
}
