import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { User, UserLogin, UserResponse } from '@rk/shared-types';
import { firstValueFrom } from 'rxjs';
import { ApproveKyc, RegisterUserDto, UploadKYCDocParams } from './userDTO';
import { GrpcClientsService } from 'src/libs/grpc-clients/grpc-clients.service';
import { Order, OrderType } from 'src/orders/orderDTO';
import { PrismaService } from 'llt-migrations';
import * as moment from 'moment';

@Injectable()
export class UserService {
  constructor(
    private readonly grpcClients: GrpcClientsService,
    private readonly prisma: PrismaService,
  ) {}

  grpc_register(data: RegisterUserDto) {
    return firstValueFrom(this.grpcClients.getUserClient().register(data));
  }

  async grpc_login(data: UserLogin) {
    const user: {
      status: string;
      statusCode: number;
      message: string;
      data: UserResponse;
    } = await firstValueFrom(this.grpcClients.getUserClient().validate(data));

    if (!user?.data) throw new UnauthorizedException();

    const token: any = await firstValueFrom(
      this.grpcClients.getAuthClient().login(user.data as UserLogin),
    );

    const userRolesData = await firstValueFrom(
      this.grpcClients
        .getUserClient()
        .user_roles({ userId: user.data.id || '' }),
    );

    return {
      token: token.accessToken,
      userId: user.data.id,
      roles: user.data.roles,
      firstName: user.data.firstName,
      lastName: user.data.lastName || null,
    };
  }

  async register_new_user(data: RegisterUserDto) {
    const user: {
      status: string;
      statusCode: number;
      message: string;
      data: UserResponse;
    } = await firstValueFrom(
      this.grpcClients
        .getUserClient()
        .register_new_user(data as RegisterUserDto),
    );

    if (!user.data) {
      throw new BadRequestException(user.message);
    }
    const token: any = await firstValueFrom(
      this.grpcClients.getAuthClient().login(user?.data as UserLogin),
    );

    return {
      token: token.accessToken,
      userId: user.data.id,
      roles: user.data.roles || [],
      firstName: user.data.firstName,
      lastName: user.data.lastName || null,
    };
  }

  async mapUserToAdmin(userId: string) {
    const userAdminMapping = await firstValueFrom(
      this.grpcClients.getUserClient().user_role_mapping({ userId }),
    );
    return userAdminMapping;
  }

  async createUsers(users: UserLogin[]) {
    const payload = {
      users: users,
    };

    const data: { userIds: string[] } = await firstValueFrom(
      this.grpcClients.getUserClient().create_users(payload as any),
    );

    const { userIds } = data;

    let nanoCounter = 0;
    for (const userId of userIds) {
      for (let i = 0; i < 100; i++) {
        const payload: Order = this.generateRandomOrderPayload(userId, {
          markets: ['AAVEUSDT', 'BTCUSDT', 'ETHUSDT'],
          sizeRange: { min: 10.0, max: 30.0 },
          priceRange: { min: 1000.0, max: 5000.0 },
          nanoCounter: nanoCounter++,
        });

        await firstValueFrom(
          this.grpcClients.getOrderClient().PlaceOrder({
            user_id: payload.userId,
            stop_price: payload.stopPrice,
            ...payload,
          }),
        );
      }
    }
  }

  generateRandomOrderPayload(userId: string, options: any = {}): Order {
    if (!userId || typeof userId !== 'string') {
      throw new Error('Valid user_id is required');
    }

    const defaults = {
      markets: ['AAVEUSDT', 'BTCUSDT', 'ETHUSDT'],
      sizeRange: { min: 1.0, max: 10.0 },
      priceRange: { min: 100.0, max: 500.0 },
      decimalPlaces: 2,
      nanoCounter: 0, // Counter for nanosecond-based uniqueness
    };

    const config = { ...defaults, ...options };

    const randomChoice = (arr: any[]) =>
      arr[Math.floor(Math.random() * arr.length)];

    const randomFloat = (min: number, max: number, decimals: number) => {
      const num = Math.random() * (max - min) + min;
      return parseFloat(num.toFixed(decimals));
    };

    const generateUniquePrice = (
      min: number,
      max: number,
      decimals: number,
      counter: number,
    ) => {
      // Get nanosecond timestamp
      const nano = Number(process.hrtime.bigint()) + counter;

      const lastFourDigits = Number(nano.toString().slice(-4));

      const range = max - min;
      const scaledValue = (lastFourDigits / 9999) * range;
      const price = min + scaledValue;
      return parseFloat(price.toFixed(decimals));
    };

    const payload = {
      type: OrderType.LIMIT,
      bid: Math.random() < 0.5,
      size: randomFloat(
        config.sizeRange.min,
        config.sizeRange.max,
        config.decimalPlaces,
      ),
      price: generateUniquePrice(
        config.priceRange.min,
        config.priceRange.max,
        config.decimalPlaces,
        config.nanoCounter,
      ),
      market: randomChoice(config.markets),
      userId,
      stopPrice: generateUniquePrice(
        config.priceRange.min,
        config.priceRange.max,
        config.decimalPlaces,
        config.nanoCounter,
      ),
      currency: 'USD',
    };

    return payload;
  }

  async getUsers({ page, limit, term }) {
    const [data, userCount]: any = await Promise.all([
      firstValueFrom(
        this.grpcClients
          .getUserClient()
          .get_users({ page, limit, term } as any),
      ),
      this.prisma.users.count(),
    ]);

    const responsePayload =
      Array.isArray(data.authResponse) && data.authResponse.length > 0
        ? data.authResponse?.map((item) => {
            return {
              email: item.email,
              firstName: item.firstName || '',
              lastName: item.lastName || '',
              roles: item.roles || [],
              id: item.id || '',
              isVerified: item.isVerified,
              docType: item.docType || null,
              dob: item.dateOfBirth || null,
              isBlocked: item.isBlocked,
              docSubmissionDate: new Date(item.docSubmissionDate) || null,
            };
          })
        : [];

    return { responsePayload, userCount };
  }

  async getUserRoles(userId: string) {
    const data = await this.prisma.users.findUnique({
      where: {
        id: userId,
      },
      include: {
        userRoleMapping: {
          include: {
            roles: true,
          },
        },
      },
    });

    if (data?.userRoleMapping) {
      const { userRoleMapping } = data;
      const assignedRoles = userRoleMapping.map(
        (userRole) => userRole.roles.role,
      );
      return {
        roles: assignedRoles,
      };
    }
    return { roles: [] };
  }

  async requestKyc(payload: UploadKYCDocParams, userId) {
    const data = await this.prisma.users.update({
      where: {
        id: userId,
      },
      data: { ...payload, docSubmissionDate: moment().toISOString() },
    });

    if (
      data.idProofBack !== null &&
      data.idProofFront !== null &&
      data.selfiePicture !== null
    ) {
      await this.prisma.users.update({
        where: {
          id: data.id,
        },
        data: {
          isVerified: 'PENDING',
        },
      });

      return `Request Raised`;
    }

    return `Document Submitted , Please continue with Next Doc`;
  }

  async getUserDetails(userId: string) {
    const user: any = await this.prisma.users.findUnique({
      where: {
        id: userId,
      },
      include: {
        userWallet: {},
        userRoleMapping: {
          include: {
            roles: true,
          },
        },
      },
    });

    if (!user) {
      return new BadRequestException('User Does not Exist');
    }
    const roles = user?.userRoleMapping
      .map((userRoleMap) => {
        return userRoleMap.roles;
      })
      .map((roles) => roles.role);

    delete user.userRoleMapping;
    return {
      ...user,
      roles,
    };
  }

  async approveKyc(payload: ApproveKyc) {
    const kycPayload: any = {};
    if (payload.status === 'APPROVED') {
      kycPayload.isVerifid = payload.status;
    } else {
      kycPayload.isVerifid = payload.status;
      kycPayload.rejectionReason = payload.reason;
    }

    await this.prisma.users.update({
      where: {
        id: payload.userId,
      },
      data: kycPayload,
    });
    return `KYC process done`;
  }

  async blockUser(userId) {
    const user = await this.prisma.users.update({
      where: {
        id: userId,
      },
      data: {
        isBlocked: {
          set: await this.prisma.users
            .findUnique({
              where: { id: userId },
              select: { isBlocked: true },
            })
            .then((user) => !user?.isBlocked),
        },
      },
    });
    return user.isBlocked ? 'USER BLOCKED' : 'USER UNBLOCKED';
  }
}
