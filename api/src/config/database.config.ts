import { ConfigService } from "@nestjs/config";

/** Prisma `DATABASE_URL` (pooler). */
export function getDatabaseUrl(config: ConfigService): string {
  return config.getOrThrow<string>("DATABASE_URL");
}

/** Prisma migrations `DIRECT_URL`. */
export function getDirectUrl(config: ConfigService): string {
  return config.getOrThrow<string>("DIRECT_URL");
}
