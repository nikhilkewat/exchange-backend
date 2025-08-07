import { Controller } from '@nestjs/common';
import { GrpcMethod, MessagePattern, Payload } from '@nestjs/microservices';
import { UserService } from './user.service';
import { UserIdInfo, User, UserLogin, UsersCreds } from '@rk/shared-types';

@Controller()
export class UserController {
  constructor(private readonly userService: UserService) {}

  @MessagePattern('user_register')
  async register(data: any) {
    return this.userService.register(data);
  }

  @MessagePattern('user_validate')
  validate(data: { email: string; password: string }) {
    return this.userService.validateUser(data.email, data.password);
  }

  @MessagePattern('user_social_login')
  async socialLogin(@Payload() userData: any) {
    return this.userService.socialLogin(userData);
  }

  @GrpcMethod('user_service', 'register')
  async register_gRPC(data: User) {
    return this.userService.register(data);
  }

  @GrpcMethod('user_service', 'validate')
  async validate_gRPC(data: UserLogin) {
    const result = await this.userService.validateUser(
      data.email,
      data?.password as string,
    );
    return result;
  }

  @GrpcMethod('user_service', 'register_new_user')
  register_new_user(data: User) {
    return this.userService.register_new_user(data);
  }

  @GrpcMethod('user_service', 'update_mfa_status')
  update_mfa_status(data: { email: string; mfaSecret: string }) {
    return this.userService.update_mfa_status(data);
  }

  @GrpcMethod('user_service', 'user_role_mapping')
  user_role_mapping(userIdInfo: UserIdInfo) {
    return this.userService.mapUsertoAdminRole(userIdInfo.userId);
  }

  @GrpcMethod('user_service', 'user_roles')
  user_roles(userIdInfo: UserIdInfo) {
    return this.userService.getUserRoles(userIdInfo);
  }

  @GrpcMethod('user_service', 'create_users')
  createUsers() {
    return this.userService.createUsers();
  }

  @GrpcMethod('user_service', 'get_users')
  getUsers(payload: { page: number; limit: number; term?: string }) {
    return this.userService.getUsers(payload.page, payload.limit, payload.term);
  }
}
