import { Module } from '@nestjs/common';
import { PrismaOrderService } from './prisma.service';

@Module({
  providers: [PrismaOrderService],
  exports: [PrismaOrderService],
})
export class PrismaOrderModule {}
