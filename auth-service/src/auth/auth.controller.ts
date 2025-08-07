import { Controller } from '@nestjs/common';
import { GrpcMethod, MessagePattern } from '@nestjs/microservices';
import { AuthService } from './auth.service';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @GrpcMethod('auth_service', 'login')
  async login(data: { id: string; email: string }) {
    const token = await this.authService.generateToken({
      sub: data.id,
      email: data.email,
    });

    return token;
  }
}
