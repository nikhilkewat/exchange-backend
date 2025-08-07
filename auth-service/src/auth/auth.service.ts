import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { LoginEmailPassword, Register } from './auth.type';

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}

  async generateToken(payload: { sub: string; email: string }) {
    const token = this.jwtService.sign(payload);
    return { accessToken: token };
  }
}
