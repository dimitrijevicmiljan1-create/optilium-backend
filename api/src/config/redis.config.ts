import { ConfigService } from "@nestjs/config";

export function getRedisUrl(config: ConfigService): string {
  return config.getOrThrow<string>("REDIS_URL");
}
