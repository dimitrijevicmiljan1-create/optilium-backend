export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const required = [
    "PORT",
    "NODE_ENV",
    "DATABASE_URL",
    "DIRECT_URL",
    "JWT_ACCESS_SECRET",
    "JWT_ACCESS_EXPIRES_IN",
    "REDIS_URL",
    "SEED_ADMIN_EMAIL",
    "SEED_ADMIN_PASSWORD",
    "INTERNAL_INGESTION_KEY",
  ] as const;
  for (const key of required) {
    const v = config[key];
    if (v === undefined || v === null || String(v).trim() === "") {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  }

  const port = Number(config.PORT);
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error("Invalid PORT");
  }

  const nodeEnv = String(config.NODE_ENV);
  const allowedNodeEnvs = ["development", "test", "staging", "production"];
  if (!allowedNodeEnvs.includes(nodeEnv)) {
    throw new Error(
      `Invalid NODE_ENV (expected one of: ${allowedNodeEnvs.join(", ")})`,
    );
  }

  return config;
}
