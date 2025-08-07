import { NestFactory } from '@nestjs/core';
import { SocketModule } from './app.module';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { join } from 'path';

async function bootstrap() {
  // 1. Create the HTTP server to serve WebSocket (Socket.IO)
  const app = await NestFactory.create(SocketModule);

  console.log('🌐 WebSocket server running on port 5010');

  // 2. Attach gRPC microservice (for internal service-to-service calls)
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.GRPC,
    options: {
      package: 'websocket', // 👈 this should match your .proto
      protoPath: join(__dirname, '../../shared/proto/websocket.proto'),
      url: '0.0.0.0:5008',
      // loader: {
      //   includeDirs: [
      //     join(__dirname, '../../node_modules/google-proto-files'),
      //     join(__dirname, '../../shared/proto'),
      //   ],
      // },
    },
  });

  await app.startAllMicroservices();
  await app.listen(5010);
  // await grpcMicroservice.listen();
  console.log('⚙️ gRPC microservice running on port 5008');
}
bootstrap();
