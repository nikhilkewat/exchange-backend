export interface WalletServiceClient {
    GetBalance(data: { userId: string }): Promise<{ userId: string; balances: Record<string, number> }>;
    Deposit(data: { userId: string; asset: string; amount: number }): Promise<any>;
    Withdraw(data: { userId: string; asset: string; amount: number }): Promise<any>;
  }
  