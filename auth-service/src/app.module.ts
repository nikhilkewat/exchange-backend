import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { MfaModule } from './mfa/mfa.module';
import { MfaController } from './mfa/mfa.controller';
import { MfaService } from './mfa/mfa.service';
import { ConfigModule } from '@nestjs/config';
import { join } from 'path';

@Module({
  imports: [
    AuthModule,
    MfaModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: join(__dirname, '../.env'),
    }),
  ],
  controllers: [MfaController],
  providers: [MfaService],
})
export class AppModule {}
