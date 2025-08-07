// src/mfa/mfa.service.ts
import * as speakeasy from 'speakeasy';
import * as qrcode from 'qrcode';
import { Injectable } from '@nestjs/common';

@Injectable()
export class MfaService {
  generateSecret(email: string) {
    const secret = speakeasy.generateSecret({
      name: `Exchange (${email})`,
    });

    return secret;
  }

  async generateQRCode(otpauthUrl: string) {
    return await qrcode.toDataURL(otpauthUrl);
  }

  verifyToken(secret: string, token: string) {
    return speakeasy.totp.verify({
      secret,
      encoding: 'ascii',
      token,
      window: 1, // allows +/- 30s clock drift
    });
  }
}
