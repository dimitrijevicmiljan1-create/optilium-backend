import { Global, Module } from "@nestjs/common";
import { TenantPrismaService } from "../common/infrastructure/tenant-prisma.service";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [PrismaService, TenantPrismaService],
  exports: [PrismaService, TenantPrismaService],
})
export class PrismaModule {}
