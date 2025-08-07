import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'llt-migrations';
import { ConfigService } from 'src/config/config.service';
import { BrokerageResponse, TransactionType } from './userWallet.DTO';
import {
  BeneficiaryState,
  DepositState,
  OperationType,
  WalletKind,
  WalletStatus,
  WithdrawState,
} from 'llt-migrations/prisma/generated/prisma';

@Injectable()
export class UserWalletService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  // Get all wallets for a user with associated coin details
  async getWalletsDetails(userId: string) {
    const userWallets = await this.prismaService.userWallet.findMany({
      where: { userId, status: WalletStatus.ACTIVE, deletedAt: null },
      include: {
        coins: {
          select: {
            depositFee: true,
            withdrawFee: true,
          },
        },
      },
    });

    if (!userWallets.length) {
      return [];
    }

    return userWallets.map((wallet) => ({
      ...wallet,
      depositFee: wallet.coins.depositFee,
      withdrawFee: wallet.coins.withdrawFee,
      address: wallet.address,
      legacyAddress: wallet.legacyAddress,
      tag: wallet.tag,
      type: this.checkWalletType(wallet),
    }));
  }
  checkWalletType(wallet) {
    const { legacyAddress, tag, address } = wallet;
    if (legacyAddress && address) return 'UTXO';
    if (tag && address) return 'TAG/MEMO';
    else return 'EVM';
  }

  async deposit(
    walletId: string,
    amount: number,
    operation: OperationType = OperationType.DEPOSIT,
  ) {
    if (amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    const userWallet = await this.prismaService.userWallet.findUnique({
      where: { id: walletId },
      include: { coins: true },
    });

    if (!userWallet || userWallet.status !== WalletStatus.ACTIVE) {
      throw new NotFoundException(`Wallet ${walletId} not found or inactive`);
    }

    const depositFee = userWallet.coins.depositFee || 0;
    const netAmount = amount - depositFee;

    if (netAmount < 0) {
      throw new BadRequestException('Amount is less than the deposit fee');
    }

    const { deposit, updateWalletBalance } =
      await this.prismaService.$transaction(async (prisma) => {
        const deposit = await prisma.deposits.create({
          data: {
            userId: userWallet.userId,
            coinId: userWallet.coinId,
            amount,
            fee: depositFee,
            state: DepositState.PENDING,
            address: userWallet.address,
          },
        });

        const updateWalletBalance = await prisma.userWallet.update({
          where: { id: walletId },
          data: { maxBalance: userWallet.maxBalance + netAmount },
        });

        await this.createUserWalletTransaction(
          userWallet.id,
          amount,
          amount,
          true,
          OperationType.DEPOSIT,
        );

        return { deposit, updateWalletBalance };
      });

    // const deposit = await this.prismaService.deposits.create({
    //   data: {
    //     userId: userWallet.userId,
    //     coinId: userWallet.coinId,
    //     amount,
    //     fee: depositFee,
    //     state: DepositState.PENDING,
    //     address: userWallet.address,
    //   },
    // });

    // // Update wallet balance and record transaction (pending until confirmed)
    // await this.prismaService.$transaction([
    //   this.prismaService.userWallet.update({
    //     where: { id: walletId },
    //     data: { maxBalance: userWallet.maxBalance + netAmount },
    //   }),
    //   this.prismaService.userWalletTransaction.create({
    //     data: {
    //       walletId,
    //       operations: operation,
    //       isAddition: true,
    //       value: netAmount,
    //       signedValue: netAmount,
    //       orderId: deposit.id,
    //     },
    //   }),
    // ]);

    return {
      ...userWallet,
      depositId: deposit.id,
      maxBalance: updateWalletBalance.maxBalance,
      depositAmount: netAmount,
      depositfee: depositFee,
      operation: operation || '',
    };
  }

  async withdraw(
    walletId: string,
    amount: number,
    beneficiaryId?: string,
    operation: OperationType = OperationType.WITHDRAW,
  ) {
    if (amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    const userWallet = await this.prismaService.userWallet.findUnique({
      where: { id: walletId },
      include: { coins: true },
    });

    if (!userWallet || userWallet.status !== WalletStatus.ACTIVE) {
      throw new NotFoundException(`Wallet ${walletId} not found or inactive`);
    }

    const withdrawFee = userWallet.coins.withdrawFee || 0;
    const totalAmount = amount - withdrawFee;

    if (userWallet.maxBalance < totalAmount) {
      throw new BadRequestException('Insufficient balance for withdrawal');
    }

    let beneficiary;
    if (beneficiaryId) {
      beneficiary = await this.prismaService.beneficiaries.findUnique({
        where: { id: beneficiaryId, state: BeneficiaryState.ACTIVE },
      });
      if (!beneficiary) {
        throw new NotFoundException(
          `Active beneficiary ${beneficiaryId} not found`,
        );
      }
    }

    const { withdraw, updatedUserWallet } =
      await this.prismaService.$transaction(async (prisma) => {
        const withdraw = await prisma.withdraws.create({
          data: {
            userId: userWallet.userId,
            coinId: userWallet.coinId,
            amount,
            fee: withdrawFee,
            sourceWalletAddress: beneficiary?.address || userWallet.id,
            state: WithdrawState.PENDING,
            beneficiaryId,
          },
        });

        const updatedUserWallet = await prisma.userWallet.update({
          where: { id: walletId },
          data: { maxBalance: userWallet.maxBalance - totalAmount },
        });

        await prisma.userWalletTransaction.create({
          data: {
            walletId,
            operations: operation,
            isAddition: false,
            value: amount,
            signedValue: -totalAmount,
            orderId: withdraw.id,
          },
        });

        return { withdraw, updatedUserWallet };
      });

    return {
      ...userWallet,
      withdrawId: withdraw.id,
      maxBalance: updatedUserWallet.maxBalance,
      withdrawFees: withdrawFee,
      operation: operation || '',
      withdrawAmount: totalAmount,
      beneficiaryId: beneficiaryId || '',
    };
  }

  // Create or update a user wallet
  async addUserWallet(
    userId: string,
    currency: string,
    amount: number,
    kind: WalletKind = WalletKind.HOT,
  ) {
    if (amount < 0) {
      throw new BadRequestException('Amount cannot be negative');
    }

    const coin = await this.prismaService.coins.findFirst({
      where: { symbol: currency, isVisible: true, deletedAt: null },
    });

    if (!coin) {
      throw new NotFoundException(`Coin ${currency} not found`);
    }

    const existingWallet = await this.prismaService.userWallet.findFirst({
      where: { userId, coinId: coin.id, deletedAt: null },
    });

    if (existingWallet) {
      // Update existing wallet
      const updatedWallet = await this.prismaService.userWallet.update({
        where: { id: existingWallet.id },
        data: { maxBalance: existingWallet.maxBalance + amount },
      });

      if (amount !== 0) {
        await this.createUserWalletTransaction(
          updatedWallet.id,
          amount,
          amount,
          true,
          OperationType.DEPOSIT,
        );
      }

      return {
        id: updatedWallet.id,
        maxBalance: updatedWallet.maxBalance,
        currency: currency,
        depositFee: coin.depositFee,
        withdrawFee: coin.withdrawFee,
      };
    }

    // Create new wallet
    const newWallet = await this.prismaService.userWallet.create({
      data: {
        userId,
        coinId: coin.id,
        currency,
        maxBalance: amount,
        address: `${userId}_${coin.id}_${Date.now()}`, // Placeholder; integrate with Fireblocks or other address generation
        kind,
        status: WalletStatus.ACTIVE,
      },
    });

    if (amount !== 0) {
      await this.createUserWalletTransaction(
        newWallet.id,
        amount,
        amount,
        true,
        OperationType.DEPOSIT,
      );
    }

    return {
      //  newWallet
      id: newWallet.id,
      maxBalance: newWallet.maxBalance,
      currency: currency,
      depositFee: coin.depositFee,
      withdrawFee: coin.withdrawFee,
    };
  }

  // Find or create a user wallet
  async findOrCreateUserWalletWithBalance(
    userId: string,
    currency: string,
    bid: boolean,
  ) {
    const coin = await this.prismaService.coins.findFirst({
      where: { symbol: currency, isVisible: true, deletedAt: null },
    });

    if (!coin) {
      throw new NotFoundException(`Coin ${currency} not found`);
    }

    const userWallet = await this.prismaService.userWallet.findFirst({
      where: { userId, coinId: coin.id, deletedAt: null },
    });

    if (!userWallet && bid) {
      return this.addUserWallet(userId, currency, 0);
    }

    return userWallet || null;
  }

  // Get user balance for a specific currency
  async getUserBalance(userId: string, currency: string) {
    const coin = await this.prismaService.coins.findFirst({
      where: { symbol: currency, isVisible: true, deletedAt: null },
    });

    if (!coin) {
      return { id: '', amount: 0, currency, lockedAmount: 0 };
    }

    const userWallet = await this.prismaService.userWallet.findFirst({
      where: {
        userId,
        coinId: coin.id,
        status: WalletStatus.ACTIVE,
        deletedAt: null,
      },
    });

    if (!userWallet) {
      return { id: '', amount: 0, currency, lockedAmount: 0 };
    }

    // Calculate locked amount from pending orders
    // const lockedAmount = await this.calculateLockedAmount(userId, coin.id);

    return {
      id: userWallet.id,
      maxBalance: userWallet.maxBalance,
      depositFee: coin.depositFee,
      withdrawFee: coin.withdrawFee,
      currency: currency || '',
      // lockedAmount,
    };
  }

  // Transfer funds between wallets
  async transferAmount(
    fromWalletId: string,
    toWalletId: string,
    amount: number,
  ) {
    if (amount <= 0) {
      throw new BadRequestException('Amount must be positive');
    }

    const [fromWallet, toWallet] = await this.prismaService.$transaction([
      this.prismaService.userWallet.findUnique({
        where: {
          id: fromWalletId,
          status: WalletStatus.ACTIVE,
          deletedAt: null,
        },
        include: { coins: true },
      }),
      this.prismaService.userWallet.findUnique({
        where: { id: toWalletId, status: WalletStatus.ACTIVE, deletedAt: null },
        include: { coins: true },
      }),
    ]);

    if (!fromWallet || !toWallet) {
      throw new NotFoundException('One or both wallets not found or inactive');
    }

    if (fromWallet.maxBalance < amount) {
      throw new BadRequestException('Insufficient balance in source wallet');
    }

    await this.prismaService.$transaction([
      this.prismaService.userWallet.update({
        where: { id: fromWalletId },
        data: { maxBalance: fromWallet.maxBalance - amount },
      }),
      this.prismaService.userWallet.update({
        where: { id: toWalletId },
        data: { maxBalance: toWallet.maxBalance + amount },
      }),
      this.prismaService.userWalletTransaction.create({
        data: {
          walletId: fromWalletId,
          operations: OperationType.WITHDRAW,
          isAddition: false,
          value: amount,
          signedValue: -amount,
        },
      }),
      this.prismaService.userWalletTransaction.create({
        data: {
          walletId: toWalletId,
          operations: OperationType.DEPOSIT,
          isAddition: true,
          value: amount,
          signedValue: amount,
        },
      }),
    ]);

    return 'Transaction successful';
  }

  // Calculate brokerage fees for trades
  // async calculateBrokerage(
  //   userId: string,
  //   currencyPair: string,
  //   transactionAmount: number,
  //   transType: TransactionType,
  //   bid: boolean,
  // ): Promise<BrokerageResponse> {
  //   if (transactionAmount <= 0 || !currencyPair) {
  //     return {
  //       isValidTransaction: false,
  //       orderAmount: transactionAmount,
  //       brokerageAmount: 0,
  //       currency: currencyPair,
  //       userWalletAddress: '',
  //     };
  //   }

  //   const tradingGroup = await this.prismaService.tradingGroup.findUnique({
  //     where: { name: currencyPair, state: TradingGroupState.ENABLED },
  //     include: { tradingFees: true },
  //   });

  //   if (!tradingGroup) {
  //     throw new NotFoundException(
  //       `Trading group ${currencyPair} not found or disabled`,
  //     );
  //   }

  //   const fee = tradingGroup.tradingFees.find((f) => f.userGroup === 'any') || {
  //     maker: 0,
  //     taker: 0,
  //   };
  //   const brokerageRate =
  //     transType === TransactionType.MARKET ? fee.taker : fee.maker;
  //   const brokerageAmount = transactionAmount * brokerageRate;

  //   const [baseCurrency, quoteCurrency] = currencyPair.split('/');
  //   const coin = await this.prismaService.coins.findFirst({
  //     where: {
  //       symbol: bid ? quoteCurrency : baseCurrency,
  //       isVisible: true,
  //       deletedAt: null,
  //     },
  //   });

  //   if (!coin) {
  //     throw new NotFoundException(
  //       `Coin ${bid ? quoteCurrency : baseCurrency} not found`,
  //     );
  //   }

  //   const userWallet = await this.findOrCreateUserWalletWithBalance(
  //     userId,
  //     coin.symbol,
  //     bid,
  //   );

  //   if (
  //     !userWallet ||
  //     userWallet.maxBalance < transactionAmount + brokerageAmount
  //   ) {
  //     return {
  //       isValidTransaction: false,
  //       orderAmount: transactionAmount,
  //       brokerageAmount: Number(brokerageAmount.toFixed(2)),
  //       currency: currencyPair,
  //       userWalletAddress: userWallet?.id || '',
  //     };
  //   }

  //   return {
  //     isValidTransaction: true,
  //     orderAmount: transactionAmount,
  //     brokerageAmount: Number(brokerageAmount.toFixed(2)),
  //     currency: currencyPair,
  //     userWalletAddress: userWallet.id,
  //   };
  // }

  // Create a wallet transaction
  async createUserWalletTransaction(
    walletId: string,
    signedValue: number,
    value: number,
    isAddition: boolean,
    operations: OperationType,
    orderId: string = '',
  ) {
    await this.prismaService.userWalletTransaction.create({
      data: {
        walletId,
        signedValue,
        value,
        isAddition,
        operations,
        orderId,
      },
    });
  }

  // Get transaction history for a wallet
  async getWalletTransactions(
    walletId: string,
    limit: number = 50,
    offset: number = 0,
  ) {
    const transactions =
      await this.prismaService.userWalletTransaction.findMany({
        where: { walletId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          userWallet: {
            include: { coins: { select: { symbol: true, name: true } } },
          },
        },
      });

    return transactions.map((tx) => ({
      ...tx,
      currency: tx.userWallet.coins.symbol,
      coinName: tx.userWallet.coins.name,
    }));
  }

  async tradeDeposit(walletAddress, amount, operation, orderId) {
    try {
      const userWallet = await this.prismaService.userWallet.findUnique({
        where: {
          id: walletAddress,
        },
      });

      if (!userWallet) {
        return {};
      }

      const netbalance = userWallet.maxBalance + amount;

      await this.createUserWalletTransaction(
        walletAddress,
        amount,
        amount,
        true,
        operation,
        orderId,
      );

      return this.prismaService.userWallet.update({
        where: {
          id: walletAddress,
        },
        data: {
          maxBalance: netbalance,
        },
      });
    } catch (error) {
      console.log(error);
      return {};
    }
  }
  //
  async tradeWithdraw(walletAddress, amount, operation, orderId) {
    try {
      const userWallet = await this.prismaService.userWallet.findUnique({
        where: {
          id: walletAddress,
        },
      });

      if (!userWallet) {
        return {};
      }

      const netbalance = userWallet.maxBalance - amount;

      if (netbalance < 0) {
        throw new Error('Balance is inalid');
      }

      await this.createUserWalletTransaction(
        walletAddress,
        amount * -1,
        amount,
        false,
        operation,
        orderId,
      );

      return this.prismaService.userWallet.update({
        where: {
          id: walletAddress,
        },
        data: {
          maxBalance: netbalance,
        },
      });
    } catch (error) {
      console.log(error);
      return {};
    }
  }
}

// import { Injectable } from '@nestjs/common';
// import { BrokerageResponse, TransactionType } from './userWallet.DTO';
// import { ConfigService } from 'src/config/config.service';
// import { PrismaService } from 'llt-migrations';

// @Injectable()
// export class UserWalletService {
//   constructor(
//     private readonly prismaService: PrismaService,
//     private readonly configService: ConfigService,
//   ) {}

//   async getWalletsDetails(userId) {
//     const userWallets = await this.prismaService.userWallet.findMany({
//       where: {
//         userId,
//       },
//     });

//     if (!userWallets.length) {
//       return;
//     }

//     return userWallets;
//   }
//   //
//   async deposite(walletAddress, amount, operation = 'DEPOSIT') {
//     try {
//       const userWallet = await this.prismaService.userWallet.findUnique({
//         where: {
//           id: walletAddress,
//         },
//       });

//       if (!userWallet) {
//         return {};
//       }

//       const newbalance = userWallet.maxBalance + amount;

//       await this.createUserWalletTransaction(
//         walletAddress,
//         amount,
//         amount,
//         true,
//         operation,
//       );

//       return this.prismaService.userWallet.update({
//         where: {
//           id: walletAddress,
//         },
//         data: {
//           maxBalance: newbalance,
//         },
//       });
//     } catch (error) {
//       console.log(error);
//       return {};
//     }
//   }
//   //
//   async withdraw(walletAddress, amount, operation = 'WITHDRAW') {
//     try {
//       const userWallet = await this.prismaService.userWallet.findUnique({
//         where: {
//           id: walletAddress,
//         },
//       });

//       console.log('userWallet', userWallet);

//       if (!userWallet) {
//         return {};
//       }

//       const newbalance = userWallet.maxBalance - amount;

//       if (newbalance < 0) {
//         throw new Error('Balance is inalid');
//       }

//       await this.createUserWalletTransaction(
//         walletAddress,
//         amount * -1,
//         amount,
//         false,
//         operation,
//       );

//       return this.prismaService.userWallet.update({
//         where: {
//           id: walletAddress,
//         },
//         data: {
//           maxBalance: newbalance,
//         },
//       });
//     } catch (error) {
//       console.log(error);
//       return {};
//     }
//   }
//   //
//   async addUserWallet(
//     userId = '41b97bfc-8dcd-48dc-9d00-3f6b4ad88397',
//     currency,
//     amount,
//     coinId = '',
//   ) {
//     try {
//       let _coinId;
//       console.log('userId', userId);
//       console.log('currency', currency);
//       console.log('amount', amount);

//       if (coinId === '') {
//         _coinId = await this.prismaService.coins.findFirst({
//           where: {
//             symbol: currency,
//           },
//         });

//         coinId = _coinId.id;
//       }

//       console.log('coinId', coinId, typeof coinId);

//       let userWallet = await this.prismaService.userWallet.findFirst({
//         where: {
//           userId,
//           coinId,
//         },
//       });

//       if (!userWallet) {
//         userWallet = await this.prismaService.userWallet.create({
//           data: {
//             userId,
//             currency,
//             maxBalance: amount,
//             coinId,
//             address: coinId,
//             kind: 'HOT',
//           },
//         });

//         await this.createUserWalletTransaction(
//           userWallet.id,
//           amount,
//           amount,
//           true,
//           'DEPOSIT',
//         );
//         return userWallet;
//       }

//       userWallet = await this.prismaService.userWallet.update({
//         where: {
//           id: userWallet.id,
//         },
//         data: {
//           userId,
//           currency,
//           maxBalance: amount,
//           coinId,
//         },
//       });

//       await this.createUserWalletTransaction(
//         userWallet.id,
//         amount,
//         amount,
//         true,
//         'DEPOSIT',
//       );

//       return userWallet;
//     } catch (error) {
//       console.log(error);
//     }
//   }
//   //
//   async finOrCreateUserWalletWithBalance(userId, currency, coinId, bid) {
//     const userWallet = await this.prismaService.userWallet.findFirst({
//       where: {
//         userId,
//         coinId,
//       },
//     });

//     if (!userWallet && bid) {
//       const userWallet = await this.prismaService.userWallet.create({
//         data: {
//           userId,
//           maxBalance: 0,
//           coinId,
//           currency,
//           address: coinId,
//           kind: 'HOT',
//         },
//       });

//       await this.createUserWalletTransaction(
//         userWallet.id,
//         userWallet.maxBalance,
//         userWallet.maxBalance,
//         true,
//         'DEPOSIT',
//       );

//       return userWallet;
//     }
//     return userWallet;
//   }

//   async getUserBalance(userId, currency) {
//     const coin = await this.prismaService.coins.findFirst({
//       where: {
//         symbol: currency,
//       },
//     });
//     if (!coin) {
//       return { id: '', amount: 0, currency: '' };
//     }
//     const userWallet = await this.prismaService.userWallet.findFirst({
//       where: {
//         userId,
//         coinId: coin?.id,
//       },
//     });

//     if (!userWallet) {
//       return { id: '', amount: 0, currency: '' };
//     }
//     return userWallet;
//   }
//   //
//   async transferAmount(fromWalletAddress, toWalletAddress, amount) {
//     const [fromWallet, toWallet] = await Promise.all([
//       await this.prismaService.userWallet.findUnique({
//         where: {
//           id: fromWalletAddress,
//         },
//       }),
//       await this.prismaService.userWallet.findUnique({
//         where: {
//           id: toWalletAddress,
//         },
//       }),
//     ]);

//     const updatedWithdrawAmount = fromWallet?.maxBalance! - amount;

//     if (updatedWithdrawAmount < 0) {
//       return `invalid Wallet Amount`;
//     }

//     const updatedDepositAmount = toWallet?.maxBalance! + amount;

//     await Promise.all([
//       await this.prismaService.userWallet.update({
//         where: {
//           id: fromWalletAddress,
//         },
//         data: {
//           maxBalance: updatedWithdrawAmount,
//         },
//       }),
//       await this.prismaService.userWallet.update({
//         where: {
//           id: toWalletAddress,
//         },
//         data: {
//           maxBalance: updatedDepositAmount,
//         },
//       }),
//     ]);

//     return 'Transaction Sucessful';
//   }

//   // async _brokage(currency: string, transactionAmount) {
//   //   const { key, value, isValidConfig } =
//   //     await this.configService.getConfigkeyValue(currency);
//   //   if (!isValidConfig) {
//   //     return null;
//   //   }

//   //   const isAmountValid = transactionAmount > 0;
//   //   const isCurrencyValid = currency.trim().length > 0;

//   //   const [baseCurrency, quoteCurrency] = currency.split('/');

//   //   const existingCurrency = await this.prismaService.coins.findFirst({
//   //     where: {
//   //       symbol: quoteCurrency,
//   //     },
//   //   });

//   //   if (!existingCurrency || !isAmountValid || !isCurrencyValid) {
//   //     return {
//   //       isValidTransaction: false,
//   //       orderAmount: transactionAmount,
//   //       brokrageAmount: 0,
//   //       currency,
//   //       userWalletAddress: '',
//   //     };
//   //   }
//   // }

//   // async brokage(
//   //   bid: boolean,
//   //   transType: TransactionType,
//   //   transactionAmount: number,
//   //   currency: string,
//   //   userId: string,
//   // ): Promise<BrokerageResponse> {
//   //   const configs = await this.configService.getConfigValue();
//   //   const isAmountValid = transactionAmount > 0;
//   //   const isCurrencyValid = currency.trim().length > 0;

//   //   const existingCurrency = await this.prismaService.coins.findFirst({
//   //     where: {
//   //       symbol: currency,
//   //     },
//   //   });

//   //   if (!existingCurrency) {
//   //     return {
//   //       isValidTransaction: false,
//   //       orderAmount: transactionAmount,
//   //       brokrageAmount: 0,
//   //       currency,
//   //       userWalletAddress: '',
//   //     };
//   //   }

//   //   const {
//   //     MARKET_BROKAGE_MULTIPLIER: marketMultiplier,
//   //     LIMIT_BROKAGE_MULTIPLIER: limitMultiplier,
//   //     STOP_MARKET_BROKAGE_MULTIPLIER: stopMarketMultiplier,
//   //     LIMIT_MARKET_BROKAGE_MULTIPLIER: limitMarketMultiplier,
//   //     DEFAULT_BROKAGE_MULTIPLIER: defaultMultiplier,
//   //     BASE_BROKAGE_RATE_SELL: baseRateSell,
//   //     BASE_BROKAGE_RATE_BUY: baseRateBuy,
//   //   }: any = configs;

//   //   if (!isAmountValid || !isCurrencyValid) {
//   //     return {
//   //       isValidTransaction: false,
//   //       orderAmount: transactionAmount,
//   //       brokrageAmount: 0,
//   //       currency,
//   //       userWalletAddress: '',
//   //     };
//   //   }

//   //   const baseBrokerageRate = bid ? baseRateSell : baseRateBuy;
//   //   let brokerageMultiplier = 1;

//   //   switch (transType) {
//   //     case 'MARKET':
//   //       brokerageMultiplier = marketMultiplier;
//   //       break;
//   //     case 'LIMIT':
//   //       brokerageMultiplier = limitMultiplier;
//   //       break;
//   //     case 'STOP_MARKET':
//   //       brokerageMultiplier = stopMarketMultiplier;
//   //       break;
//   //     case 'LIMIT_MARKET':
//   //       brokerageMultiplier = limitMarketMultiplier;
//   //       break;
//   //     default:
//   //       brokerageMultiplier = defaultMultiplier;
//   //   }

//   //   const brokerageRate = baseBrokerageRate * brokerageMultiplier;
//   //   const brokrageAmount = transactionAmount * brokerageRate;

//   //   const data: any = await this.finOrCreateUserWalletWithBalance(
//   //     userId,
//   //     currency,
//   //     existingCurrency?.id,
//   //     bid,
//   //   );
//   //   const { amount, id: userWalletAddress } = data;

//   //   const flag = amount! < transactionAmount + brokrageAmount;
//   //   // this.createUserWalletTransacton(userWalletAddress);

//   //   if (flag) {
//   //     return {
//   //       isValidTransaction: false,
//   //       orderAmount: transactionAmount,
//   //       brokrageAmount: Number(brokrageAmount.toFixed(2)),
//   //       currency,
//   //       userWalletAddress: '',
//   //     };
//   //   }

//   //   return {
//   //     isValidTransaction: true,
//   //     orderAmount: transactionAmount,
//   //     brokrageAmount: Number(brokrageAmount.toFixed(2)),
//   //     currency,
//   //     userWalletAddress,
//   //   };
//   // }

//   async createUserWalletTransaction(
//     walletId,
//     signedValue,
//     value,
//     isAddition,
//     operations,
//     orderId = '',
//   ) {
//     await this.prismaService.userWalletTransaction.create({
//       data: {
//         walletId,
//         signedValue,
//         value,
//         isAddition,
//         operations,
//         orderId,
//       },
//     });
//   }
// }
