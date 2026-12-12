import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { getDb, exec, queryAll } from '../../db';
import { signToken } from '../../auth/jwt';
import { qrRoutes } from '../routes';
import { menuRoutes } from '../../menu/routes';

describe('QR codes & public table menu (/t/:url_token)', () => {
  let app: FastifyInstance;
  let tenantAId: string;
  let tenantBId: string;
  let userAId: string;
  let tokenA: string;

  beforeAll(async () => {
    app = fastify({ logger: false });
    menuRoutes(app);
    qrRoutes(app);

    const bcrypt = await import('bcrypt');
    const pinHash = await bcrypt.hash('1234', 10);

    const db = await getDb();

    db.run(`CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, default_currency TEXT NOT NULL DEFAULT 'DZD',
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      email TEXT NOT NULL, pin_hash TEXT NOT NULL, role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS dining_tables (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      number TEXT NOT NULL, qr_code_id TEXT, is_group_table INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS qr_codes (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE CASCADE,
      type TEXT NOT NULL, url_token TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS menu_categories (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      name_fr TEXT NOT NULL, name_ar TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS menu_items (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
      name_fr TEXT NOT NULL, name_ar TEXT NOT NULL, description_fr TEXT, description_ar TEXT,
      price_dzd INTEGER NOT NULL, photo_url TEXT, prep_time_min INTEGER,
      available INTEGER NOT NULL DEFAULT 1, position INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS modifier_groups (
      id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
      name TEXT NOT NULL, min_select INTEGER NOT NULL DEFAULT 0, max_select INTEGER NOT NULL DEFAULT 0,
      required INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS modifier_options (
      id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES modifier_groups(id) ON DELETE CASCADE,
      name TEXT NOT NULL, price_delta INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000),
      updated_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now') * 1000), deleted_at INTEGER
    )`);
    db.run('PRAGMA foreign_keys = ON');

    tenantAId = crypto.randomUUID();
    tenantBId = crypto.randomUUID();
    userAId = crypto.randomUUID();

    db.run(
      `INSERT INTO tenants (id, name, default_currency) VALUES ('${tenantAId}', 'Tenant A', 'DZD'), ('${tenantBId}', 'Tenant B', 'DZD')`
    );
    db.run(
      `INSERT INTO users (id, tenant_id, email, pin_hash, role) VALUES ('${userAId}', '${tenantAId}', 'a@test.com', '${pinHash}', 'manager')`
    );

    tokenA = signToken({ userId: userAId, tenantId: tenantAId, role: 'manager' });

    headersA = { authorization: `Bearer ${tokenA}` };
  });

  afterAll(async () => {
    await app.close();
  });

  let headersA: { authorization: string };

  it('POST /tables/:tableId/qr generates a QR token for a table of the tenant', async () => {
    const tableId = crypto.randomUUID();
    await exec(
      `INSERT INTO dining_tables (id, tenant_id, number, is_group_table, created_at, updated_at)
       VALUES (?, ?, '5', 0, ${Date.now()}, ${Date.now()})`,
      [tableId, tenantAId]
    );

    const res = await app.inject({
      method: 'POST',
      url: `/tables/${tableId}/qr`,
      headers: headersA,
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.url_token).toBeDefined();
    expect(typeof json.url_token).toBe('string');
    expect(json.qr_url).toContain(`/t/${json.url_token}`);
    expect(json.table.number).toBe('5');
  });

  it('POST /tables/:tableId/qr returns 404 for a table of another tenant', async () => {
    const tableId = crypto.randomUUID();
    await exec(
      `INSERT INTO dining_tables (id, tenant_id, number, created_at, updated_at)
       VALUES (?, ?, '9', ${Date.now()}, ${Date.now()})`,
      [tableId, tenantBId]
    );

    const res = await app.inject({
      method: 'POST',
      url: `/tables/${tableId}/qr`,
      headers: headersA,
    });
    expect(res.statusCode).toBe(404);
  });

  it('GET /t/:url_token returns the table menu (public, no auth)', async () => {
    const tableId = crypto.randomUUID();
    await exec(
      `INSERT INTO dining_tables (id, tenant_id, number, is_group_table, created_at, updated_at)
       VALUES (?, ?, '7', 0, ${Date.now()}, ${Date.now()})`,
      [tableId, tenantAId]
    );
    const urlToken = `qr_token_${crypto.randomUUID()}`;
    await exec(
      `INSERT INTO qr_codes (id, tenant_id, table_id, type, url_token, created_at, updated_at)
       VALUES (?, ?, ?, 'individual', ?, ${Date.now()}, ${Date.now()})`,
      [crypto.randomUUID(), tenantAId, tableId, urlToken]
    );

    // Catégorie + item tenant A
    const catId = crypto.randomUUID();
    await exec(
      `INSERT INTO menu_categories (id, tenant_id, name_fr, name_ar, position, active, created_at, updated_at)
       VALUES (?, ?, 'Boissons', 'مشروبات', 1, 1, ${Date.now()}, ${Date.now()})`,
      [catId, tenantAId]
    );
    const itemId = crypto.randomUUID();
    await exec(
      `INSERT INTO menu_items (id, tenant_id, category_id, name_fr, name_ar, price_dzd, available, position, created_at, updated_at)
       VALUES (?, ?, ?, 'Thé à la menthe', 'شاي بالنعناع', 2000, 1, 1, ${Date.now()}, ${Date.now()})`,
      [itemId, tenantAId, catId]
    );

    // Un item de tenant B (doit être absent)
    const catBId = crypto.randomUUID();
    await exec(
      `INSERT INTO menu_categories (id, tenant_id, name_fr, name_ar, position, active, created_at, updated_at)
       VALUES (?, ?, 'Cat B', 'فئة ب', 1, 1, ${Date.now()}, ${Date.now()})`,
      [catBId, tenantBId]
    );
    const itemBId = crypto.randomUUID();
    await exec(
      `INSERT INTO menu_items (id, tenant_id, category_id, name_fr, name_ar, price_dzd, available, position, created_at, updated_at)
       VALUES (?, ?, ?, 'Item B', 'عنصر ب', 500, 1, 1, ${Date.now()}, ${Date.now()})`,
      [itemBId, tenantBId, catBId]
    );

    const res = await app.inject({
      method: 'GET',
      url: `/t/${urlToken}`,
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.table.number).toBe('7');
    expect(json.tenant_id).toBe(tenantAId);
    expect(Array.isArray(json.categories)).toBe(true);
    const boissons = json.categories.find((c: { name_fr: string }) => c.name_fr === 'Boissons');
    expect(boissons).toBeDefined();
    expect(boissons.items.some((i: { name_fr: string }) => i.name_fr === 'Thé à la menthe')).toBe(true);
    // Aucun item de tenant B
    const allNames = json.categories.flatMap((c: { items: { name_fr: string }[] }) =>
      c.items.map((i: { name_fr: string }) => i.name_fr)
    );
    expect(allNames).not.toContain('Item B');
  });

  it('GET /t/:url_token returns 404 for an unknown token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/t/unknown_token_xyz',
    });
    expect(res.statusCode).toBe(404);
  });
});
