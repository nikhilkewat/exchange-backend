import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { SwaggerTheme, SwaggerThemeNameEnum } from 'swagger-themes';
import { AppModule } from './app.module';
import { Transport } from '@nestjs/microservices';
import * as dotenv from 'dotenv';
import { Get, Res, ValidationPipe } from '@nestjs/common';
import { join } from 'path';
import * as cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import { warn } from 'console';
import { socketApp } from './socketServer/SocketApp';
import { SocketService } from './services/SocketService';
import { createServer } from 'http';
import { initMarket } from './socketServer/Methods';

async function bootstrap() {
  dotenv.config({ path: join(__dirname, '../.env') });
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
  });

  app.enableCors();
  app.use(helmet());
  app.use(compression());
  app.connectMicroservice({
    transport: Transport.TCP,
    options: {
      host: '127.0.0.1',
      port: 5001,
    },
  });

  // const socketPort = 5010;
  // const server = createServer(socketApp);
  // const socketService = new SocketService(server);
  // server.listen(socketPort);

  //**
  //**This ValidationPipe is for automatically validating incoming request payloads against the DTO classes using decorators from the class-validator package.*/
  // ! Benefits
  //? 1. Automatic Validation
  //? 2. Security (It prevents users from sending extra unwanted fields).
  //  */
  // app.useGlobalPipes(new ValidationPipe({
  //   whitelist: true,  // Remove extra properties
  //   forbidNonWhitelisted: false,  // Throw error if extra properties found
  //   transform: true, // Automatically transform types
  // }));

  const docconfig = new DocumentBuilder()
    .setTitle('RKD Exchange System')
    // .setDescription('The cats API description')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, docconfig);

  const theme = new SwaggerTheme();
  let themeCss = theme.getBuffer(SwaggerThemeNameEnum.DRACULA);
  //themeCss += '\n.swagger-ui section.models { visibility: hidden;}';
  themeCss +=
    '\n.swagger-ui .topbar { background-color:rgba(40, 51, 78,1); position: fixed;top: 0; width: 100%;}';
  themeCss += `\n.topbar-wrapper img {content:url(\'https://demo.RKD.com/static/media/RKDlogo.png\'); width:200px; height:auto;}`;
  themeCss += `.swagger-ui { .scheme-container { 
              padding:15px 0;
            } 
            .info {    margin: 60px 0 0;}
            .title {
              font-size:20px !important;
            }
            .opblock-tag {
              padding: unset!important;
            }
          }`;

  const options = {
    explorer: false,
    customCss: themeCss,
    customSiteTitle: 'RKD Exchange API',
    persistAuthorization: true, //// this helps to retain the token even after refreshing the (swagger UI web page)
    uiConfig: {
      defaultModelsExpandDepth: -1,
    },
    swaggerOptions: {
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
  };

  SwaggerModule.setup('docs', app, document, options);
  const port = 5000;

  await app.startAllMicroservices();
  app.use(cookieParser());
  await app.listen(process.env.PORT ?? 5000);
  console.log(`API Gateway is running on port ${process.env.PORT ?? 5000}`);
  console.log(`API Document url : http://localhost:${port}/docs`);
  // initMarket(socketService);
}
bootstrap();
