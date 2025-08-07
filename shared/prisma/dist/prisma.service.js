"use strict";
// import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
// import { PrismaClient } from '@prisma/client';
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaService = void 0;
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
const client_1 = require("./generated/client");
class PrismaService extends client_1.PrismaClient {
}
exports.PrismaService = PrismaService;
