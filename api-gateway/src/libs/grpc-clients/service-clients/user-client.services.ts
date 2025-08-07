import {
  UserIdInfo,
  User,
  UsersCreds,
  UserResponse,
  RegisterUserDto,
} from '@rk/shared-types';

export interface UserServiceClient {
  update_mfa_status(data: { email: string; mfaSecret: string }): any;
  register(data: RegisterUserDto): any;
  validate(data: UserResponse): any;
  register_new_user(data: User): any;
  user_role_mapping(userId: UserIdInfo): any;
  user_roles(userId: UserIdInfo): any;
  create_users(users: UsersCreds): any;
  get_users(users: any): any;
}
