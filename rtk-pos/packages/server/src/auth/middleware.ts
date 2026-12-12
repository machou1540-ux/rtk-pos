import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyToken, extractToken } from './jwt';

// ---------------------------------------------------------------------------
// TenantContext : extrait l'ID du tenant depuis le JWT et l'attache à la requête.
// Toute requête authentifiée doit porter un tenant_id ; les routes publiques
// (ex: /health) n'ont pas besoin de ce middleware.
// ---------------------------------------------------------------------------

export interface TenantContext {
  userId: string;
  tenantId: string;
  role: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    tenant?: TenantContext;
  }
}

export function tenantContext(request: FastifyRequest, reply: FastifyReply, done: () => void) {
  const auth = request.headers.authorization;
  const token = extractToken(auth);

  if (!token) {
    return reply.status(401).send({ error: 'missing_token' });
  }

  const payload = verifyToken(token);
  if (!payload) {
    return reply.status(401).send({ error: 'invalid_token' });
  }

  request.tenant = {
    userId: payload.userId,
    tenantId: payload.tenantId,
    role: payload.role,
  };

  done();
}

export function requireRole(...allowedRoles: string[]) {
  return (request: FastifyRequest, reply: FastifyReply, done: () => void) => {
    if (!request.tenant) {
      return reply.status(401).send({ error: 'missing_tenant_context' });
    }
    if (!allowedRoles.includes(request.tenant.role)) {
      return reply.status(403).send({ error: 'forbidden_role' });
    }
    done();
  };
}
