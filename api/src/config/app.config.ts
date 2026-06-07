import { ConfigService } from "@nestjs/config";

/** HTTP listen port (optional `PORT`, default 3000). */
export function getAppListenPort(config: ConfigService): number {
  const raw = config.get<string>("PORT") ?? "3000";
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : 3000;
}

export function getNodeEnv(config: ConfigService): string | undefined {
  return config.get<string>("NODE_ENV") ?? undefined;
}

function parseCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * CORS allowlist for browser clients (comma-separated).
 *
 * - DEV: set `CORS_ORIGINS=http://localhost:5173`
 * - PROD: set to your deployed frontend origin(s), e.g. `https://myapp.vercel.app`
 * - You may set `CORS_ORIGINS=*` to reflect any origin (not recommended for production).
 */
export function getCorsOrigins(
  config: ConfigService,
): { mode: "reflectAny" } | { mode: "allowlist"; origins: string[] } {
  const raw = config.get<string>("CORS_ORIGINS")?.trim();
  if (raw === "*") {
    return { mode: "reflectAny" };
  }
  const origins = raw ? parseCsv(raw) : [];

  // Reasonable dev default: allow the typical Vite dev server.
  if (
    origins.length === 0 &&
    config.get<string>("NODE_ENV") === "development"
  ) {
    return {
      mode: "allowlist",
      origins: ["http://localhost:5173", "http://127.0.0.1:5173"],
    };
  }

  return { mode: "allowlist", origins };
}

/**
 * OpenAPI UI at `/docs`. Disabled when `NODE_ENV` is `production` or `test`.
 * Set `ENABLE_SWAGGER=true` to force enable (e.g. staging).
 */
export function isSwaggerEnabled(config: ConfigService): boolean {
  const flag = config.get<string>("ENABLE_SWAGGER")?.toLowerCase();
  if (flag === "true" || flag === "1") {
    return true;
  }
  const nodeEnv = config.get<string>("NODE_ENV");
  if (nodeEnv === "production" || nodeEnv === "test") {
    return false;
  }
  return true;
}
