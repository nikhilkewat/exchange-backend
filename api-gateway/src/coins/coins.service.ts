import { Injectable } from '@nestjs/common';
import { CreateCoinPayload, GetCoinsParams } from '@rk/shared-types';
import { PrismaService } from 'llt-migrations';
import { firstValueFrom } from 'rxjs';
import { FireblocksService } from 'src/fireblocks/fireblocks.service';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';

@Injectable()
export class CoinService {
  constructor(
    private readonly grpcClients: GrpcClientsService,
    private readonly prismaService: PrismaService,
    private readonly fireBlockService: FireblocksService,
  ) {}

  async getCoins() {
    const { response }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().CoinSupport({
        limit: 10,
        page: 1,
      }),
    );

    return response ?? [];
  }

  async getAllCoins(coinsPram: GetCoinsParams) {
    const { coins }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().GetAllCoins({
        limit: coinsPram.limit,
        start: coinsPram.start,
        type: coinsPram.type,
      }),
    );
    const updatedCoinPayload = coins.map((coin) => ({
      ...coin,
      tradingGroupQuote: coin.tradingGroupQuote || [],
    }));

    return { coins: updatedCoinPayload || [] };
  }

  async getCoinDetails(coinId: string) {
    const { coin }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().GetCoinDetail({ coinId }),
    );

    return coin;
  }

  async archiveCoin(coinId) {
    const { coin }: any = await firstValueFrom(
      this.grpcClients.getCoinClient().ArchiveCoin({ coinId }),
    );
    return coin;
  }

  async syncCoinDetails(sync) {
    const data = await firstValueFrom(
      this.grpcClients.getCoinClient().SyncCoinDetails({ sync }),
    );

    return data;
  }

  async createCoins(payload: CreateCoinPayload) {
    const [coin, fireBlockAsset]: any = await Promise.all([
      firstValueFrom(this.grpcClients.getCoinClient().CreateCoin(payload)),
      this.fireBlockService.registerAsset(
        payload.chain,
        payload.contractAddress,
        payload.symbol,
      ),
    ]);

    await this.prismaService.coins.update({
      where: {
        id: coin.response,
      },
      data: {
        fireBlocksLegacyId: fireBlockAsset?.legacyId,
        fireBlockSymbol: fireBlockAsset?.onchain?.symbol,
        fireBlockAssetName: fireBlockAsset?.onchain?.name,
        fireBlocksAssetDecimals: fireBlockAsset?.onchain?.decimals,
        fireBlocksMetaData: fireBlockAsset?.metadata,
        chain: payload.chain,
        contractAddress: payload.contractAddress,
      },
    });

    return coin;
  }

  async createPair({ primaryCoinId, secondaryCoinIds }) {
    const [primaryCoinDetails, secondaryCoinDetails] = await Promise.all([
      this.prismaService.coins.findUnique({
        where: {
          id: primaryCoinId,
        },
      }),
      this.prismaService.coins.findMany({
        where: {
          id: { in: secondaryCoinIds },
        },
      }),
    ]);

    if (!primaryCoinDetails || !secondaryCoinDetails.length) {
      return `Coins Not Found`;
    }

    for (const coin of secondaryCoinDetails) {
      let coinStr = `${coin.symbol}/${primaryCoinDetails.symbol}`;

      let existingDetails = await this.prismaService.tradingGroup.findFirst({
        where: { name: coinStr },
      });
      if (!existingDetails) {
        await this.prismaService.tradingGroup.create({
          data: {
            name: coinStr,
            baseCoinId: primaryCoinDetails.id,
            quoteCoinId: coin.id,
          },
        });
      }

      // coinStr = `${coin.symbol}/${primaryCoinDetails.symbol}`;
      // existingDetails = await this.prismaService.tradingGroup.findFirst({
      //   where: { name: coinStr },
      // });
      // if (!existingDetails) {
      //   await this.prismaService.tradingGroup.create({
      //     data: {
      //       name: coinStr,
      //       baseCoinId: coin.id,
      //       quoteCoinId: primaryCoinDetails.id,
      //     },
      //   });
      // }
    }

    return `Pair created`;
  }
}
