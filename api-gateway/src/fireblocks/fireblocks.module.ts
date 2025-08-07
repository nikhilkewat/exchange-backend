import { Module } from '@nestjs/common';
import { FireblocksService } from './fireblocks.service';

@Module({
  imports: [],
  providers: [FireblocksService],
  exports: [FireblocksModule],
})
export class FireblocksModule {}
