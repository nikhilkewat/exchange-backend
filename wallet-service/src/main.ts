import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';

// async function bootstrap() {
//   const app = await NestFactory.create(AppModule);
//   await app.listen(process.env.PORT ?? 3000);

// }
// bootstrap();

// async function bootstrap() {
//   const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
//     logger: ['error', 'warn'],
//     transport: Transport.GRPC,
//     options: {
//       package: 'wallet',
//       protoPath: join(__dirname, '../../shared/proto/wallet.proto'),
//       url: '0.0.0.0:5006',
//     },
//   });

//   await app.listen();
//   console.log('💸⚙️ Wallet microservice running on port 5006');
async function bootstrap() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(
    AppModule,
    {
      transport: Transport.GRPC,
      options: {
        package: 'wallet',
        protoPath: join(__dirname, '../../shared/proto/wallet.proto'),
        url: `0.0.0.0:5007`,
      },
    },
  );

  await app.listen();
  console.log('💸⚙️ Wallet microservice running on port 5007');
}
bootstrap();
