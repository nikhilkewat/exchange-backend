import { BadRequestException, Injectable } from '@nestjs/common';
import { faker } from '@faker-js/faker';
import * as bcrypt from 'bcrypt';
import { User, UserIdInfo } from '@rk/shared-types';
import { PrismaService } from 'llt-migrations';

interface UserCredentials {
  email: string;
  password: string;
}

@Injectable()
export class UserService {
  constructor(private prisma: PrismaService) {}

  async register(data: User) {
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const user = await this.prisma.users.create({
      data: {
        ...data,
        password: hashedPassword,
      },
    });

    return { id: user.id, email: user.email };
  }

  async validateUser(email: string, password: string) {
    const user = await this.prisma.users.findUnique({
      where: { email, isBlocked: false },
      include: {
        userRoleMapping: {
          include: {
            roles: {},
          },
        },
      },
    });

    if (!user) {
      return {
        status: false,
        statusCode: 400,
        message: 'TEST MESSAGE',
        data: undefined,
      };
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return {
        status: false,
        statusCode: 400,
        message: 'TEST MESSAGE',
        data: undefined,
      };

    return {
      status: true,
      statusCode: 200,
      message: 'Authorized',
      data: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        password: user.password,
        roles: user.userRoleMapping.map((userRoles) => userRoles.roles.role),
      },
    };
  }

  async socialLogin(user: User) {
    let existing = await this.prisma.users.findUnique({
      where: { email: user.email },
    });

    if (!existing) {
      existing = await this.prisma.users.create({
        data: user,
      });
    }

    return {
      id: existing.id,
      email: existing.email,
      name: existing.firstName,
    };
  }

  async register_new_user(userData: User) {
    const existingUser = await this.prisma.users.findUnique({
      where: { email: userData.email },
    });

    if (existingUser) {
      return {
        status: true,
        statusCode: 200,
        message: 'Email already exist',
        data: undefined,
      };
    }

    const hashedPassword = await bcrypt.hash(userData.password, 10);

    const [role, user] = await Promise.all([
      this.prisma.roles.findFirst({
        where: {
          role: 'USER',
        },
      }),
      this.prisma.users.create({
        data: {
          ...userData,
          password: hashedPassword,
        },
      }),
    ]);
    const { id, email, firstName, lastName, password } = user;

    await this.prisma.userRoleMapping.create({
      data: {
        userId: user.id,
        roleId: role?.id!,
      },
    });

    return {
      status: true,
      statusCode: 200,
      message: 'Authorized',
      data: {
        id,
        email,
        firstName,
        lastName,
        password,
        roles: [role?.role],
      },
    };
  }

  async update_mfa_status(data: { email: string; mfaSecret: string }) {
    return await this.prisma.users.update({
      where: { email: data.email },
      data: {
        mfaSecret: data.mfaSecret,
        mfaEnabled: true,
      },
    });
  }

  async mapUsertoAdminRole(userId: string) {
    const [user, role] = await Promise.all([
      this.prisma.users.findUnique({
        where: {
          id: userId,
        },
      }),
      this.prisma.roles.findFirst({
        where: {
          role: 'ADMIN',
        },
      }),
    ]);

    if (!user) {
      return {
        status: false,
        statusCode: 404,
        message: 'user does not exist',
      };
    }

    await this.prisma.userRoleMapping.create({
      data: {
        userId: user.id,
        roleId: role!.id!,
      },
    });

    return {
      status: true,
      statusCode: 201,
      message: 'user role mapping created',
      data: undefined,
    };
  }

  async getUserRoles(userIdInfo: UserIdInfo) {
    const data = await this.prisma.users.findUnique({
      where: {
        id: userIdInfo.userId,
        isBlocked: false,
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

  async createUsers() {
    const users = this.mockUsers();
    const { count } = await this.prisma.users.createMany({
      data: users,
      skipDuplicates: true,
    });

    const newCreatedUser = await this.prisma.users.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      take: count,
    });

    const userIds = newCreatedUser.map((user) => user.id);

    return {
      status: true,
      statusCode: 201,
      message: 'users created',
      userIds,
    };
  }

  mockUsers(count: number = 100): UserCredentials[] {
    const users: UserCredentials[] = Array.from({ length: count }, () => ({
      email: faker.internet.email(),
      password: '$2b$10$XzTvYzN1SlVJKDSPPl1xhOKzWHNe01m6OoFtfX3wf3MZDMK73S.KG',
    }));

    return users;
  }

  async getUsers(page, limit, term?) {
    const skip = (page - 1) * limit;
    const searchTerm = term?.toLowerCase();
    const query: any = {
      take: limit,
      skip,
      orderBy: {
        createdAt: 'desc',
      },

      include: {
        userRoleMapping: {
          include: {
            roles: {},
          },
        },
      },
    };

    if (term) {
      query.where = {
        OR: [
          { email: searchTerm },
          { firstName: searchTerm },
          { lastName: searchTerm },
        ],
      };
    }

    let users = await this.prisma.users.findMany({
      ...query,
    });

    users.map((user: any) => {
      user.roles = user.userRoleMapping?.map(
        (userRoles) => userRoles.roles.role,
      );
    });

    return {
      status: true,
      statusCode: 200,
      message: 'Authorized',
      authResponse: users,
    };
  }
}
