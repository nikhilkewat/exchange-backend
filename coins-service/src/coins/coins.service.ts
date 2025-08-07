import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { GetCoinsParams } from './coins.DTO';
import { PrismaService } from 'llt-migrations';
import { Prisma } from '@prisma/client';

interface CreateCoinPayload {
  name?: string;
  bifurcation?: string;
  nameId?: string;
  symbol?: string;
  priceUsd?: string;
  coinId?: bigint | string;
  contractAddress?: string;
  descriptionId?: string;
  imageUrl?: string;
  blockchainSites?: string;
  platformDecimals?: string;
  chain?: string;
  depositFee?: number;
  withdrawFee?: number;
  minDepositAmount?: number;
  minWithdrawAmount?: number;
  precision?: number;
  blockchainKey?: string;
}

@Injectable()
export class CoinService {
  constructor(
    private readonly httpService: HttpService,
    private readonly prismaService: PrismaService,
  ) {}

  async syncCoinDetailsOneTime(data) {
    const coins = await this.prismaService.coins.findMany({
      where: {
        coinDetails: { none: {} },
      },
    });
    for (const coin of coins) {
      try {
        await this.syncCoinDetails(coin);
      } catch (error) {
        console.log(error);
      }
    }

    return 'sync Complete';
  }

  async getAllCoins(params: GetCoinsParams) {
    const url = `https://api.coinlore.net/api/tickers/?start=${params.start}&limit=${params.limit}`;
    const {
      data: { data },
    } = await firstValueFrom(this.httpService.get(url));
    let coins = this.serializeResponse(data);

    // coins = await this.syncCoin(coins);

    let orderBy: any[] = [];
    let where: any = {
      isVisible: true,
      deletedAt: null,
    };

    if (params.type === 'hotCoins') {
      orderBy = [{ volume: 'desc' }];
    }

    if (params.type === 'topGainer') {
      orderBy = [
        {
          percentChange24h: 'desc',
        },
      ];
    }

    if (params.type === 'toplosers') {
      orderBy = [
        {
          percentChange24h: 'asc',
        },
      ];
    }

    if (params.type === 'topVolume') {
      orderBy = [{ volume: 'desc' }];
    }

    if (params.type === 'newListing') {
      orderBy = [{ createdAt: 'desc' }];
    }

    const query = {
      where,
      include: {
        tradingGroupQuote: true,
      },

      take: params.limit || 100,
      skip: params.start ? Number(params.start) : 0,
    };

    if (orderBy.length > 0) {
      query['orderBy'] = orderBy;
    }

    let payload = await this.prismaService.coins.findMany(query);

    if (
      params.type === 'hotCoins' ||
      params.type === 'topGainer' ||
      params.type === 'toplosers'
    ) {
      payload = payload.sort((a, b) => {
        const aChange = parseFloat(a.percentChange24h || '0');
        const bChange = parseFloat(b.percentChange24h || '0');
        return params.type === 'toplosers'
          ? aChange - bChange
          : bChange - aChange;
      });
    }

    if (params.type === 'hotCoins') {
      payload = payload
        .map((coin) => ({
          ...coin,
          hotScore:
            (coin.volume || 1000) *
            Math.abs(parseFloat(coin.percentChange24h || '0')),
        }))
        .sort((a, b) => b.hotScore - a.hotScore);
    }

    return payload;
  }

  async getCoinDetail(coinId: any) {
    const coinDetail = await this.prismaService.coins.findUnique({
      where: {
        id: coinId.coinId,
      },
    });
    if (!coinDetail) {
      return;
    }
    // const url = `https://api.coinlore.net/api/ticker/?id=${coinDetail.coinId}`;
    // const { data } = await firstValueFrom(this.httpService.get(url));
    // let coin = this.serializeResponse(data);
    // coin = await this.syncCoin(coin);
    return coinDetail;
  }

  async getSymbolDetail(symbol) {
    const coinDetail = await this.prismaService.coins.findFirst({
      where: {
        symbol,
      },
    });

    if (!coinDetail) {
      return;
    }

    // const url = `https://api.coinlore.net/api/ticker/?id=${coinDetail.coinId}`;
    // const { data } = await firstValueFrom(this.httpService.get(url));
    // console.log('data', data);
    // let coin = this.serializeResponse(data);
    // coin = await this.syncCoin(coin);

    // console.log('COIN Service', coin);
    return coinDetail;
  }

  async archiveCoin(coinId) {
    return this.prismaService.coins.update({
      where: {
        id: coinId,
      },
      data: {
        isVisible: false,
      },
    });
  }

  serializeResponse(data) {
    const coins: any[] = data.map((coin: any) => ({
      coinId: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      priceUsd: coin.price_usd,
      percentChange24h: coin.percent_change_24h,
      marketCapUsd: coin.market_cap_usd,
      volume24: String(coin.volume24),
      nameId: coin.nameid,
      rank: coin.rank,
      percentChange1h: coin.percent_change_1h,
      percentChange7d: coin.percent_change_7d,
      priceBtc: coin.price_btc,
      volume24a: String(coin.volume24a),
    }));
    return coins;
  }

  async syncCoin(coins: any[]) {
    const existIngCoins: any[] = [];
    for (const coin of coins) {
      const data = await this.prismaService.coins.upsert({
        create: coin,
        update: coin,
        where: {
          coinId: coin.coinId,
        },
      });
      if (data.isVisible) {
        existIngCoins.push(data);
      }
    }

    return existIngCoins;
  }

  swapString(checkStr: string) {
    const permutatonTerms = checkStr.split('/');
    return `${permutatonTerms[1]}/${permutatonTerms[0]}`;
  }

  async isCoinTransactionValid(coinStr: string) {
    const data = await this.prismaService.tradingGroup.findUnique({
      where: {
        name: coinStr,
      },
    });

    if (data) {
      return true;
    }
    return false;
  }

  async _allowedPairs() {
    const tradingGroup = await this.prismaService.tradingGroup.findMany({
      include: {
        baseCoin: {},
        quoteCoin: {},
      },
    });

    const response: any[] = [];
    // const groupedPairs = new Map();

    for (const item of tradingGroup) {
      const { id, baseCoin, quoteCoin } = item;
      response.push();
      const {
        priceUsd: basePriceUsd,
        name: baseCoinStr,
        symbol: baseSymbol,
      } = baseCoin;
      const {
        priceUsd: quotePriceUsd,
        name: quoteCoinStr,
        symbol: quoteSymbol,
      } = quoteCoin;

      //       multiplier: String(
      //   parseFloat(quotePriceUsd || '') / parseFloat(basePriceUsd || ''),
      // ),

      //   if (!quoteCoin || !baseCoin) {
      //     continue;
      //   }

      //   if (!groupedPairs.has(baseSymbol)) {
      //     groupedPairs.set(baseSymbol, {
      //       parentCoin: baseSymbol,
      //       price: basePriceUsd,
      //       id,
      //       coins: [],
      //     });
      //   }

      //   const baseCoins = groupedPairs.get(baseSymbol).coins;
      //   if (!baseCoins.some((coin: any) => coin.symbol === quoteSymbol)) {
      //     baseCoins.push({
      //       priceUsd: quotePriceUsd,
      //       name: quoteCoinStr,
      //       symbol: quoteSymbol,
      //       multiplier: String(
      //         parseFloat(quotePriceUsd || '') / parseFloat(basePriceUsd || ''),
      //       ),
      //     });
      //   }

      //   if (!groupedPairs.has(quoteSymbol)) {
      //     groupedPairs.set(quoteSymbol, {
      //       parentCoin: quoteSymbol,
      //       price: quotePriceUsd,
      //       id,
      //       coins: [],
      //     });
      //   }

      //   const quoteCoins = groupedPairs.get(quoteSymbol).coins;
      //   if (!quoteCoins.some((coin: any) => coin.symbol === baseSymbol)) {
      //     quoteCoins.push({
      //       priceUsd: basePriceUsd,
      //       name: baseCoinStr,
      //       symbol: baseSymbol,
      //       multiplier: String(
      //         parseFloat(basePriceUsd || '') / parseFloat(quotePriceUsd || ''),
      //       ),
      //     });
      //   }
    }

    // response.push(...groupedPairs.values());

    // console.log(JSON.stringify(response, null, 2));
    return response;
  }

  async getLatestMarketOrder(market: string) {
    try {
      const url = 'https://api.ratskingdom.com/orders/geLatestMarketOrder';
      const response = await firstValueFrom(
        this.httpService.get(url, {
          headers: {
            'Content-Type': 'application/json',
          },
          data: {
            market,
          },
        }),
      );

      return response?.data;
    } catch (error) {
      throw new Error(`Failed to fetch market order: ${error.message}`);
    }
  }

  async allowedPairs() {
    const _data = await this.prismaService.tradingGroup.findMany();
    const _uniquebase = [...new Set(_data.map((x) => x.baseCoinId))];
    const coins = await Promise.all(
      _uniquebase.map(async (x) => {
        const _base = await this.prismaService.coins.findFirst({
          where: { id: x },
        });
        const child = await this.prismaService.tradingGroup.findMany({
          where: { baseCoinId: x },
          include: {
            quoteCoin: {
              select: {
                priceUsd: true,
                id: true,
                symbol: true,
              },
            },
          },
        });
        return {
          symbol: _base?.symbol,
          parentCoin: _base?.symbol,
          id: _base?.id,
          name: _base?.name,
          price: _base?.priceUsd,
          coins: child,
        };
      }),
    );

    return Promise.all(
      coins.map(async (coin) => {
        const childCoinPromises = coin.coins.flat().map(async (coinChild) => {
          const { quoteCoin, createdAt, updatedAt, deletedAt, ...other } =
            coinChild;
          const { name } = other;

          const lastTransactionData = await this.getLatestMarketOrder(name);

          const { price: tradePrice } = lastTransactionData;

          return {
            ...other,
            ...quoteCoin,
            priceUsd: tradePrice || quoteCoin.priceUsd,
          };
        });

        const childCoins = await Promise.all(childCoinPromises);

        return {
          ...coin,
          coins: childCoins,
        };
      }),
    );
  }

  serializedResponse(baseCoinPrice, coins) {
    const response: any[] = [];

    for (const { priceUsd, name, symbol } of coins) {
      let multiplier = parseFloat(priceUsd) / baseCoinPrice;
      const payload = {
        priceUsd,
        name,
        symbol,
        multiplier: String(multiplier),
      };
      response.push(payload);
    }

    return response;
  }

  async syncCoinDetails(coin) {
    const { id, nameId } = coin;

    const url = `https://api.coingecko.com/api/v3/coins/${nameId}`;
    const { data } = await firstValueFrom(
      this.httpService.get(url, {
        headers: {
          accept: 'application/json',
          'x-cg-demo-api-key': 'CG-X1CcQ7ggR7yBhmwYNVTwyqRe',
        },
      }),
    );

    const {
      detail_platforms,
      links,
      image,
      contract_address: contractAddress,
      id: assetPlatformId,
      description,
    } = data;

    const promises: any[] = [];

    if (image && typeof image === 'object') {
      promises.push(this.insertImages(id, image));
    }

    if (links?.blockchain_site?.length > 0) {
      promises.push(this.insertLinks(id, links));
    }

    if (contractAddress) {
      promises.push(this.insertContractAddress(id, contractAddress));
    }

    if (assetPlatformId) {
      promises.push(this.insertAssetPlatformId(id, assetPlatformId));
    }

    if (description?.en) {
      promises.push(this.insertDescription(id, description?.en));
    }

    await Promise.all(promises);
    console.log(`Successfully inserted details for coinId: ${id}`);
  }

  async insertImages(coinId: string, images) {
    const payload: any[] = [];
    for (const image in images) {
      payload.push({
        coinId,
        imageUrl: images[image],
      });
    }
    return this.prismaService.coinDetails.createMany({
      data: payload,
    });
  }

  async insertPlatformContractAddress(coinId: string, platformsDetails) {
    const payload: any[] = [];

    for (const platformDetail in platformsDetails) {
      const { decimal_place: decimals, contract_address: contractAddress } =
        platformsDetails[platformDetail];

      if (contractAddress || decimals) {
        payload.push({
          coinId,
          platformContractAddress: contractAddress,
          platformDecimals: String(decimals),
          chain: platformDetail,
        });
      }
    }

    return this.prismaService.coinDetails.createMany({
      data: payload,
    });
  }

  async insertLinks(coinId, links) {
    const { blockchain_site } = links;
    const payload: any[] = [];
    for (const link of blockchain_site) {
      payload.push({
        coinId,
        blockCainSites: link,
      });
    }
    return this.prismaService.coinDetails.createMany({
      data: payload,
    });
  }

  async insertContractAddress(coinId, contractAddress) {
    return this.prismaService.coinDetails.create({
      data: {
        coinId,
        contractAddress,
      },
    });
  }

  async insertAssetPlatformId(coinId, assetPlatformId) {
    return this.prismaService.coinDetails.create({
      data: {
        coinId,
        assetPlatformId,
      },
    });
  }

  async insertCoinSmartContractId(coinId, smartContractId) {
    return this.prismaService.coinDetails.create({
      data: {
        coinId,
        contractAddress: smartContractId,
      },
    });
  }

  async insertDescription(coinId, description) {
    return this.prismaService.coinDetails.create({
      data: {
        coinId,
        descriptionId: description,
      },
    });
  }

  async createCoin(payload: CreateCoinPayload) {
    const coinData: any = {
      isVisible: true,
    };
    const coinDetailData: any = {};

    if (payload.name !== undefined) coinData.name = payload.name;
    if (payload.symbol !== undefined) coinData.symbol = payload.symbol;
    if (payload.priceUsd !== undefined) coinData.priceUsd = payload.priceUsd;
    if (payload.coinId !== undefined) {
      coinData.coinId =
        typeof payload.coinId === 'string'
          ? BigInt(payload.coinId)
          : payload.coinId;
    }

    if (payload.depositFee !== undefined)
      coinData.depositFee = payload.depositFee;
    if (payload.withdrawFee !== undefined)
      coinData.withdrawFee = payload.withdrawFee;
    if (payload.minDepositAmount !== undefined)
      coinData.minDepositAmount = payload.minDepositAmount;
    if (payload.minWithdrawAmount !== undefined)
      coinData.minWithdrawAmount = payload.minWithdrawAmount;
    if (payload.precision !== undefined) coinData.precision = payload.precision;
    if (payload.nameId !== undefined) coinData.nameId = payload.nameId;
    if (payload.blockchainKey !== undefined)
      if (coinData.coinId) {
        const existingCoin = await this.prismaService.coins.findUnique({
          where: { coinId: coinData.coinId },
        });
        if (existingCoin) {
          throw new Error(`Coin with coinId ${coinData.coinId} already exists`);
        }
      }
    if (payload.bifurcation !== undefined) {
      coinData.bifurcation = payload.bifurcation;
    }

    const coin = await this.prismaService.coins.create({
      data: coinData,
    });

    coinDetailData.coinId = coin.id;
    if (payload.contractAddress !== undefined)
      coinDetailData.contractAddress = payload.contractAddress;
    if (payload.descriptionId !== undefined)
      coinDetailData.descriptionId = payload.descriptionId;
    if (payload.imageUrl !== undefined)
      coinDetailData.imageUrl = payload.imageUrl;
    if (payload.blockchainSites !== undefined)
      coinDetailData.blockCainSites = payload.blockchainSites;
    if (payload.platformDecimals !== undefined)
      coinDetailData.platformDecimals = payload.platformDecimals;
    if (payload.chain !== undefined) coinDetailData.chain = payload.chain;

    let coinDetail;
    if (Object.keys(coinDetailData).length > 1) {
      coinDetail = await this.prismaService.coinDetails.create({
        data: coinDetailData,
      });
    }

    return coin.id;
  }
}
