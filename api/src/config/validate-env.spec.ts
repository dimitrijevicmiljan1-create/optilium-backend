import { validateEnv } from "./validate-env";

describe("validateEnv", () => {
  it("throws when required keys missing", () => {
    expect(() => validateEnv({})).toThrow(
      /Missing required environment variable/,
    );
  });

  it("passes when all required keys set", () => {
    const c = validateEnv({
      PORT: "3000",
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://localhost/db?pgbouncer=true",
      DIRECT_URL: "postgresql://localhost/db",
      JWT_ACCESS_SECRET: "x",
      JWT_ACCESS_EXPIRES_IN: "7d",
      REDIS_URL: "redis://localhost",
      SEED_ADMIN_EMAIL: "admin@demo.local",
      SEED_ADMIN_PASSWORD: "ChangeMe123!",
      INTERNAL_INGESTION_KEY: "k",
    });
    expect(c.DATABASE_URL).toBeDefined();
  });

  it("throws for invalid PORT", () => {
    expect(() =>
      validateEnv({
        PORT: "0",
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://localhost/db?pgbouncer=true",
        DIRECT_URL: "postgresql://localhost/db",
        JWT_ACCESS_SECRET: "x",
        JWT_ACCESS_EXPIRES_IN: "7d",
        REDIS_URL: "redis://localhost",
        SEED_ADMIN_EMAIL: "admin@demo.local",
        SEED_ADMIN_PASSWORD: "ChangeMe123!",
        INTERNAL_INGESTION_KEY: "k",
      }),
    ).toThrow(/Invalid PORT/);
  });

  it("throws for invalid NODE_ENV", () => {
    expect(() =>
      validateEnv({
        PORT: "3000",
        NODE_ENV: "wat",
        DATABASE_URL: "postgresql://localhost/db?pgbouncer=true",
        DIRECT_URL: "postgresql://localhost/db",
        JWT_ACCESS_SECRET: "x",
        JWT_ACCESS_EXPIRES_IN: "7d",
        REDIS_URL: "redis://localhost",
        SEED_ADMIN_EMAIL: "admin@demo.local",
        SEED_ADMIN_PASSWORD: "ChangeMe123!",
        INTERNAL_INGESTION_KEY: "k",
      }),
    ).toThrow(/Invalid NODE_ENV/);
  });
});
