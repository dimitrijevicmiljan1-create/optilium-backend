import { Logger, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";
import {
  getAppListenPort,
  getCorsOrigins,
  getNodeEnv,
  isSwaggerEnabled,
} from "./config/app.config";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { ResponseEnvelopeInterceptor } from "./common/interceptors/response-envelope.interceptor";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(logger);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());

  const config = app.get(ConfigService);
  const cors = getCorsOrigins(config);
  app.enableCors({
    origin: cors.mode === "reflectAny" ? true : cors.origins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Internal-Key"],
    credentials: false,
  });
  const swaggerOn = isSwaggerEnabled(config);

  if (swaggerOn) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("Optilium API")
      .setDescription(
        "Phase 1A REST API. Use Bearer JWT on user routes; send x-internal-key for ingestion.",
      )
      .setVersion("1.0")
      .addBearerAuth(
        {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          in: "header",
        },
        "access-token",
      )
      .addApiKey(
        { type: "apiKey", name: "x-internal-key", in: "header" },
        "internal-ingestion",
      )
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("docs", app, document);
  }

  const port = getAppListenPort(config);
  await app.listen(port);

  const nodeEnv = getNodeEnv(config);
  logger.log(
    `Listening on http://localhost:${port} (NODE_ENV=${nodeEnv ?? "undefined"})`,
  );
  if (swaggerOn) {
    logger.log(`OpenAPI UI: http://localhost:${port}/docs`);
  }
}

bootstrap();
