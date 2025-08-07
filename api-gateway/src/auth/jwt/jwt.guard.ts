import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from 'src/decorators/roles.decorators';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { firstValueFrom } from 'rxjs';
import { UserService } from 'src/user/user.service';

@Injectable()
export class JwtAuthGuard {
  constructor(
    private jwtService: JwtService,
    private readonly reflector: Reflector,
    private readonly grpcClients: GrpcClientsService,
    private readonly userService: UserService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const authHeader = req.headers['authorization'];

    const webHookFirBlockSignature = req.headers['fireblocks-signature'];

    const webHookSignature = req.headers['x-webhook-secret'];

    console.log('webHookSignature', webHookSignature);

    // console.log(req);
    // console.log('apiSignature', webHookSignature);

    if (!authHeader && !webHookSignature && !webHookFirBlockSignature) {
      throw new UnauthorizedException('No token provided');
    }
    if (webHookSignature) {
      return true;
    }

    if (webHookFirBlockSignature) {
      return true;
    }

    const token = authHeader?.split(' ')[1];
    // if (!token) throw new UnauthorizedException('No token provided');

    // try {
    const payload = await this.jwtService.verifyAsync(token || '', {
      secret: 'topscerete',
    });

    const userId = payload.sub;

    const data: any = await firstValueFrom(
      this.grpcClients.getUserClient().user_roles({ userId: userId || '' }),
    );

    if (!Object.keys(data).includes('roles')) {
      return false;
    }

    const { roles }: any = data;

    req['user'] = payload;

    console.log(
      requiredRoles.some((role) => roles.includes(role)) || webHookSignature
        ? true
        : false,
    );
    return requiredRoles.some((role) => roles.includes(role)) ||
      webHookSignature
      ? true
      : false;
    // } catch (err) {
    //   throw new UnauthorizedException('Invalid token');
    // }
  }
}
