import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis from "ioredis";
import { getRedisUrl } from "../../../config/redis.config";

export const FAKE_LOADBOARD_CYCLE_LOCK_KEY = "fake_loadboard:cycle_lock";

@Injectable()
export class FakeLoadboardLockService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FakeLoadboardLockService.name);
  private client: Redis | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    try {
      const url = getRedisUrl(this.config);
      if (!url) {
        this.logger.warn(
          "REDIS_URL missing; fake loadboard cycle lock disabled",
        );
        return;
      }
      this.client = new Redis(url, {
        maxRetriesPerRequest: 2,
        enableReadyCheck: true,
      });
      this.client.on("error", (err: Error) => {
        this.logger.warn(`Redis cycle-lock client error: ${err.message}`);
      });
    } catch (e) {
      this.logger.warn(
        `Failed to init Redis cycle-lock client: ${e instanceof Error ? e.message : String(e)}`,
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

  /** Returns true if lock acquired (NX + EX 110s). */
  async tryAcquireLock(): Promise<boolean> {
    if (!this.client) return true;
    try {
      const r = await this.client.set(
        FAKE_LOADBOARD_CYCLE_LOCK_KEY,
        "1",
        "EX",
        110,
        "NX",
      );
      return r === "OK";
    } catch (e) {
      this.logger.warn(
        `cycle lock SET failed: ${e instanceof Error ? e.message : String(e)}`,
      );
      return false;
    }
  }
}
