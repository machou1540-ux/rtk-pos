import fastify from 'fastify';
import { env } from './env';
import { authRoutes } from './auth/routes';
import { menuRoutes } from './menu/routes';
import { qrRoutes } from './qr/routes';

const app = fastify({ logger: true });

app.get('/health', async () => {
  return { status: 'ok' };
});

app.get('/', async () => {
  return { name: '@rtk/server', version: '0.1.0' };
});

app.register(authRoutes, { prefix: '/auth' });
app.register(menuRoutes);
app.register(qrRoutes);

const port = Number(env.PORT);
const host = env.HOST;

app.listen({ port, host }, (err) => {
  if (err) {
    app.log.error(err);
    process.exit(1);
  }
  app.log.info(`RTK server listening on http://${host}:${port}`);
});
