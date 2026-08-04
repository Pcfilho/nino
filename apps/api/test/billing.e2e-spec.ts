import 'reflect-metadata';
import { join } from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import request from 'supertest';

import { ENTITLEMENT_PORT, type EntitlementPort } from '../src/modules/billing/entitlement.port';

// Evita carregar a cadeia ESM de `jose` através do firebase-admin no Jest CJS. O guard de
// App Check não é a unidade deste e2e e é sobrescrito ao criar a aplicação.
jest.mock('firebase-admin/app', () => ({
  applicationDefault: jest.fn(),
  getApps: jest.fn(() => []),
  initializeApp: jest.fn(() => ({})),
}));
jest.mock('firebase-admin/app-check', () => ({ getAppCheck: jest.fn() }));
jest.mock('@clerk/backend', () => ({
  verifyToken: jest.fn(async () => ({ sub: 'user_test_billing' })),
}));

describe('Billing (e2e — RevenueCat + testcontainers Postgres)', () => {
  const userId = '018f47e2-7d9a-7f21-a506-4b6be6f27abc';
  const aliasUserId = '018f47e2-7d9a-7f21-a506-4b6be6f27abd';
  const webhookAuthorization = 'revenuecat-e2e-authorization-secret';
  let app: INestApplication;
  let container: StartedPostgreSqlContainer;
  let pool: Pool;
  let entitlement: EntitlementPort;

  const event = (overrides: Record<string, unknown> = {}) => ({
    event: {
      id: 'rc-event-1',
      type: 'INITIAL_PURCHASE',
      app_user_id: 'user_test_billing',
      entitlement_ids: ['pro'],
      expiration_at_ms: Date.now() + 86_400_000,
      event_timestamp_ms: Date.now(),
      ...overrides,
    },
  });

  beforeAll(async () => {
    try {
    container = await new PostgreSqlContainer('postgres:17-alpine')
      .withDatabase('nino')
      .withUsername('nino')
      .withPassword('nino')
      .start();
    const databaseUrl = container.getConnectionUri();
    pool = new Pool({ connectionString: databaseUrl });
    await migrate(drizzle(pool), { migrationsFolder: join(__dirname, '..', 'drizzle') });
    await pool.query(
      'INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)',
      [userId, 'user_test_billing', 'billing@example.com'],
    );
    await pool.query(
      'INSERT INTO users (id, clerk_user_id, email) VALUES ($1, $2, $3)',
      [aliasUserId, 'user_test_billing_alias', 'billing-alias@example.com'],
    );

    process.env.DATABASE_URL = databaseUrl;
    process.env.NODE_ENV = 'production';
    process.env.APP_CHECK_ENABLED = 'true';
    // AppCheckGuard é sobrescrito abaixo; a env continua validando o par obrigatório
    // (APP_CHECK_ENABLED=true exige projeto Firebase), como já se faz com CLERK_JWT_KEY.
    process.env.FIREBASE_PROJECT_ID = 'e2e-firebase-project-placeholder';
    process.env.CLERK_JWT_KEY = 'e2e-public-key-placeholder';
    process.env.REVENUECAT_WEBHOOK_AUTHORIZATION = webhookAuthorization;

    const { AppModule } = await import('../src/app.module');
    const { AppCheckGuard } = await import('../src/modules/generation/app-check.guard');
    const moduleRef: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(AppCheckGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    entitlement = app.get<EntitlementPort>(ENTITLEMENT_PORT);
    } catch (error) {
      console.error('[billing e2e beforeAll] falhou:', error);
      throw error;
    }
  }, 120_000);

  beforeEach(async () => {
    await pool.query('TRUNCATE revenuecat_events, user_entitlements');
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await container?.stop();
  });

  it('rejeita webhook sem a autorização configurada', async () => {
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .send(event())
      .expect(401);
    await expect(entitlement.isPro(userId)).resolves.toBe(false);
  });

  it('compra concede Pro e a porta é legível por outro módulo', async () => {
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event())
      .expect(200, { received: true });

    await expect(entitlement.isPro(userId)).resolves.toBe(true);
  });

  it('expiração revoga Pro', async () => {
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event())
      .expect(200);
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event({ id: 'rc-event-expired', type: 'EXPIRATION', expiration_at_ms: Date.now() - 1, event_timestamp_ms: Date.now() + 1 }))
      .expect(200);

    await expect(entitlement.isPro(userId)).resolves.toBe(false);
  });

  it('evento atrasado não reativa entitlement já revogado', async () => {
    const revokedAt = Date.now();
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event({ id: 'rc-event-refunded', type: 'REFUND', expiration_at_ms: revokedAt - 1, event_timestamp_ms: revokedAt }))
      .expect(200);
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event({ id: 'rc-event-late-renewal', type: 'RENEWAL', event_timestamp_ms: revokedAt - 1 }))
      .expect(200);

    await expect(entitlement.isPro(userId)).resolves.toBe(false);
  });

  it('revogação sem entitlement_ids remove Pro já conhecido', async () => {
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event())
      .expect(200);
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event({ id: 'rc-event-expired-no-entitlement', type: 'EXPIRATION', entitlement_ids: undefined, expiration_at_ms: Date.now() - 1, event_timestamp_ms: Date.now() + 1 }))
      .expect(200);

    await expect(entitlement.isPro(userId)).resolves.toBe(false);
  });

  it('prioriza app_user_id sobre original e aliases', async () => {
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(event({ id: 'rc-event-identity-priority', aliases: ['user_test_billing_alias'] }))
      .expect(200);

    await expect(entitlement.isPro(userId)).resolves.toBe(true);
    await expect(entitlement.isPro(aliasUserId)).resolves.toBe(false);
  });

  it('entrega duplicada não duplica evento nem entitlement', async () => {
    const body = event({ id: 'rc-event-duplicate' });
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(body)
      .expect(200);
    await request(app.getHttpServer())
      .post('/billing/webhooks/revenuecat')
      .set('Authorization', webhookAuthorization)
      .send(body)
      .expect(200);

    await expect(pool.query('SELECT event_id FROM revenuecat_events')).resolves.toMatchObject({ rowCount: 1 });
    await expect(pool.query('SELECT user_id FROM user_entitlements')).resolves.toMatchObject({ rowCount: 1 });
  });
});
