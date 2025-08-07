import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Get,
  Res,
  Query,
  UseInterceptors,
  Param,
} from '@nestjs/common';
import { UserService } from './user.service';
import { JwtAuthGuard } from 'src/auth/jwt/jwt.guard';
import {
  ApproveKyc,
  RegisterUserDto,
  UploadKYCDocParams,
  UserDTO,
  UserId,
  UserList,
  UserLoginDTO,
} from './userDTO';
import { ApiBearerAuth } from '@nestjs/swagger';
import { User, UsersCreds } from '@rk/shared-types';
import { Roles } from 'src/decorators/roles.decorators';
import { FileInterceptor } from '@nestjs/platform-express';
import { PutBucketRequestPaymentCommandOutput } from '@aws-sdk/client-s3';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('blockUser')
  async blockUser(@Body() user: UserId) {
    return this.userService.blockUser(user.userId);
  }

  @Post('register')
  grpc_register(@Body() body: RegisterUserDto) {
    return this.userService.grpc_register(body);
  }

  @Post('login')
  async grpc_login(@Body() userLoginCred: UserLoginDTO) {
    userLoginCred.email = userLoginCred.email.toLowerCase();
    return this.userService.grpc_login(userLoginCred);
  }

  @Get('healthCheck')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  getProfile(@Req() req: any) {
    return {
      id: req.user.sub,
      email: req.user.email,
      status: 'OK',
    };
  }

  @Post('register_new_user')
  register_new_user(@Body() user: RegisterUserDto) {
    user.email = user.email.toLowerCase();
    return this.userService.register_new_user(user);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('add_user_admin')
  mapAdminToUser(@Query('userId') userId) {
    return this.userService.mapUserToAdmin(userId);
  }

  // @Post('createUsers')
  // createUsers(@Body() users: UserLoginDTO[]) {
  //   return this.userService.createUsers(users);
  // }

  @Get('getUsers')
  @Roles('ADMIN')
  getUsers(@Query() userListParams: UserList) {
    const { page, limit, term } = userListParams;
    return this.userService.getUsers({ page, limit, term });
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Post('requestKyc')
  uploadKycDoc(
    @Body()
    payload: UploadKYCDocParams,
    @Req() req,
  ) {
    const userId = req.user.sub;
    return this.userService.requestKyc(payload, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get('userDetails')
  async getUserDetails(@Query('id') userId, @Req() req) {
    const userUUID = userId || req.user.sub;
    return this.userService.getUserDetails(userUUID);
  }

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN')
  @Post('KycApprove')
  async approveKyc(@Body() payload: ApproveKyc) {
    return this.userService.approveKyc(payload);
  }
}
