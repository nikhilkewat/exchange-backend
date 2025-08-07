import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { AuthService } from './auth.service';
import { join } from 'path';
import { firstValueFrom } from 'rxjs';

@Controller('auth')
export class AuthController {
  private userClient: ClientProxy;

  constructor(private readonly authService: AuthService) {
    this.userClient = ClientProxyFactory.create({
      transport: Transport.TCP,
      options: { host: '127.0.0.1', port: 3002 },
    });
  }

  @Get('google')
  @UseGuards(AuthGuard('google'))
  async googleAuth() {}

  @Get('google/redirect')
  @UseGuards(AuthGuard('google'))
  async googleRedirect(@Req() req: any) {
    const socialUser = req.user;

    const user = await firstValueFrom(
      this.userClient.send('user_social_login', socialUser),
    );
    return user;
  }

  @Get(':id')
  async getUser(@Param('id') id: string) {
    return await this.authService.findUser(id);
  }

  @Post('setup_mfa')
  async setup(@Body('email') email: string) {
    const res = await this.authService.setup_mfa(email);

    return res;
  }

  @Post('verify_mfa')
  async verify(@Body() body: { token: string; asciiSecret: string }) {
    const isVerified = this.authService.verify_mfa(body);
    return { isVerified };
  }
}
