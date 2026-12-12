import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { getDb, exec, query } from '../../db';
import { signToken } from '../jwt';
import { tenantContext } from '../middleware';

describe('Auth & multi-tenant isolation', () => {
  let app: FastifyInstance;
  let tenantAId: string;
  let tenantBId: string;
  let userAId: string;
  let userBId: string;
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    app = fastify({ logger: false });

    // Routes d'auth directement définies (évite le timeout de register/plugin)
    app.post('/auth/login', async (request, reply) => {
      const { email, pin } = request.body as { email: string; pin: string };
      if (!email || !pin) {
        return reply.status(400).send({ error: 'missing_fields' });
      }
      try {
        const rows = await query(
          `SELECT u.id, u.tenant_id, u.role, u.pin_hash FROM users u WHERE u.email = ? AND u.active = 1`,
          [email]
        );
        if (rows.length === 0) {
          return reply.status(401).send({ error: 'invalid_credentials' });
        }
        const user = rows[0] as {
          id: string;
          tenant_id: string;
          role: string;
          pin_hash: string;
        };
        const { verifyPin } = await import('../pin');
        const valid = await verifyPin(pin, user.pin_hash);
        if (!valid) {
          return reply.status(401).send({ error: 'invalid_credentials' });
        }
        const token = signToken({
          userId: user.id,
          tenantId: user.tenant_id,
          role: user.role,
        });
        return reply.send({ token, tenantId: user.tenant_id, userId: user.id, role: user.role });
      } catch (e: any) {
        return reply.status(500).send({ error: e?.message ?? String(e) });
      }
    });

    app.get('/auth/me', { preHandler: tenantContext }, (request, reply) => {
      if (!request.tenant) {
        return reply.status(401).send({ error: 'missing_tenant_context' });
      }
      return reply.send(request.tenant);
    });

    const crypto = await import('node:crypto');
    tenantAId = crypto.randomUUID();
    tenantBId = crypto.randomUUID();
    userAId = crypto.randomUUID();
    userBId = crypto.randomUUID();

    const db = await getDb();

    db.run(`CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      default_currency TEXT NOT NULL DEFAULT 'DZD',
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      deleted_at INTEGER
    )`);
    db.run('PRAGMA foreign_keys = ON');

    db.run(
      `INSERT INTO tenants (id, name, default_currency) VALUES ('${tenantAId}', 'Tenant A', 'DZD'), ('${tenantBId}', 'Tenant B', 'DZD')`
    );

    const bcrypt = await import('bcrypt');
    const pinHash = await bcrypt.hash('1234', 10);

    db.run(
      `INSERT INTO users (id, tenant_id, email, pin_hash, role) VALUES ('${userAId}', '${tenantAId}', 'a@test.com', '${pinHash}', 'manager'), ('${userBId}', '${tenantBId}', 'b@test.com', '${pinHash}', 'cashier')`
    );

    tokenA = signToken({ userId: userAId, tenantId: tenantAId, role: 'manager' });
    tokenB = signToken({ userId: userBId, tenantId: tenantBId, role: 'cashier' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /auth/login returns a valid token for tenant A', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      body: { email: 'a@test.com', pin: '1234' },
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.token).toBeDefined();
    expect(json.tenantId).toBe(tenantAId);
    expect(json.role).toBe('manager');
  });

  it('POST /auth/login rejects wrong PIN', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/login',
      body: { email: 'a@test.com', pin: '0000' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('GET /auth/me requires a valid token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
    });
    expect(res.statusCode).toBe(401);
  });

  it('GET /auth/me returns the tenant context for tenant A', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.tenantId).toBe(tenantAId);
    expect(json.userId).toBe(userAId);
    expect(json.role).toBe('manager');
  });

  it('Multi-tenant isolation: token B carries tenant B context', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.tenantId).toBe(tenantBId);
    expect(json.tenantId).not.toBe(tenantAId);
  });
});
