import { Injectable } from '@nestjs/common';
import { PrismaService } from 'llt-migrations';

@Injectable()
export class DashboardService {
  constructor(private readonly prismaService: PrismaService) {}

  async getDashboardData() {
    const [pendingKYCUser, blockedUser, totalUser, approvedUser] =
      await Promise.all([
        this.prismaService.users.count({
          where: {
            isVerified: 'PENDING',
          },
        }),
        this.prismaService.users.count({
          where: {
            isBlocked: true,
          },
        }),
        this.prismaService.users.count(),
        this.prismaService.users.count({
          where: {
            isVerified: 'APPROVED',
          },
        }),
      ]);

    return { pendingKYCUser, blockedUser, totalUser, approvedUser };
  }
}
