import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class HealthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HealthService.name);
  private redisClient: Redis | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const redisUrl = this.config.get<string>("REDIS_URL");
    if (redisUrl) {
      this.redisClient = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        connectTimeout: 5_000,
        lazyConnect: true,
        enableOfflineQueue: false,
      });
      this.redisClient.on("error", (err: Error) => {
        this.logger.warn(`Redis health client error: ${err.message}`);
      });
    }
  }

  async onModuleDestroy() {
    if (this.redisClient) {
      this.redisClient.disconnect();
      this.redisClient = null;
    }
  }

  async check() {
    let db: "up" | "down" = "down";
    let redis: "up" | "down" = "down";

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db = "up";
    } catch (err) {
      this.logger.warn(
        `DB health check failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    if (this.redisClient) {
      try {
        const pong = await this.redisClient.ping();
        redis = pong === "PONG" ? "up" : "down";
      } catch (err) {
        this.logger.warn(
          `Redis health check failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (db !== "up" || redis !== "up") {
      throw new ServiceUnavailableException(
        `Dependencies degraded: db=${db}, redis=${redis}`,
      );
    }

    return { ok: true, db: "up", redis: "up", app: "up" };
  }
}
