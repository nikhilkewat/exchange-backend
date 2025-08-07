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
        package: 'user',
        protoPath: join(__dirname, '../../shared/proto/user.proto'),
        url: `0.0.0.0:5002`,
      },
    },
  );

  // console.log(join(__dirname, '../../shared/proto/user.proto'));

  await app.listen();
  console.log('👦🏻 User microservice running on port 5002');
}
bootstrap();
