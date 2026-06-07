import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { getRedisUrl } from "../../config/redis.config";

/**
 * One-shot PING at application bootstrap (PDF Korak 12 — Redis connectivity visibility).
 * Does not keep a client open; /health continues to own runtime checks.
 */
@Injectable()
export class RedisStartupProbeService implements OnModuleInit {
  private readonly logger = new Logger(RedisStartupProbeService.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    let url: string;
    try {
      url = getRedisUrl(this.config);
    } catch {
      this.logger.warn("REDIS_URL missing; skipping Redis startup probe");
      return;
    }
    if (!url?.trim()) {
      this.logger.warn("REDIS_URL is empty; skipping Redis startup probe");
      return;
    }
    const client = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 5_000,
      lazyConnect: true,
    });
    try {
      await client.connect();
      const pong = await client.ping();
      if (pong === "PONG") {
        this.logger.log("Redis connectivity verified at startup");
      } else {
        this.logger.warn("Redis PING returned unexpected response");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "unknown error";
      this.logger.warn(`Redis startup probe failed: ${msg}`);
    } finally {
      client.disconnect();
    }
  }
}
