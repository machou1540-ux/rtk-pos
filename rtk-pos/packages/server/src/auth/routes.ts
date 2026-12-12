import { FastifyInstance } from 'fastify';
import { exec, query } from '../db';
import { signToken } from './jwt';
import { hashPin, verifyPin } from './pin';
import { tenantContext, requireRole } from './middleware';

export async function authRoutes(app: FastifyInstance) {
  // POST /auth/register — crée un tenant + un utilisateur manager
  app.post('/auth/register', async (request, reply) => {
    const { email, pin, tenantName } = request.body as {
      email: string;
      pin: string;
      tenantName: string;
    };

    if (!email || !pin || !tenantName) {
      return reply.status(400).send({ error: 'missing_fields' });
    }

    const crypto = await import('node:crypto');
    const tenantId = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const pinHash = await hashPin(pin);

    await exec(
      `INSERT INTO tenants (id, name, default_currency) VALUES (?, ?, 'DZD')`,
      [tenantId, tenantName]
    );

    await exec(
      `INSERT INTO users (id, tenant_id, email, pin_hash, role) VALUES (?, ?, ?, ?, 'manager')`,
      [userId, tenantId, email, pinHash]
    );

    const token = signToken({ userId, tenantId, role: 'manager' });
    return reply.status(201).send({ token, tenantId, userId, role: 'manager' });
  });

  // POST /auth/login — authentifie un utilisateur et retourne un JWT
  app.post('/auth/login', async (request, reply) => {
    const { email, pin } = request.body as { email: string; pin: string };

    if (!email || !pin) {
      return reply.status(400).send({ error: 'missing_fields' });
    }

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

    const valid = await verifyPin(pin, user.pin_hash);
    if (!valid) {
      return reply.status(401).send({ error: 'invalid_credentials' });
    }

    const token = signToken({
      userId: user.id,
      tenantId: user.tenant_id,
      role: user.role,
    });
    return reply.send({
      token,
      tenantId: user.tenant_id,
      userId: user.id,
      role: user.role,
    });
  });

  // GET /auth/me — retourne le contexte tenant de l'utilisateur connecté
  app.get('/auth/me', { preHandler: tenantContext }, (request, reply) => {
    if (!request.tenant) {
      return reply.status(401).send({ error: 'missing_tenant_context' });
    }
    return reply.send(request.tenant);
  });
}
