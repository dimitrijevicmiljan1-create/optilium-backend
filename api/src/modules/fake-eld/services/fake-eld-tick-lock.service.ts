import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { getRedisUrl } from "../../../config/redis.config";

export const FAKE_ELD_TICK_LOCK_KEY = "fake_eld:tick_lock";

@Injectable()
export class FakeEldTickLockService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FakeEldTickLockService.name);
  private client: Redis | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    try {
      const url = getRedisUrl(this.config);
      if (!url) {
        this.logger.warn("REDIS_URL missing; fake ELD tick lock disabled");
        return;
      }
      this.client = new Redis(url, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
      });
      this.client.on("error", (err: Error) => {
        this.logger.warn(`Redis tick-lock client error: ${err.message}`);
      });
    } catch (e) {
      this.logger.warn(
        `Failed to init Redis tick-lock client: ${e instanceof Error ? e.message : String(e)}`,
      );
      this.client = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }

  /**
   * @returns true if lock acquired (NX + EX 25)
   */
  async tryAcquireTickLock(): Promise<boolean> {
    if (!this.client) return true;
    try {
      const r = await this.client.set(
        FAKE_ELD_TICK_LOCK_KEY,
        "1",
        "EX",
        25,
        "NX",
      );
      return r === "OK";
    } catch (e) {
      this.logger.warn(
        `tick lock SET failed: ${e instanceof Error ? e.message : String(e)}`,
      );
      return false;
    }
  }
}
