// src/mfa/mfa.controller.ts
import { Body, Controller, Post } from '@nestjs/common';
import { MfaService } from './mfa.service';
import { GrpcMethod } from '@nestjs/microservices';

@Controller('mfa')
export class MfaController {
  constructor(private readonly mfaService: MfaService) {}


  @GrpcMethod('auth_service', 'setup_mfa')
  async setup(email: string) {
    const secret = this.mfaService.generateSecret(email);
    const qr = await this.mfaService.generateQRCode(secret.otpauth_url);

    return {
      qrCodeUrl: qr,
      asciiSecret: secret.ascii,
    };
  }


@GrpcMethod('auth_service', 'verify_mfa')
  async verify(body: { token: string; asciiSecret: string }) {
    const isVerified = this.mfaService.verifyToken(body.asciiSecret, body.token);
    return { isVerified };
  }
}
