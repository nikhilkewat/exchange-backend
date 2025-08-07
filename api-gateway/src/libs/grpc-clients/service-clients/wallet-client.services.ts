export interface WalletServiceClient {
  getWalletDetails(data: any): any;
  deposit(data: any): any;
  withdraw(data: any): any;
  addWallet(data: any): any;
  balance(data: any): any;
  brokage(data: any): any;
  transferAmount(data: any): any;
  assetWithdraw(data: any): any;
  assetDeposit(data: any): any;
}
