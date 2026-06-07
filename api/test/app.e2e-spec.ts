import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { PrismaClient } from "@prisma/client";
import * as request from "supertest";
import { AllExceptionsFilter } from "../src/common/filters/all-exceptions.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";

/**
 * Requires applied Prisma migrations, seed data, and env in the **repository root** `.env`:
 * DATABASE_URL, DIRECT_URL, REDIS_URL, JWT_ACCESS_SECRET, INTERNAL_INGESTION_KEY,
 * plus SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (defaults match prisma/seed.ts).
 *
 * Run: `npm run api:test:e2e` from repo root, or `E2E=1 npm run test:e2e` from `api/`.
 *
 * `AppModule` is loaded only when E2E=1 so `npm run test:e2e` without the flag does not require env.
 */
const run = process.env.E2E === "1" ? describe : describe.skip;

run("App (e2e)", () => {
  jest.setTimeout(30_000);
  let app: INestApplication;
  let prisma: PrismaClient;

  beforeAll(async () => {
    const { AppModule } = await import("../src/app.module");
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    await app.init();

    prisma = new PrismaClient();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  async function loginAndGetToken() {
    const email = process.env.SEED_ADMIN_EMAIL ?? "admin@demo.local";
    const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
    const login = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email, password });
    expect([200, 201]).toContain(login.status);
    return login.body.data.accessToken as string;
  }

  it("GET /health returns envelope", async () => {
    const res = await request(app.getHttpServer()).get("/health");
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty("success");
    expect(res.body).toHaveProperty("meta");
  });

  it("GET /ready returns envelope", async () => {
    const res = await request(app.getHttpServer()).get("/ready");
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty("success");
    expect(res.body).toHaveProperty("meta");
  });

  it("POST /auth/login rejects invalid credentials", async () => {
    const email = process.env.SEED_ADMIN_EMAIL ?? "admin@demo.local";
    const res = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email, password: "definitely-wrong-password" });
    expect(res.status).toBe(401);
  });

  it("POST /auth/login returns token envelope", async () => {
    const email = process.env.SEED_ADMIN_EMAIL ?? "admin@demo.local";
    const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
    const res = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email, password });
    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      tokenType: "Bearer",
    });
    expect(typeof res.body.data.accessToken).toBe("string");
    expect(res.body.data.accessToken.length).toBeGreaterThan(10);
  });

  it("GET /users/me requires JWT", async () => {
    const res = await request(app.getHttpServer()).get("/users/me");
    expect(res.status).toBe(401);
  });

  it("GET /users/me and GET /companies/me with Bearer token", async () => {
    const email = process.env.SEED_ADMIN_EMAIL ?? "admin@demo.local";
    const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
    const login = await request(app.getHttpServer())
      .post("/auth/login")
      .send({ email, password });
    expect([200, 201]).toContain(login.status);
    const token = login.body.data.accessToken as string;

    const me = await request(app.getHttpServer())
      .get("/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.success).toBe(true);
    expect(String(me.body.data.email).toLowerCase()).toBe(email.toLowerCase());

    const co = await request(app.getHttpServer())
      .get("/companies/me")
      .set("Authorization", `Bearer ${token}`);
    expect(co.status).toBe(200);
    expect(co.body.success).toBe(true);
    expect(co.body.data.slug).toBe("demo");
  });

  it("POST /internal/ingestion/events rejects missing key", async () => {
    const res = await request(app.getHttpServer())
      .post("/internal/ingestion/events")
      .send({
        companySlug: "demo",
        sourceSystem: "e2e",
        eventType: "UPSERT",
        entityType: "LOAD",
        payload: { externalRef: "E2E-1", status: "NEW" },
      });
    expect(res.status).toBe(401);
  });

  it("POST /internal/ingestion/events accepts LOAD payload", async () => {
    const key = process.env.INTERNAL_INGESTION_KEY;
    expect(key).toBeDefined();
    const res = await request(app.getHttpServer())
      .post("/internal/ingestion/events")
      .set("X-Internal-Key", key!)
      .send({
        companySlug: "demo",
        sourceSystem: "e2e",
        sourceEventId: `e2e-${Date.now()}`,
        eventType: "UPSERT",
        entityType: "LOAD",
        occurredAt: new Date().toISOString(),
        payload: {
          externalRef: `E2E-LOAD-${Date.now()}`,
          status: "NEW",
          origin: "A",
          destination: "B",
        },
      });
    expect([200, 201]).toContain(res.status);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ ok: true });
    expect(typeof res.body.data.ingestionEventId).toBe("string");
  });

  it("POST /internal/ingestion/events rejects unknown entityType", async () => {
    const key = process.env.INTERNAL_INGESTION_KEY;
    expect(key).toBeDefined();
    const res = await request(app.getHttpServer())
      .post("/internal/ingestion/events")
      .set("X-Internal-Key", key!)
      .send({
        companySlug: "demo",
        sourceSystem: "e2e",
        sourceEventId: `e2e-${Date.now()}`,
        eventType: "UPSERT",
        entityType: "UNKNOWN",
        occurredAt: new Date().toISOString(),
        payload: { any: "json" },
      });
    // 400 from either DTO @IsIn validation (ValidationPipe) or the router service guard.
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("POST /internal/ingestion/events dedupKey does not create duplicate loads", async () => {
    const key = process.env.INTERNAL_INGESTION_KEY;
    expect(key).toBeDefined();
    const dedupKey = `e2e-dedup-${Date.now()}`;

    const send = () =>
      request(app.getHttpServer())
        .post("/internal/ingestion/events")
        .set("X-Internal-Key", key!)
        .send({
          companySlug: "demo",
          sourceSystem: "e2e",
          sourceEventId: `e2e-${Date.now()}`,
          eventType: "UPSERT",
          entityType: "LOAD",
          occurredAt: new Date().toISOString(),
          dedupKey,
          payload: {
            externalRef: `E2E-${dedupKey}`,
            status: "NEW",
            origin: "A",
            destination: "B",
          },
        });

    const r1 = await send();
    expect([200, 201]).toContain(r1.status);
    const r2 = await send();
    expect([200, 201]).toContain(r2.status);

    const companyIdRows = await prisma.$queryRaw<
      Array<{ resolve_company_id_by_slug: string | null }>
    >`select public.resolve_company_id_by_slug(${"demo"}) as resolve_company_id_by_slug`;
    const companyId = companyIdRows[0]?.resolve_company_id_by_slug;
    expect(companyId).toBeTruthy();

    await prisma.$executeRawUnsafe(
      `select set_config('optilium.company_id', $1, true)`,
      companyId,
    );

    const countRows = await prisma.$queryRawUnsafe<Array<{ c: bigint }>>(
      `select count(*)::bigint as c from public.loads where company_id = $1::uuid and dedup_key = $2::text`,
      companyId,
      dedupKey,
    );
    expect(Number(countRows[0]?.c ?? 0)).toBe(1);
  });

  it("POST /internal/ingestion/events persists FAILED ingestion_events after handler error", async () => {
    const key = process.env.INTERNAL_INGESTION_KEY;
    expect(key).toBeDefined();
    const sourceEventId = `e2e-ingest-fail-${Date.now()}`;
    const res = await request(app.getHttpServer())
      .post("/internal/ingestion/events")
      .set("X-Internal-Key", key!)
      .send({
        companySlug: "demo",
        sourceSystem: "e2e",
        sourceEventId,
        eventType: "UPSERT",
        entityType: "DRIVER_LOCATION",
        occurredAt: new Date().toISOString(),
        payload: { lat: 45.5 },
      });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);

    const companyIdRows = await prisma.$queryRaw<
      Array<{ resolve_company_id_by_slug: string | null }>
    >`select public.resolve_company_id_by_slug(${"demo"}) as resolve_company_id_by_slug`;
    const companyId = companyIdRows[0]?.resolve_company_id_by_slug;
    expect(companyId).toBeTruthy();

    await prisma.$executeRawUnsafe(
      `select set_config('optilium.company_id', $1, true)`,
      companyId,
    );

    const rows = await prisma.$queryRawUnsafe<
      Array<{ processing_status: string; error_message: string | null }>
    >(
      `select processing_status::text as processing_status, error_message from public.ingestion_events where company_id = $1::uuid and source_event_id = $2::text order by received_at desc limit 1`,
      companyId,
      sourceEventId,
    );
    expect(rows[0]?.processing_status).toBe("FAILED");
    expect(String(rows[0]?.error_message ?? "")).toContain("lng");
  });

  it("POST /tenants/_e2e/echo-company does not accept tenant from body (JWT only)", async () => {
    const token = await loginAndGetToken();

    const me = await request(app.getHttpServer())
      .get("/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(me.status).toBe(200);
    const companyIdFromJwt = me.body.data.companyId as string;
    expect(typeof companyIdFromJwt).toBe("string");

    const reject = await request(app.getHttpServer())
      .post("/tenants/_e2e/echo-company")
      .set("Authorization", `Bearer ${token}`)
      .send({ companyId: "11111111-1111-1111-1111-111111111111" });
    expect(reject.status).toBe(400);

    const ok = await request(app.getHttpServer())
      .post("/tenants/_e2e/echo-company")
      .set("Authorization", `Bearer ${token}`)
      .send({ note: "hello" });
    expect([200, 201]).toContain(ok.status);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.companyId).toBe(companyIdFromJwt);
  });
});
