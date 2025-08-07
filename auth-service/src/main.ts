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
        package: 'auth',
        protoPath: join(__dirname, '../../shared/proto/auth.proto'),
        url: `0.0.0.0:5003`,
      },
    },
  );

  await app.listen();
  console.log('👨🏼‍💻 Auth microservice running on port 5003');
}
bootstrap();
