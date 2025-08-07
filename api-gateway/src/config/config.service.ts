import { Injectable } from '@nestjs/common';
import { PrismaService } from 'llt-migrations';

@Injectable()
export class ConfigService {
  constructor(private readonly prismaService: PrismaService) {}

  async getConfigValue() {
    const appConfigs = await this.prismaService.appConfig.findMany();

    const config = {};
    for (const appConfig of appConfigs) {
      const { key, value, type } = appConfig;
      if (type === 'STRING') {
        config[key] = value;
      }

      if (type === 'NUMBER') {
        config[key] = Number(value);
      }
    }

    return config;
  }

  async getConfigkeyValue(configKey) {
    try {
      let appConfig = await this.prismaService.appConfig.findFirst({
        where: {
          key: configKey,
        },
      });

      const config = {};
      const { key, value, type }: any = appConfig;
      if (type === 'STRING') {
        config[key] = value;
      }

      if (type === 'NUMBER') {
        config[key] = Number(value);
      }

      console.log('config', { config, isValidConfig: true });

      return { key: key, value: config[key], isValidConfig: true };
    } catch (error) {
      return { value: null };
    }
  }
}
