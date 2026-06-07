import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module";

/**
 * PDF §6 "database" module — re-exports Prisma persistence (single DB entry point).
 */
@Module({
  imports: [PrismaModule],
  exports: [PrismaModule],
})
export class DatabaseModule {}
