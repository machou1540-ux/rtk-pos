import { signToken, verifyToken, extractToken } from './packages/server/src/auth/jwt.js';
import { tenantContext } from './packages/server/src/auth/middleware.js';
import fastify from 'fastify';

const token = signToken({ userId: 'u1', tenantId: 't1', role: 'manager' });
console.log('token:', token);
console.log('verifyToken result:', verifyToken(token));
console.log('extractToken:', extractToken(`Bearer ${token}`));

const app = fastify({ logger: false });
app.get('/test', { preHandler: tenantContext }, (req, reply) => {
  reply.send({ ok: true, tenant: req.tenant });
});

app.inject({ method: 'GET', url: '/test', headers: { authorization: `Bearer ${token}` } }, (err, res) => {
  console.log('status:', res.statusCode);
  console.log('body:', res.body);
});
