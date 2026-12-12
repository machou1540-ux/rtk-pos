import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exec, queryAll } from '../db';
import { tenantContext, requireRole, TenantContext } from '../auth/middleware';

const UuidSchema = z.string().uuid();

function tenantOf(request: { tenant?: TenantContext }): string {
  if (!request.tenant) throw new Error('missing_tenant_context');
  return request.tenant.tenantId;
}

function nowMs(): number {
  return Date.now();
}

function paramId(request: { params: unknown }, key: string): string {
  const params = request.params as { [key: string]: string };
  return z.string().uuid().parse(params[key]);
}

/**
 * Routes QR codes et menu public par token.
 *
 * - POST /tables/:tableId/qr        génère/récupère le QR d'une table (manager)
 * - GET  /t/:url_token              route client PWA : menu d'une table (public, pas d'auth)
 */
export async function qrRoutes(app: FastifyInstance) {
  // --------------------------------------------------------------------------
  // Génération / récupération du QR code d'une table
  // --------------------------------------------------------------------------

  app.post(
    '/tables/:tableId/qr',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const tableId = paramId(request, 'tableId');

      // Vérifie que la table appartient au tenant connecté
      const tables = await queryAll(
        `SELECT id, number, is_group_table FROM dining_tables
         WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [tableId, tenantId]
      );
      if (tables.length === 0) {
        return reply.status(404).send({ error: 'table_not_found' });
      }

      const table = tables[0];
      if (!table) {
        return reply.status(404).send({ error: 'table_not_found' });
      }

      // QR existant pour cette table ?
      const existing = await queryAll(
        `SELECT id, tenant_id, table_id, type, url_token, created_at, updated_at
         FROM qr_codes
         WHERE table_id = ? AND deleted_at IS NULL
         LIMIT 1`,
        [tableId]
      );
      let qr: Record<string, unknown> | undefined;
      if (existing.length > 0) {
        qr = existing[0]!;
      } else {
        const id = crypto.randomUUID();
        const urlToken = crypto.randomUUID();
        const ts = nowMs();
        await exec(
          `INSERT INTO qr_codes (id, tenant_id, table_id, type, url_token, created_at, updated_at)
           VALUES (?, ?, ?, 'individual', ?, ?, ?)`,
          [id, tenantId, tableId, urlToken, ts, ts]
        );
        qr = {
          id,
          tenant_id: tenantId,
          table_id: tableId,
          type: 'individual',
          url_token: urlToken,
          created_at: ts,
          updated_at: ts,
        };
      }
      const host = request.headers.host ?? 'localhost';
      const qrUrl = `http://${host}/t/${qr.url_token}`;

      return reply.send({
        url_token: qr.url_token,
        qr_url: qrUrl,
        table: {
          id: table.id,
          number: table.number,
          is_group_table: table.is_group_table === 1,
        },
      });
    }
  );

  // --------------------------------------------------------------------------
  // Route client PWA : menu d'une table via son token QR (publique)
  // --------------------------------------------------------------------------

  app.get('/t/:url_token', async (request, reply) => {
    const { url_token } = z
      .object({ url_token: z.string().min(1) })
      .parse((request.params as { url_token: string }));

    // 1. Trouve le QR code (non supprimé)
    const qrRows = await queryAll(
      `SELECT id, tenant_id, table_id, type, url_token FROM qr_codes
       WHERE url_token = ? AND deleted_at IS NULL`,
      [url_token]
    );
    if (qrRows.length === 0) {
      return reply.status(404).send({ error: 'qr_not_found' });
    }
    const qr = qrRows[0];
    if (!qr) {
      return reply.status(404).send({ error: 'qr_not_found' });
    }
    const tenantId = qr.tenant_id as string;

    // 2. La table associée (même tenant)
    const tableRows = await queryAll(
      `SELECT id, number, is_group_table FROM dining_tables
       WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
      [qr.table_id as string, tenantId]
    );
    if (tableRows.length === 0) {
      return reply.status(404).send({ error: 'table_not_found' });
    }
    const table = tableRows[0];
    if (!table) {
      return reply.status(404).send({ error: 'table_not_found' });
    }

    // 3. Catégories actives du tenant, avec leurs items et modificateurs
    const categories = await queryAll(
      `SELECT id, name_fr, name_ar, position FROM menu_categories
       WHERE tenant_id = ? AND active = 1 AND deleted_at IS NULL
       ORDER BY position, name_fr`,
      [tenantId]
    );

    const categoriesWithItems: Record<string, unknown>[] = [];
    for (const category of categories) {
      const items = await queryAll(
        `SELECT id, name_fr, name_ar, description_fr, description_ar, price_dzd,
                photo_url, prep_time_min, available, position
         FROM menu_items
         WHERE category_id = ? AND tenant_id = ? AND available = 1 AND deleted_at IS NULL
         ORDER BY position, name_fr`,
        [category.id, tenantId]
      );

      const itemsWithModifiers: Record<string, unknown>[] = [];
      for (const item of items) {
        const groups = await queryAll(
          `SELECT id, name, min_select, max_select, required FROM modifier_groups
           WHERE menu_item_id = ? AND deleted_at IS NULL
           ORDER BY id`,
          [item.id]
        );

        const groupsWithOptions: Record<string, unknown>[] = [];
        for (const group of groups) {
          const options = await queryAll(
            `SELECT id, name, price_delta, available FROM modifier_options
             WHERE group_id = ? AND deleted_at IS NULL
             ORDER BY id`,
            [group.id]
          );
          groupsWithOptions.push({
            ...group,
            required: group.required === 1,
            options,
          });
        }

        itemsWithModifiers.push({
          ...item,
          price_dzd: item.price_dzd,
          available: item.available === 1,
          modifiers: groupsWithOptions,
        });
      }

      categoriesWithItems.push({
        ...category,
        items: itemsWithModifiers,
      });
    }

    return reply.send({
      table: {
        id: table.id,
        number: table.number,
        is_group_table: table.is_group_table === 1,
      },
      qr: {
        type: qr.type,
        url_token: qr.url_token,
      },
      tenant_id: tenantId,
      categories: categoriesWithItems,
    });
  });
}
