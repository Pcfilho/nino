import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

import { copyResolvedEnvironment, resolveSecretReferences, type SecretManagerPort } from './config/env';

async function bootstrap() {
  let secretManager: SecretManagerServiceClient | undefined;
  const secretManagerPort: SecretManagerPort = {
    async accessSecretVersion(request) {
      secretManager ??= new SecretManagerServiceClient();
      const [version] = await secretManager.accessSecretVersion(request);
      return [{ payload: { data: version.payload?.data ?? null } }];
    },
  };
  const resolvedEnvironment = await resolveSecretReferences(process.env, secretManagerPort);
  copyResolvedEnvironment(process.env, resolvedEnvironment);

  const { AppModule } = await import('./app.module');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.useBodyParser('json', { limit: '12mb' });
  const port = process.env.PORT ?? 8080;
  await app.listen(port);
  app.get(Logger).log(`nino-api on :${port}`);
}

void bootstrap();
