import { Module } from '@nestjs/common';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { HttpModule, HttpService } from '@nestjs/axios';
import { PrismaService } from 'llt-migrations';

@Module({
  providers: [UserService, PrismaService],
  imports: [HttpModule],
  controllers: [UserController],
})
export class UserModule {}
