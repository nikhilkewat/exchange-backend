import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { fireblocks } from 'src/common/fireblocks';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { ConfigService as DBConfigService } from 'src/config/config.service';
import { OrderService } from 'src/orders/order.service';
import { CreateWalletDTO, WalletDepositAddress } from './wallet.DTO';
import { PagedVaultAccountsRequestFilters, PeerType } from 'fireblocks-sdk';
import {
  OperationType,
  WalletKind,
  WithdrawState,
} from 'llt-migrations/prisma/generated/prisma';
import { ConfigService as EnvConfigService } from '@nestjs/config';
import { PrismaService } from 'llt-migrations';
import { FireblocksService } from 'src/fireblocks/fireblocks.service';
// import { OperationType, WalletKind } from '@prisma/client';

@Injectable()
export class WalletService {
  constructor(
    private readonly grpcClients: GrpcClientsService,
    private readonly configService: DBConfigService,
    private readonly orderService: OrderService,
    private readonly envConfigService: EnvConfigService,
    private readonly prismaService: PrismaService,
    private readonly fireBlockService: FireblocksService,
  ) {
    // this.printVaultAsset();
    // this.createNewAssetVaultAccount();
    // this.createDepositAddress();
    // this.getUserVaults(); // 17 , XLM_TEST
    // this.getAllAssetsAddresses();
    // this.createDepositAddress();
    // this.initiateTransaction();
    // this.deleteWallet();
    // this.getDepositAddress('17', 'XLM_TEST');
  }

  // async initiateTransaction() {
  //   const data = await this.fireBlockService.createWithDrawTransaction();
  // }

  async getDepositAddress(vaultId, assetId) {
    await this.fireBlockService.depositAddress(vaultId, assetId);
  }
  async deleteWallet() {
    //ERC20-1_B75VRLGX_C98K
    //ETH_TEST5
    await this.fireBlockService.deleteWallet('ETH_TEST5');
  }

  async getAllAssetsAddresses() {
    const data = await this.fireBlockService.assets();
    console.log(data);
  }

  async getUserVaults() {
    const data = await this.fireBlockService.getAllVaults();

    // 9 ->. source
    // 6  -> destination   > BTC_TEST
  }

  async getAssetAddress() {
    const data = await this.fireBlockService.assets();
  }

  async createDepositAddress() {
    const address = await this.fireBlockService.generateAssetAddress(
      '1',
      'XLM_TEST',
      'USER TEST check 2',
    );
    console.log(address);

    //     [API] usersAssetDepositAddress {
    // [API]   address: 'tb1qm4xjp0fdmdd7k3rzjwen9j5u2cyz9x2h7cm20g',
    // [API]   legacyAddress: 'n1h62PTg7KYAiCSnLvKudEnfTPsipitzpw',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 1
    // [API] }
    // [API] {
    // [API]   address: 'tb1qm4xjp0fdmdd7k3rzjwen9j5u2cyz9x2h7cm20g',
    // [API]   legacyAddress: 'n1h62PTg7KYAiCSnLvKudEnfTPsipitzpw',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 1
    // [API] }

    //     [API] usersAssetDepositAddress {
    // [API]   address: 'tb1qn4xqcufrelk99lc8v898kd98hdtkx064enqsqp',
    // [API]   legacyAddress: 'murfV7xopfEmixS3rBJ7VQUidSDZLkoYsM',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 2
    // [API] }
    // [API] {
    // [API]   address: 'tb1qn4xqcufrelk99lc8v898kd98hdtkx064enqsqp',
    // [API]   legacyAddress: 'murfV7xopfEmixS3rBJ7VQUidSDZLkoYsM',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 2
    // [API] }

    //     [API] usersAssetDepositAddress {
    // [API]   address: 'tb1q2sz4vk5q2jpvalqu68768kxt8vwlvd3slkfg0l',
    // [API]   legacyAddress: 'moBDT1bofEsiN8VD2nQed7f31M5zukWuTm',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 3
    // [API] }
    // [API] {
    // [API]   address: 'tb1q2sz4vk5q2jpvalqu68768kxt8vwlvd3slkfg0l',
    // [API]   legacyAddress: 'moBDT1bofEsiN8VD2nQed7f31M5zukWuTm',
    // [API]   tag: '',
    // [API]   bip44AddressIndex: 3
    // [API] }
  }

  async createNewAssetVaultAccount() {
    const data = await this.fireBlockService.createVaultAccountAsset(
      '9',
      'BTC_TEST',
    );

    console.log(data);
  }

  async getUserWalletBalance(userId: string, currency: string) {
    const balance: any = await firstValueFrom(
      this.grpcClients.getWalletClient().balance({ userId, currency }),
    );

    if (!balance.id) {
      throw new NotFoundException(
        `No wallet found for user ${userId} and currency ${currency}`,
      );
    }

    return balance;
  }

  async getWalletDetails(userId: string) {
    const { userWalletInfo }: any = await firstValueFrom(
      this.grpcClients.getWalletClient().getWalletDetails({ userId }),
    );
    if (!userWalletInfo?.length) {
      return [];
    }

    const orders: any = await this.orderService.getOrders(userId);
    const filteredOrders = orders.all.filter(
      (order) =>
        order?.displayStatus === 'PARTIAL' ||
        order?.displayStatus === 'PENDING',
    );

    const priceDeduction = this.getPriceDistribution(filteredOrders);

    const updatedWalletInfo = Promise.all(
      userWalletInfo.map(async (order) => {
        const amount = order.maxBalance;
        delete order.maxBalance;

        const approxTradeFees = await this.prismaService.tradingGroup
          .findMany({
            where: {
              name: {
                endsWith: 'USDT',
              },
            },
            select: {
              tradingFees: true,
              name: true,
            },
          })
          .then((results) =>
            results.map(({ name, ...rest }) => ({
              ...rest,
              pair: name,
            })),
          );
        return {
          ...order,
          amount: amount || 0,
          lockedAmount: priceDeduction[order.currency] || 0,
          approxTradeFees,
          address: order.address || '',
          legacyAddress: order.legacyAddress || '',
          tag: order.tag || '',
          type: order.type || '',
        };
      }),
    );

    return updatedWalletInfo;

    // return walletDetails;
  }

  getPriceDistribution(orders) {
    const coinsPriceDistribution = {};

    for (const order of orders) {
      const { market, size, price, bids } = order;

      const [baseCoin, quoteCoin] = market.split('/');

      const baseCoinAmount = size;

      const quoteCoinAmount = size * price;

      if (!bids) {
        if (!coinsPriceDistribution[baseCoin]) {
          coinsPriceDistribution[baseCoin] = size;
        } else {
          coinsPriceDistribution[baseCoin] += baseCoinAmount;
        }
      } else {
        if (!coinsPriceDistribution[quoteCoin]) {
          coinsPriceDistribution[quoteCoin] = quoteCoinAmount;
        } else {
          coinsPriceDistribution[quoteCoin] += quoteCoinAmount;
        }
      }
    }

    return coinsPriceDistribution;
  }

  async addUserWallet({ userId, currency, amount, kind }) {
    try {
      // const vault = await fireblocks.createVaultAccount(userId);
      // const asset = await fireblocks.createVaultAsset(vault.id, currency);

      const coinPayload = await this.prismaService.coins.findFirst({
        where: {
          symbol: currency,
        },
      });

      console.log({
        assetId: coinPayload?.fireBlocksLegacyId,
        currency: coinPayload?.fireBlocksLegacyId,
        userId,
        vaultName:
          coinPayload?.bifurcation === 'EVM'
            ? `${userId}${coinPayload?.chain}`
            : coinPayload?.chain,
      });

      const [walletData, fireblocksWallet] = await Promise.all([
        firstValueFrom(
          this.grpcClients.getWalletClient().addWallet({
            userId,
            currency,
            amount: amount || 0,
            kind: kind || WalletKind.HOT,
          }),
        ) as any,
        this.findOrCreateAddress({
          assetId: coinPayload?.fireBlocksLegacyId,
          currency: coinPayload?.fireBlocksLegacyId,
          userId,
          vaultName:
            coinPayload?.bifurcation === 'EVM'
              ? `${userId}${coinPayload?.chain}`
              : coinPayload?.chain,
          bifurcation: coinPayload?.bifurcation,
        }),
      ]);

      
      if (!walletData?.id) {
        throw new BadRequestException('Failed to create wallet');
      }
      console.log('fireblocksWallet', fireblocksWallet);

      await this.prismaService.userWallet.update({
        where: {
          id: walletData.id,
        },
        data: {
          vaultId: fireblocksWallet?.vaultId,
          address: fireblocksWallet?.address,
          legacyAddress: fireblocksWallet?.legacyAddress,
          tag: fireblocksWallet?.tag,
          assetId: coinPayload?.fireBlocksLegacyId,
        },
      });

      return walletData;
    } catch (error) {
      console.error('Error adding user wallet:', error);
      throw new BadRequestException('Failed to create wallet with Fireblocks');
    }
  }

  async credit({ walletAddress, amount, operation }) {
    const data: any = await firstValueFrom(
      this.grpcClients
        .getWalletClient()
        .deposit({ walletAddress, amount, operation }),
    );

    if (!data?.id) {
      throw new BadRequestException('Deposit failed');
    }

    return data;
  }

  async withdraw({ walletAddress, amount, beneficiaryId, operation }) {
    const data: any = await firstValueFrom(
      this.grpcClients
        .getWalletClient()
        .withdraw({ walletAddress, amount, beneficiaryId, operation }),
    );
    // if (userAction) {
    const wallet = await this.prismaService.userWallet.findUnique({
      where: {
        id: walletAddress,
      },
    });

    const coin = await this.prismaService.coins.findUnique({
      where: {
        id: wallet?.coinId,
      },
    });

    const key = `WITHDRAW_ADDRESS_${coin?.symbol}`;
    const { value: walletWithdrawAddress } =
      await this.configService.getConfigkeyValue(key);

    await this.fireBlockService.createWithDrawTransaction(
      wallet?.assetId,
      wallet?.vaultId,
      walletWithdrawAddress,
      amount,
      JSON.stringify({ withdrawId: data?.withdrawId }),
    );

    if (!data?.id) {
      throw new BadRequestException('Withdrawal failed');
    }

    return data;
  }

  async assetCredit({ walletAddress, amount, operation = 'DEPOSIT', orderId }) {
    const data: any = await firstValueFrom(
      this.grpcClients
        .getWalletClient()
        .assetDeposit({ walletAddress, amount, operation, orderId }),
    );

    if (!data.id) {
      return {};
    }
    return data;
  }

  async assetWithdraw({
    walletAddress,
    amount,
    operation = 'WITHDRAW',
    orderId,
  }) {
    const data: any = await firstValueFrom(
      this.grpcClients
        .getWalletClient()
        .assetWithdraw({ walletAddress, amount, operation, orderId }),
    );

    if (!data.id) {
      return {};
    }

    return data;
  }

  async assetTransaction(payload) {
    try {
      const { orderId, matchedOrderIds, market: currency } = payload;

      let mainOrderDetails = await this.fetchOrderDetails(orderId);
      if (!mainOrderDetails) {
        return;
      }

      mainOrderDetails = this.normalizeOrderData(mainOrderDetails);
      if (!matchedOrderIds) {
        return;
      }
      mainOrderDetails.hierarchy = 'parent';

      let matchedOrdersDetails: any = await Promise.all(
        matchedOrderIds.map(async (id) => this.fetchOrderDetails(id)),
      );

      if (!matchedOrdersDetails.length) {
        return;
      }

      matchedOrdersDetails = matchedOrdersDetails
        .filter((order) => order !== null)
        .map((order) => ({
          ...this.normalizeOrderData(order),
          hierarchy: 'child',
        }));

      if (!matchedOrdersDetails.length) {
        return;
      }

      const assets = [...matchedOrdersDetails, mainOrderDetails];

      let ptotalAmount = 0,
        totalAmount = 0;
      let pmainOrderDetailPrice = 0,
        mainOrderDetailPrice = 0;
      let pparentPlatformFees = 0,
        parentPlatformFees = 0;
      let porderPrice = 0,
        orderPrice = 0;

      let ptotalCryptoCurrency = 0,
        totalCryptoCurrency = 0;

      let pricePerQuantity = 0;

      const sellAssets = [...assets.filter((x) => x.bid === false)];
      const bidAssets = [...assets.filter((x) => x.bid === true)];
      const response: any = [];
      let { tradingFees: value }: any =
        await this.prismaService.tradingGroup.findUnique({
          where: {
            name: currency,
          },
        });

      if (!value) {
        const key = `BROKAGE_DEFAULT${currency}`;
        ({ value } = await this.configService.getConfigkeyValue(currency));
      }

      if (!value) {
        const key = `BROKAGE_DEFAULT`;
        ({ value } = await this.configService.getConfigkeyValue(currency));
      }

      if (!value) {
        console.error(
          'No Brokage fee stored in Either Trading Group nor in App Config',
        );
        return;
      }

      for (const asset of sellAssets) {
        const { originalSize, size, price, bid } = asset;

        ptotalAmount += totalAmount = originalSize - size;
        pmainOrderDetailPrice += mainOrderDetailPrice = totalAmount * price;
        pparentPlatformFees += parentPlatformFees =
          mainOrderDetailPrice * (value / (100 + value));
        porderPrice += orderPrice = mainOrderDetailPrice - parentPlatformFees;
        ptotalCryptoCurrency += totalCryptoCurrency = orderPrice / price;

        pricePerQuantity = pmainOrderDetailPrice / ptotalAmount;

        const result = await this.transferFunds(
          {
            ...asset,
            totalCryptoCurrency,
            mainOrderDetailPrice,
            orderPrice,
            quantity: totalAmount,
          },
          totalCryptoCurrency,
          mainOrderDetailPrice,
        );

        response.push(result);
      }

      for (const asset of bidAssets) {
        const { originalSize, size, price, bid } = asset;

        totalAmount = originalSize - size;
        mainOrderDetailPrice = totalAmount * pricePerQuantity;
        parentPlatformFees = mainOrderDetailPrice * (value / (100 + value));
        orderPrice = mainOrderDetailPrice - parentPlatformFees;

        totalCryptoCurrency = orderPrice / pricePerQuantity;

        const result = await await this.transferFunds(
          {
            ...asset,
            totalCryptoCurrency: ptotalCryptoCurrency,
            mainOrderDetailPrice: pmainOrderDetailPrice,
            orderPrice: porderPrice,
            quantity: ptotalAmount,
          },
          ptotalCryptoCurrency,
          pmainOrderDetailPrice,
        );
        response.push(result);
      }
      return response;
    } catch (error) {
      console.log(error);
    }
  }

  async findOrCreateWallet({ userId, currency }) {
    const cryptoCurrencies = currency.split('/');
    let walletAddress: any = [];
    for (const cryptoCurrency of cryptoCurrencies) {
      let mainWallettransfer = await this.getUserWalletBalance(
        userId,
        cryptoCurrency,
      );

      if (!Object.keys(mainWallettransfer).length) {
        mainWallettransfer = this.addUserWallet({
          userId,
          amount: 0,
          currency: cryptoCurrency,
          kind: 'HOT',
        });
      }

      const { id } = mainWallettransfer;
      walletAddress.push(id);
    }

    return {
      parentWalletAddress: walletAddress[0],
      childWalletAddress: walletAddress[1],
    };
  }

  async transferFunds(orderDetails, parentAmount, childAmount) {
    const { userId, market } = orderDetails;
    const { parentWalletAddress, childWalletAddress } =
      await this.findOrCreateWallet({
        userId,
        currency: market,
      });
    await this.transferFundParentChild({
      orderDetails,
      parentWalletAddress,
      childWalletAddress,
      parentAmount,
      childAmount,
    });

    return {
      orderId: orderDetails.id || '',
      childAmount: orderDetails.bid
        ? orderDetails.mainOrderDetailPrice
        : orderDetails.orderPrice || 0,
      parentAmount: orderDetails.bid
        ? orderDetails.totalCryptoCurrency
        : orderDetails.quantity || 0,
      hierarchy: orderDetails.hierarchy || '',
    };
  }

  async transferFundParentChild({
    orderDetails,
    parentWalletAddress,
    childWalletAddress,
    parentAmount,
    childAmount,
  }) {
    const { bid, id } = orderDetails;

    if (bid) {
      this.assetCredit({
        walletAddress: parentWalletAddress,
        amount: orderDetails.totalCryptoCurrency,
        operation: 'BUY',
        orderId: id,
      });
      this.assetWithdraw({
        walletAddress: childWalletAddress,
        amount: orderDetails.mainOrderDetailPrice,
        operation: 'BUY',
        orderId: id,
      });
    } else {
      this.assetWithdraw({
        walletAddress: parentWalletAddress,
        amount: orderDetails.quantity,
        operation: 'SELL',
        orderId: id,
      });
      this.assetCredit({
        walletAddress: childWalletAddress,
        amount: orderDetails.orderPrice,
        operation: 'SELL',
        orderId: id,
      });
    }
  }

  defaultOrderStructure = {
    id: null,
    userId: null,
    originalSize: 0,
    size: 0,
    market: null,
    orderType: null,
    bid: false, // Explicitly include bid, even if false
    price: 0,
    timestamp: null,
    status: null,
    orderTimestamp: null,
  };

  fetchOrderDetails = async (orderId) => {
    try {
      const url = await this.envConfigService.get('ORDER_API_LINK');
      const response: any = await fetch(`${url}/${orderId}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      });

      return await response.json();
    } catch (error) {
      console.error(`Error fetching order details for ${orderId}:`, error);
      return null; // Return null or handle as needed
    }
  };

  normalizeOrderData = (order: any) => {
    return {
      ...this.defaultOrderStructure,
      ...order,
    };
  };

  async printVaultAsset() {
    const data =
      await this.fireBlockService.getSupportedAsset('CO2_B6FMGL4Y_KINP');
    console.log(data);
  }

  async findOrCreateAddress({
    vaultName,
    assetId,
    currency,
    userId,
    bifurcation,
  }) {
    let vault = await this.fireBlockService.getVaultsByName(vaultName);
    if (!vault) {
      vault = await this.fireBlockService.createVaultAccount(vaultName);
    }
    const { id: vaultId } = vault;

    let asset: any = await this.fireBlockService.isAssetExist(vaultId, assetId);

    // let asset: any = await this.fireBlockService.getSupportedAsset(assetId);
    // : any = null;

    if (!asset) {
      asset = await this.fireBlockService.createVaultAccountAsset(
        vaultId,
        assetId,
      );
    }

    if (bifurcation == 'EVM') {
      return { ...asset, vaultId };
    }
    const userInfo = {
      userId: userId,
      currency: currency,
    };

    const assetDepositAddress =
      await this.fireBlockService.generateAssetAddress(
        vaultId,
        asset?.legacyId || assetId,
        JSON.stringify(userInfo),
      );

    return { ...assetDepositAddress, vaultId };
  }

  async handleAssetWebhookCredited(payload) {
    const {
      id: webHookId,
      amount,
      destinationAddress,
      sourceAddress,
      feeInfo,
      txHash,
      status,
      destinationTag,
    } = payload;

    if (status !== 'COMPLETED') {
      return;
    }

    const destinationWallet = await this.prismaService.userWallet.findFirst({
      where: {
        address: destinationAddress,
        ...(destinationTag && { tag: destinationTag }),
      },
    });

    await this.credit({
      walletAddress: destinationWallet?.id,
      amount,
      operation: OperationType.DEPOSIT,
    });
    return;
  }

  async handleWebHookAssetWithdraw(payload) {
    const {
      status,
      sourceAddress,
      destinationAddress,
      txHash,
      networkFee,
      feeCurrency,
      feeInfo,
      amountInfo,
      blockInfo,
      amount,
      id,
      note,
    } = payload;
    if (status !== 'COMPLETED') {
      return;
    }

    const withdrawId = JSON.parse(note);

    await this.prismaService.withdraws.update({
      where: {
        id: withdrawId.withdrawId,
      },
      data: {
        sourceAddress,
        destinationAddress: destinationAddress,
        transactionHash: txHash,
        fee: networkFee,
        txid: id,
        state: WithdrawState.COMPLETED,
      },
    });
    return;
  }
}

//   // Create a Fireblocks vault for a user
//   async createUserWallet(data: CreateWalletDTO) {
//     try {
//       const vault = await fireblocks.createVaultAccount(data.userId);
//       return { vaultId: vault.id, name: vault.name };
//     } catch (error) {
//       console.error('Fireblocks error:', error);
//       throw new BadRequestException('Failed to create vault account');
//     }
//   }

//   // Create a Fireblocks vault asset
//   async createUserWalletAsset(data: CreateWalletDTO) {
//     try {
//       const asset = await fireblocks.createVaultAsset(
//         data.userId,
//         data.currency,
//       );
//       return asset;
//     } catch (error) {
//       console.error('Fireblocks error:', error);
//       throw new BadRequestException('Failed to create vault asset');
//     }
//   }

//   // Get deposit address from Fireblocks
//   async getDepositAddress(data: WalletDepositAddress) {
//     try {
//       const addresses = await fireblocks.getDepositAddresses(
//         data.vaultId,
//         data.asset,
//       );
//       if (!addresses.length) {
//         throw new NotFoundException('No deposit address found');
//       }
//       return addresses[0];
//     } catch (error) {
//       console.error('Fireblocks error:', error);
//       throw new BadRequestException('Failed to retrieve deposit address');
//     }
//   }

//   // Handle asset transactions for trades
//   async assetTransaction(payload: {
//     orderId: string;
//     matchedOrderIds: string[];
//   }) {
//     const { orderId, matchedOrderIds } = payload;

//     const mainOrder = await this.orderService.getOrderDetails(orderId);
//     if (!mainOrder) {
//       throw new NotFoundException(`Order ${orderId} not found`);
//     }

//     const matchedOrders = await Promise.all(
//       matchedOrderIds.map(async (id) => this.orderService.getOrderDetails(id)),
//     ).then((orders) => orders.filter((order) => order !== null));

//     if (!matchedOrders.length) {
//       throw new BadRequestException('No valid matched orders found');
//     }

//     const assets = [
//       { ...mainOrder, hierarchy: 'parent' },
//       ...matchedOrders.map((order) => ({ ...order, hierarchy: 'child' })),
//     ];

//     const response = [];
//     for (const asset of assets) {
//       const { userId, market, size, price, bid } = asset;
//       const [baseCurrency, quoteCurrency] = market.split('/');
//       const currency = bid ? quoteCurrency : baseCurrency;
//       const quantity = size;
//       const totalAmount = size * price;

//       const brokerage = await firstValueFrom(
//         this.grpcClients.getWalletClient().calculateBrokerage({
//           userId,
//           currencyPair: market,
//           transactionAmount: totalAmount,
//           transType: asset.orderType,
//           bid,
//         }),
//       );

//       if (!brokerage.isValidTransaction) {
//         throw new BadRequestException(
//           `Invalid transaction for order ${asset.id}`,
//         );
//       }

//       const result = await this.transferFunds({
//         orderDetails: asset,
//         totalCryptoCurrency: bid ? totalAmount / price : quantity,
//         mainOrderDetailPrice: totalAmount,
//         orderPrice: totalAmount - brokerage.brokerageAmount,
//         quantity,
//       });

//       response.push(result);
//     }

//     return response;
//   }

//   // Find or create wallets for trading pair
//   async findOrCreateWallet({
//     userId,
//     currency,
//   }: {
//     userId: string;
//     currency: string;
//   }) {
//     const [baseCurrency, quoteCurrency] = currency.split('/');
//     const walletAddresses = await Promise.all([
//       this.getUserWalletBalance(userId, baseCurrency),
//       this.getUserWalletBalance(userId, quoteCurrency),
//     ]);

//     const [baseWallet, quoteWallet] = await Promise.all(
//       walletAddresses.map(async (wallet, index) => {
//         if (!wallet.id) {
//           return firstValueFrom(
//             this.grpcClients.getWalletClient().addWallet({
//               userId,
//               currency: index === 0 ? baseCurrency : quoteCurrency,
//               amount: 0,
//             }),
//           );
//         }
//         return wallet;
//       }),
//     );

//     return {
//       parentWalletAddress: baseWallet.id,
//       childWalletAddress: quoteWallet.id,
//     };
//   }

//   // Transfer funds for a trade
//   async transferFunds(
//     orderDetails: any,
//     parentAmount: number,
//     childAmount: number,
//   ) {
//     const {
//       userId,
//       market,
//       bid,
//       id: orderId,
//       hierarchy,
//       quantity,
//       orderPrice,
//       mainOrderDetailPrice,
//     } = orderDetails;
//     const { parentWalletAddress, childWalletAddress } =
//       await this.findOrCreateWallet({
//         userId,
//         currency: market,
//       });

//     await this.transferFundParentChild({
//       orderDetails,
//       parentWalletAddress,
//       childWalletAddress,
//       parentAmount,
//       childAmount,
//     });

//     return {
//       orderId,
//       childAmount: bid ? mainOrderDetailPrice : orderPrice,
//       parentAmount: bid ? parentAmount : quantity,
//       hierarchy,
//     };
//   }

//   // Transfer funds between parent and child wallets for a trade
//   async transferFundParentChild({
//     orderDetails,
//     parentWalletAddress,
//     childWalletAddress,
//     parentAmount,
//     childAmount,
//   }: any) {
//     const { bid, orderType } = orderDetails;
//     const operation = bid ? OperationType.BUY : OperationType.SELL;

//     await Promise.all([
//       this.credit({
//         walletAddress: bid ? parentWalletAddress : childWalletAddress,
//         amount: bid ? parentAmount : childAmount,
//         operation,
//       }),
//       this.withdraw({
//         walletAddress: bid ? childWalletAddress : parentWalletAddress,
//         amount: bid ? childAmount : parentAmount,
//         operation,
//       }),
//     ]);
//   }
// }

// import { Injectable } from '@nestjs/common';
// import { firstValueFrom } from 'rxjs';
// import { fireblocks } from 'src/common/fireblocks';
// import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
// import { CreateWalletDTO, WalletDepositAddress } from './wallet.DTO';
// import { PagedVaultAccountsRequestFilters } from 'fireblocks-sdk';
// import { ConfigService } from 'src/config/config.service';
// import { OrderService } from 'src/orders/order.service';
// import { ResponseService } from 'src/response/response.service';

// @Injectable()
// export class WalletService {
//   constructor(
//     private readonly grpcClients: GrpcClientsService,
//     private readonly configService: ConfigService,
//     private readonly orderService: OrderService,
//   ) {}

//   async getUserWalletBalance(userId, currency) {
//     const userWalletBalance: any = await firstValueFrom(
//       this.grpcClients.getWalletClient().balance({ userId, currency }),
//     );

//     if (!userWalletBalance?.id!) {
//       return {};
//     }

//     return userWalletBalance;
//   }

//   async getWalletDetails(userId) {
//     const { userWalletInfo }: any = await firstValueFrom(
//       this.grpcClients.getWalletClient().getWalletDetails({ userId }),
//     );

//     if (!userWalletInfo) {
//       return [];
//     }

//     const orders: any = await this.orderService.getOrders(userId);

//     const filteredOrders = orders.all.filter(
//       (order) =>
//         order?.displayStatus === 'PARTIAL' || order?.displaStatus === 'PENDING',
//     );

//     const priceDeduction = this.getPriceDistribution(filteredOrders);

//     const updatedWalletInfo = userWalletInfo.map((order) => {
//       const amount = order.maxBalance;
//       delete order.maxBalance;
//       return {
//         ...order,
//         amount: amount || 0,
//         lockedAmount: priceDeduction[order.currency] || 0,
//       };
//     });

//     return updatedWalletInfo;
//   }

//   getPriceDistribution(orders) {
//     const coinsPriceDistribution = {};

//     for (const order of orders) {
//       const { market, size, price } = order;

//       const [baseCoin, quoteCoin] = market.split('/');

//       const baseCoinAmount = size;

//       const quoteCoinAmount = size * price;

//       if (!coinsPriceDistribution[baseCoin]) {
//         coinsPriceDistribution[baseCoin] = size;
//       } else {
//         coinsPriceDistribution[baseCoin] += baseCoinAmount;
//       }

//       if (!coinsPriceDistribution[quoteCoin]) {
//         coinsPriceDistribution[quoteCoin] = quoteCoinAmount;
//       } else {
//         coinsPriceDistribution[quoteCoin] += quoteCoinAmount;
//       }
//     }

//     return coinsPriceDistribution;
//   }

//   async addUserWallet({ userId, currency, amount }) {
//     const data = await firstValueFrom(
//       this.grpcClients
//         .getWalletClient()
//         .addWallet({ userId, currency, amount }),
//     );
//     return data;
//   }

//   async credit({ walletAddress, amount, operation = 'DEPOSIT' }) {
//     const data: any = await firstValueFrom(
//       this.grpcClients
//         .getWalletClient()
//         .deposite({ walletAddress, amount, operation }),
//     );

//     if (!data.id) {
//       return {};
//     }
//     return data;
//   }

//   async withdraw({ walletAddress, amount, operation = 'WITHDRAW' }) {
//     const data: any = await firstValueFrom(
//       this.grpcClients
//         .getWalletClient()
//         .withdraw({ walletAddress, amount, operation }),
//     );

//     if (!data.id) {
//       return {};
//     }

//     return data;
//   }

//   async createUserWallet(data: CreateWalletDTO) {
//     try {
//       // const vault = await fireblocks.createVaultAccount(data.userId);
//       // // const allAssets = await fireblocks.getSupportedAssets();
//       // // console.log(allAssets);
//       // console.log(vault);
//       // const result = await fireblocks.activateVaultAsset(vault.id, "BTC_TEST");
//       // console.log(result)

//       //       const assets = await fireblocks.getSupportedAssets();
//       // const usdtAssets = assets.filter(a => a.id.includes('_TEST'));
//       // console.log(usdtAssets.map(a => a.id));

//       const flt: PagedVaultAccountsRequestFilters = {
//         orderBy: 'ASC',
//       };
//       const vaults = await fireblocks.getVaultAccountsWithPageInfo(flt);
//       // const assets = await fireblocks.getAssetWallets()
//       return vaults;
//     } catch (ex) {
//       console.error('Fireblocks error:', ex);
//     }
//   }

//   async createUserWalletAsset(data: CreateWalletDTO) {
//     try {
//       const vault = await fireblocks.createVaultAsset(data.userId, data.userId);
//       console.log(vault);
//       return vault;
//     } catch (ex) {
//       console.error('Fireblocks error:', ex);
//     }
//   }

//   async getDepositAddress(data: WalletDepositAddress) {
//     try {
//       const addresses = await fireblocks.getDepositAddresses(
//         data.vaultId,
//         data.asset,
//       );
//       console.log(addresses);
//       return addresses[0]; // Default deposit address
//     } catch (ex) {
//       console.error('Fireblocks error:', ex);
//     }
//   }

// }
// https://ad52223678a0.ngrok-free.app/wallet/webHooks
