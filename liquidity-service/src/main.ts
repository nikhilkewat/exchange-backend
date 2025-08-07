import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';

async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    AppModule,
    {
      logger: ['error', 'warn'],
      transport: Transport.GRPC,
      options: {
        package: 'liquidity',
        protoPath: join(__dirname, '../../shared/proto/liquidity.proto'),
        url: '0.0.0.0:5005',
      },
    },
  );

  await app.listen();
  console.log('🚀 Liquidity microservice running on port 5005');
}
bootstrap();
