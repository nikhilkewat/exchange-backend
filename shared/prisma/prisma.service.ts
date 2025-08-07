// import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
// import { PrismaClient } from '@prisma/client';

// @Injectable()
// export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
//     constructor() {
//         super();
//     }      
//     async onModuleInit() {
//         await this.$connect();
//     }

//     async onModuleDestroy() {
//         await this.$disconnect();
//     }
// }

import { PrismaClient } from './generated/client';

export class PrismaService extends PrismaClient {
  // You can add helper methods here if needed
}