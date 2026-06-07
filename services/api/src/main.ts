import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe, VersioningType } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import helmet from "helmet";
import { json, raw } from "express";
import { AppModule } from "./app.module";
import { GlobalExceptionFilter } from "./common/filters/global-exception.filter";
import { RequestIdInterceptor } from "./common/interceptors/request-id.interceptor";
import { createLogger } from "@avd/logger";

async function bootstrap() {
  const logger = createLogger({ service: "api" });
  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn", "log", "debug", "verbose"],
    bodyParser: false,
  });

  // Stripe webhook needs the raw body to verify the signature. We mount a
  // dedicated raw parser only for that path; everything else uses JSON.
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.use("/api/v1/billing/webhook", raw({ type: "application/json" }));
  expressApp.use((req: unknown, _res: unknown, next: () => void) => {
    const r = req as { rawBody?: Buffer; url?: string };
    if (r.url?.startsWith("/api/v1/billing/webhook") && Buffer.isBuffer(r.rawBody)) {
      (req as { body: unknown }).body = r.rawBody;
    }
    next();
  });
  expressApp.use(json({ limit: "10mb" }));

  app.use(helmet());
  app.enableCors({
    origin: process.env.APP_URL ?? "http://localhost:3000",
    credentials: true,
  });
  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new RequestIdInterceptor());

  const config = app.get(ConfigService);
  const port = config.get<number>("PORT", 4000);
  await app.listen(port);
  logger.info(`API listening on http://localhost:${port}/api/v1`);
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Bootstrap failed", err);
  process.exit(1);
});
