import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class WalletService {
  private balances = new Map<string, Record<string, number>>();
  private logger = new Logger(WalletService.name);

  getBalance(userId: string) {
    return { userId, balances: this.balances.get(userId) || {} };
  }

  deposit({ userId, asset, amount }: any) {
    const user = this.balances.get(userId) || {};
    user[asset] = (user[asset] || 0) + amount;
    this.balances.set(userId, user);
    return { userId, balances: user };
  }

  withdraw({ userId, asset, amount }: any) {
    const user = this.balances.get(userId) || {};
    if ((user[asset] || 0) < amount) {
      throw new Error('Insufficient funds');
    }
    user[asset] -= amount;
    this.balances.set(userId, user);
    return { userId, balances: user };
  }

  async adjustBalance(userId: string, asset: string, amount: number): Promise<void> {
    const userBalances = this.balances.get(userId) || {};
    userBalances[asset] = (userBalances[asset] || 0) + amount;

    if (userBalances[asset] < 0) {
      throw new Error(`Insufficient funds for ${userId} in ${asset}`);
    }

    this.balances.set(userId, userBalances);
    this.logger.log(`Adjusted ${asset} for ${userId} by ${amount}. New balance: ${userBalances[asset]}`);
  }
}
