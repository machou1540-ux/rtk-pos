import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import fastify, { FastifyInstance } from 'fastify';
import { getDb, exec, queryAll } from '../../db';
import { signToken } from '../../auth/jwt';
import { menuRoutes } from '../routes';
import { qrRoutes } from '../../qr/routes';

describe('Menu CRUD & multi-tenant isolation', () => {
  let app: FastifyInstance;
  let tenantAId: string;
  let tenantBId: string;
  let userAId: string;
  let userBId: string;
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    app = fastify({ logger: false });
    menuRoutes(app);
    qrRoutes(app);

    const bcrypt = await import('bcrypt');
    const pinHash = await bcrypt.hash('1234', 10);

    const db = await getDb();

    // Schéma minimal pour les tests (sprint 1 tables + menu)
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
    userBId = crypto.randomUUID();

    db.run(
      `INSERT INTO tenants (id, name, default_currency) VALUES ('${tenantAId}', 'Tenant A', 'DZD'), ('${tenantBId}', 'Tenant B', 'DZD')`
    );
    db.run(
      `INSERT INTO users (id, tenant_id, email, pin_hash, role) VALUES ('${userAId}', '${tenantAId}', 'a@test.com', '${pinHash}', 'manager'), ('${userBId}', '${tenantBId}', 'b@test.com', '${pinHash}', 'manager')`
    );

    tokenA = signToken({ userId: userAId, tenantId: tenantAId, role: 'manager' });
    tokenB = signToken({ userId: userBId, tenantId: tenantBId, role: 'manager' });

    headersA = { authorization: `Bearer ${tokenA}` };
    headersB = { authorization: `Bearer ${tokenB}` };
  });

  afterAll(async () => {
    await app.close();
  });

  let headersA: { authorization: string };
  let headersB: { authorization: string };

  it('POST /menu/categories creates a category for tenant A', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/menu/categories',
      headers: headersA,
      body: { name_fr: 'Boissons', name_ar: 'مشروبات', position: 1 },
    });
    expect(res.statusCode).toBe(201);
    const json = res.json();
    expect(json.tenant_id).toBe(tenantAId);
    expect(json.name_fr).toBe('Boissons');
    expect(json.name_ar).toBe('مشروبات');
    expect(json.active).toBe(true);
  });

  it('GET /menu/categories returns only tenant A categories (isolation)', async () => {
    // Tenant B crée sa propre catégorie
    await app.inject({
      method: 'POST',
      url: '/menu/categories',
      headers: headersB,
      body: { name_fr: 'Cat B', name_ar: 'فئة ب', position: 1 },
    });

    const res = await app.inject({
      method: 'GET',
      url: '/menu/categories',
      headers: headersA,
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(Array.isArray(json)).toBe(true);
    // tenant A ne voit que sa catégorie (aucune fuite vers tenant B)
    expect(json.every((c: { tenant_id: string }) => c.tenant_id === tenantAId)).toBe(true);
    expect(json.some((c: { name_fr: string }) => c.name_fr === 'Cat B')).toBe(false);
  });

  it('POST /menu/items creates an item linked to a category', async () => {
    const catRes = await app.inject({
      method: 'POST',
      url: '/menu/categories',
      headers: headersA,
      body: { name_fr: 'Entrées', name_ar: 'مقبلات', position: 2 },
    });
    const categoryId = catRes.json().id;

    const res = await app.inject({
      method: 'POST',
      url: '/menu/items',
      headers: headersA,
      body: {
        category_id: categoryId,
        name_fr: 'Salade',
        name_ar: 'سلطة',
        price_dzd: 30000,
        available: true,
      },
    });
    expect(res.statusCode).toBe(201);
    const json = res.json();
    expect(json.tenant_id).toBe(tenantAId);
    expect(json.category_id).toBe(categoryId);
    expect(json.price_dzd).toBe(30000);
  });

  it('GET /menu/items filters by tenant_id and category (isolation)', async () => {
    // Récupère l'id d'une catégorie tenant A créée précédemment
    const catsA = await app.inject({
      method: 'GET',
      url: '/menu/categories',
      headers: headersA,
    });
    const catAId = catsA.json()[0].id;

    // Item appartenant à tenant B dans sa propre catégorie
    const catsB = await app.inject({
      method: 'GET',
      url: '/menu/categories',
      headers: headersB,
    });
    const catBId = catsB.json().find((c: { name_fr: string }) => c.name_fr === 'Cat B')?.id;
    if (catBId) {
      await app.inject({
        method: 'POST',
        url: '/menu/items',
        headers: headersB,
        body: { category_id: catBId, name_fr: 'Item B', name_ar: 'عنصر ب', price_dzd: 5000 },
      });
    }

    const res = await app.inject({
      method: 'GET',
      url: `/menu/items?category_id=${catAId}`,
      headers: headersA,
    });
    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(Array.isArray(json)).toBe(true);
    expect(json.every((i: { tenant_id: string }) => i.tenant_id === tenantAId)).toBe(true);
    expect(json.some((i: { name_fr: string }) => i.name_fr === 'Item B')).toBe(false);
  });

  it('Tenant A cannot read/update/delete an item owned by tenant B', async () => {
    // Crée un item tenant B
    const catsB = await app.inject({
      method: 'GET',
      url: '/menu/categories',
      headers: headersB,
    });
    let catBId = catsB.json().find((c: { name_fr: string }) => c.name_fr === 'Cat B')?.id;
    if (!catBId) {
      // fallback: crée une catégorie B
      const cRes = await app.inject({
        method: 'POST',
        url: '/menu/categories',
        headers: headersB,
        body: { name_fr: 'Cat B2', name_ar: 'فئة ب2', position: 1 },
      });
      catBId = cRes.json().id;
    }
    const itemB = await app.inject({
      method: 'POST',
      url: '/menu/items',
      headers: headersB,
      body: { category_id: catBId, name_fr: 'Item B secret', name_ar: 'سر ب', price_dzd: 100 },
    });
    const itemBId = itemB.json().id;

    // Tenant A tente de lire l'item de B -> 404 (isolation)
    const getRes = await app.inject({
      method: 'GET',
      url: `/menu/items?category_id=${catBId}`,
      headers: headersA,
    });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.json().some((i: { id: string }) => i.id === itemBId)).toBe(false);

    // Tenant A tente de mettre à jour l'item de B -> 404
    const putRes = await app.inject({
      method: 'PUT',
      url: `/menu/items/${itemBId}`,
      headers: headersA,
      body: { name_fr: 'hack' },
    });
    expect(putRes.statusCode).toBe(404);

    // Tenant A tente de supprimer l'item de B -> 404
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/menu/items/${itemBId}`,
      headers: headersA,
    });
    expect(delRes.statusCode).toBe(404);
  });

  it('Modifier groups and options are isolated per tenant', async () => {
    // Crée un item tenant A
    const catsA = await app.inject({
      method: 'GET',
      url: '/menu/categories',
      headers: headersA,
    });
    const catAId = catsA.json().find((c: { name_fr: string }) => c.name_fr === 'Entrées')?.id;
    const itemA = await app.inject({
      method: 'POST',
      url: '/menu/items',
      headers: headersA,
      body: { category_id: catAId, name_fr: 'Item avec modif', name_ar: 'عنصر', price_dzd: 20000 },
    });
    const itemAId = itemA.json().id;

    // Tenant A ajoute un groupe de modificateurs à son item
    const grpRes = await app.inject({
      method: 'POST',
      url: `/menu/items/${itemAId}/modifiers`,
      headers: headersA,
      body: { menu_item_id: itemAId, name: 'Taille', min_select: 1, max_select: 1, required: true },
    });
    expect(grpRes.statusCode).toBe(201);
    const groupId = grpRes.json().id;

    const optRes = await app.inject({
      method: 'POST',
      url: `/menu/modifiers/${groupId}/options`,
      headers: headersA,
      body: { name: 'Grande', price_delta: 5000, available: true },
    });
    expect(optRes.statusCode).toBe(201);

    // Récupère les modificateurs de l'item A
    const modRes = await app.inject({
      method: 'GET',
      url: `/menu/items/${itemAId}/modifiers`,
      headers: headersA,
    });
    expect(modRes.statusCode).toBe(200);
    const groups = modRes.json();
    expect(groups.some((g: { id: string }) => g.id === groupId)).toBe(true);
    expect(groups[0].options.some((o: { name: string }) => o.name === 'Grande')).toBe(true);

    // Tenant B ne peut pas ajouter d'option au groupe de A
    const badOpt = await app.inject({
      method: 'POST',
      url: `/menu/modifiers/${groupId}/options`,
      headers: headersB,
      body: { name: 'Hack B', price_delta: 0 },
    });
    expect(badOpt.statusCode).toBe(404);
  });

  it('Unauthenticated requests to menu CRUD are rejected', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/menu/categories',
    });
    expect(res.statusCode).toBe(401);
  });
});
