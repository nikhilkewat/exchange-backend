import { Controller, Get, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from 'src/auth/jwt/jwt.guard';
import { Roles } from 'src/decorators/roles.decorators';
import { ConfigService } from '@nestjs/config';

@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly configService: ConfigService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Roles('ADMIN', 'USER')
  @Get()
  async getDashBoardData() {
    return this.dashboardService.getDashboardData();
  }
}
