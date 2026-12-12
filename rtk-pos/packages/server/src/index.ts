import fastify from 'fastify';
import { env } from './env';
import { authRoutes } from './auth/routes';
import { menuRoutes } from './menu/routes';
import { qrRoutes } from './qr/routes';
import { getDb } from './db';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = join(__filename, '..');

const app = fastify({ logger: true });

// Initialisation de la base de données (schéma initial)
const dbInit = await getDb();
const schemaSql = readFileSync(join(__dirname, '..', 'migrations', '0001_init.sql'), 'utf8');
dbInit.run(schemaSql);

app.get('/health', async () => {
  return { status: 'ok' };
});

app.get('/diag-tenant', async (request, reply) => {
  const db = await getDb();
  const id = crypto.randomUUID();
  try {
    const stmt = db.prepare('INSERT INTO tenants (id, name, default_currency) VALUES (?, ?, ?)');
    stmt.run([id, 'Test RunStmt', 'DZD']);
    stmt.free();
    return reply.send({ success: true, id });
  } catch (e: any) {
    return reply.status(500).send({ error: e.message });
  }
});

app.get('/', async () => {
  return { name: '@rtk/server', version: '0.1.0' };
});

// ============================================================================
// Route de seed pour les tests (à retirer en production)
// ============================================================================
app.post('/seed', async (request, reply) => {
  const db = await getDb();
  const ts = Date.now();

  const insert = (sql: string, params: unknown[] = []) => {
    const stmt = db.prepare(sql);
    stmt.run(params);
    stmt.free();
  };

  try {
    const tenantId = crypto.randomUUID();
    insert(`INSERT INTO tenants (id, name, default_currency) VALUES (?, ?, 'DZD')`, [tenantId, 'Restaurant Test']);

    const tableId = crypto.randomUUID();
    insert(`INSERT INTO dining_tables (id, tenant_id, number, is_group_table) VALUES (?, ?, 1, 0)`, [tableId, tenantId]);

    const catId = crypto.randomUUID();
    insert(`INSERT INTO menu_categories (id, tenant_id, name_fr, name_ar, position, active) VALUES (?, ?, ?, ?, ?, ?)`, [catId, tenantId, 'Entrees', 'Cat A', 0, 1]);

    const itemId = crypto.randomUUID();
    insert(`INSERT INTO menu_items (id, tenant_id, category_id, name_fr, name_ar, price_dzd, available, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [itemId, tenantId, catId, 'Salade composée', 'سلطة', 1500, 1, 0]);

    const qrId = crypto.randomUUID();
    const urlToken = crypto.randomUUID();
    insert(`INSERT INTO qr_codes (id, tenant_id, table_id, type, url_token) VALUES (?, ?, ?, 'table', ?)`, [qrId, tenantId, tableId, urlToken]);

    return reply.send({ success: true, tenantId, tableId, catId, itemId, urlToken });
  } catch (e: any) {
    return reply.status(500).send({ error: e.message, step: 'tables' });
  }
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
