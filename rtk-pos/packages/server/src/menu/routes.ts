import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { exec, queryAll } from '../db';
import { tenantContext, requireRole, TenantContext } from '../auth/middleware';

// ---------------------------------------------------------------------------
// Schémas de validation Zod
// ---------------------------------------------------------------------------

const UuidSchema = z.string().uuid();

const CreateCategorySchema = z.object({
  name_fr: z.string().min(1),
  name_ar: z.string().min(1),
  position: z.number().int().nonnegative().default(0),
  active: z.boolean().default(true),
});

const UpdateCategorySchema = CreateCategorySchema.partial();

const CreateItemSchema = z.object({
  category_id: UuidSchema,
  name_fr: z.string().min(1),
  name_ar: z.string().min(1),
  description_fr: z.string().optional(),
  description_ar: z.string().optional(),
  price_dzd: z.number().int().nonnegative(),
  photo_url: z.string().url().optional().nullable(),
  prep_time_min: z.number().int().nonnegative().optional().nullable(),
  available: z.boolean().default(true),
  position: z.number().int().nonnegative().default(0),
});

const UpdateItemSchema = CreateItemSchema.partial();

const CreateModifierGroupSchema = z.object({
  menu_item_id: UuidSchema,
  name: z.string().min(1),
  min_select: z.number().int().nonnegative().default(0),
  max_select: z.number().int().nonnegative().default(0),
  required: z.boolean().default(false),
});

const UpdateModifierGroupSchema = CreateModifierGroupSchema.partial();

const CreateModifierOptionSchema = z.object({
  name: z.string().min(1),
  price_delta: z.number().int().default(0),
  available: z.boolean().default(true),
});

const UpdateModifierOptionSchema = CreateModifierOptionSchema.partial();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

export async function menuRoutes(app: FastifyInstance) {
  // =========================================================================
  // Catégories de menu (manager)
  // =========================================================================

  app.get(
    '/menu/categories',
    { preHandler: tenantContext },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const rows = await queryAll(
        `SELECT id, tenant_id, name_fr, name_ar, position, active,
                created_at, updated_at, deleted_at
         FROM menu_categories
         WHERE tenant_id = ? AND deleted_at IS NULL
         ORDER BY position, name_fr`,
        [tenantId]
      );
      return reply.send(rows);
    }
  );

  app.post(
    '/menu/categories',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const body = CreateCategorySchema.parse(request.body);
      const id = crypto.randomUUID();
      const ts = nowMs();
      await exec(
        `INSERT INTO menu_categories (id, tenant_id, name_fr, name_ar, position, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [id, tenantId, body.name_fr, body.name_ar, body.position, ts, ts]
      );
      return reply.status(201).send({
        id,
        tenant_id: tenantId,
        name_fr: body.name_fr,
        name_ar: body.name_ar,
        position: body.position,
        active: true,
        created_at: ts,
        updated_at: ts,
      });
    }
  );

  app.put(
    '/menu/categories/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');
      const body = UpdateCategorySchema.parse(request.body);

      const existing = await queryAll(
        `SELECT id FROM menu_categories WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'category_not_found' });
      }

      const ts = nowMs();
      const sets: string[] = [];
      const params: unknown[] = [];
      if (body.name_fr !== undefined) {
        sets.push('name_fr = ?');
        params.push(body.name_fr);
      }
      if (body.name_ar !== undefined) {
        sets.push('name_ar = ?');
        params.push(body.name_ar);
      }
      if (body.position !== undefined) {
        sets.push('position = ?');
        params.push(body.position);
      }
      if (body.active !== undefined) {
        sets.push('active = ?');
        params.push(body.active ? 1 : 0);
      }
      sets.push('updated_at = ?');
      params.push(ts);
      params.push(id, tenantId);

      await exec(
        `UPDATE menu_categories SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`,
        params
      );

      const row = await queryAll(
        `SELECT id, tenant_id, name_fr, name_ar, position, active, updated_at
         FROM menu_categories WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      return reply.send(row[0]);
    }
  );

  app.delete(
    '/menu/categories/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');

      const existing = await queryAll(
        `SELECT id FROM menu_categories WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'category_not_found' });
      }

      const ts = nowMs();
      await exec(
        `UPDATE menu_categories SET deleted_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`,
        [ts, ts, id, tenantId]
      );
      return reply.status(204).send();
    }
  );

  // =========================================================================
  // Items de menu (manager)
  // =========================================================================

  app.get(
    '/menu/items',
    { preHandler: tenantContext },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const { category_id, available } = request.query as {
        category_id?: string;
        available?: string;
      };

      let sql = `SELECT id, tenant_id, category_id, name_fr, name_ar, description_fr,
                        description_ar, price_dzd, photo_url, prep_time_min, available,
                        position, created_at, updated_at, deleted_at
                 FROM menu_items
                 WHERE tenant_id = ? AND deleted_at IS NULL`;
      const params: unknown[] = [tenantId];

      if (category_id) {
        sql += ` AND category_id = ?`;
        params.push(category_id);
      }
      if (available !== undefined) {
        sql += ` AND available = ?`;
        params.push(available === 'true' ? 1 : 0);
      }
      sql += ` ORDER BY position, name_fr`;

      const rows = await queryAll(sql, params);
      return reply.send(rows);
    }
  );

  app.post(
    '/menu/items',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const body = CreateItemSchema.parse(request.body);
      const id = crypto.randomUUID();
      const ts = nowMs();
      await exec(
        `INSERT INTO menu_items (id, tenant_id, category_id, name_fr, name_ar, description_fr,
                description_ar, price_dzd, photo_url, prep_time_min, available, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          tenantId,
          body.category_id,
          body.name_fr,
          body.name_ar,
          body.description_fr ?? null,
          body.description_ar ?? null,
          body.price_dzd,
          body.photo_url ?? null,
          body.prep_time_min ?? null,
          body.available ? 1 : 0,
          body.position,
          ts,
          ts,
        ]
      );
      return reply.status(201).send({
        id,
        tenant_id: tenantId,
        category_id: body.category_id,
        name_fr: body.name_fr,
        name_ar: body.name_ar,
        description_fr: body.description_fr,
        description_ar: body.description_ar,
        price_dzd: body.price_dzd,
        photo_url: body.photo_url,
        prep_time_min: body.prep_time_min,
        available: body.available,
        position: body.position,
        created_at: ts,
        updated_at: ts,
      });
    }
  );

  app.put(
    '/menu/items/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');
      const body = UpdateItemSchema.parse(request.body);

      const existing = await queryAll(
        `SELECT id FROM menu_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'item_not_found' });
      }

      const ts = nowMs();
      const sets: string[] = [];
      const params: unknown[] = [];
      const setField = (col: string, val: unknown) => {
        if (val !== undefined) {
          sets.push(`${col} = ?`);
          params.push(val);
        }
      };
      setField('name_fr', body.name_fr);
      setField('name_ar', body.name_ar);
      setField('description_fr', body.description_fr ?? null);
      setField('description_ar', body.description_ar ?? null);
      setField('price_dzd', body.price_dzd);
      setField('photo_url', body.photo_url ?? null);
      setField('prep_time_min', body.prep_time_min ?? null);
      if (body.available !== undefined) {
        sets.push('available = ?');
        params.push(body.available ? 1 : 0);
      }
      if (body.position !== undefined) {
        sets.push('position = ?');
        params.push(body.position);
      }
      sets.push('updated_at = ?');
      params.push(ts);
      params.push(id, tenantId);

      await exec(`UPDATE menu_items SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`, params);

      const row = await queryAll(
        `SELECT id, tenant_id, category_id, name_fr, name_ar, description_fr, description_ar,
                price_dzd, photo_url, prep_time_min, available, position, updated_at
         FROM menu_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      return reply.send(row[0]);
    }
  );

  app.delete(
    '/menu/items/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');

      const existing = await queryAll(
        `SELECT id FROM menu_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'item_not_found' });
      }

      const ts = nowMs();
      await exec(
        `UPDATE menu_items SET deleted_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`,
        [ts, ts, id, tenantId]
      );
      return reply.status(204).send();
    }
  );

  // =========================================================================
  // Groupes de modificateurs / options (manager)
  // =========================================================================

  app.get(
    '/menu/items/:itemId/modifiers',
    { preHandler: tenantContext },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const itemId = paramId(request, 'itemId');

      // Vérifie que l'item appartient bien au tenant (isolation)
      const item = await queryAll(
        `SELECT id FROM menu_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [itemId, tenantId]
      );
      if (item.length === 0) {
        return reply.status(404).send({ error: 'item_not_found' });
      }

      const groups = await queryAll(
        `SELECT id, tenant_id, menu_item_id, name, min_select, max_select, required,
                created_at, updated_at, deleted_at
         FROM modifier_groups
         WHERE menu_item_id = ? AND deleted_at IS NULL
         ORDER BY id`,
        [itemId]
      );

      for (const group of groups) {
        const options = await queryAll(
          `SELECT id, group_id, name, price_delta, available, created_at, updated_at, deleted_at
           FROM modifier_options
           WHERE group_id = ? AND deleted_at IS NULL
           ORDER BY id`,
          [group.id]
        );
        (group as Record<string, unknown>).options = options;
      }

      return reply.send(groups);
    }
  );

  app.post(
    '/menu/items/:itemId/modifiers',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const itemId = paramId(request, 'itemId');
      const body = CreateModifierGroupSchema.parse(request.body);

      const item = await queryAll(
        `SELECT id FROM menu_items WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [itemId, tenantId]
      );
      if (item.length === 0) {
        return reply.status(404).send({ error: 'item_not_found' });
      }

      const id = crypto.randomUUID();
      const ts = nowMs();
      await exec(
        `INSERT INTO modifier_groups (id, tenant_id, menu_item_id, name, min_select, max_select, required, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          tenantId,
          body.menu_item_id,
          body.name,
          body.min_select,
          body.max_select,
          body.required ? 1 : 0,
          ts,
          ts,
        ]
      );
      return reply.status(201).send({
        id,
        tenant_id: tenantId,
        menu_item_id: body.menu_item_id,
        name: body.name,
        min_select: body.min_select,
        max_select: body.max_select,
        required: body.required,
        created_at: ts,
        updated_at: ts,
      });
    }
  );

  app.put(
    '/menu/modifiers/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');
      const body = UpdateModifierGroupSchema.parse(request.body);

      const existing = await queryAll(
        `SELECT mg.id FROM modifier_groups mg
         JOIN menu_items mi ON mi.id = mg.menu_item_id
         WHERE mg.id = ? AND mi.tenant_id = ? AND mg.deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'modifier_group_not_found' });
      }

      const ts = nowMs();
      const sets: string[] = [];
      const params: unknown[] = [];
      const setField = (col: string, val: unknown) => {
        if (val !== undefined) {
          sets.push(`${col} = ?`);
          params.push(val);
        }
      };
      setField('name', body.name);
      setField('min_select', body.min_select);
      setField('max_select', body.max_select);
      if (body.required !== undefined) {
        sets.push('required = ?');
        params.push(body.required ? 1 : 0);
      }
      sets.push('updated_at = ?');
      params.push(ts);
      params.push(id, tenantId);

      await exec(`UPDATE modifier_groups SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`, params);

      const row = await queryAll(
        `SELECT id, tenant_id, menu_item_id, name, min_select, max_select, required, updated_at
         FROM modifier_groups WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      return reply.send(row[0]);
    }
  );

  app.delete(
    '/menu/modifiers/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');

      const existing = await queryAll(
        `SELECT mg.id FROM modifier_groups mg
         JOIN menu_items mi ON mi.id = mg.menu_item_id
         WHERE mg.id = ? AND mi.tenant_id = ? AND mg.deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'modifier_group_not_found' });
      }

      const ts = nowMs();
      await exec(
        `UPDATE modifier_groups SET deleted_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`,
        [ts, ts, id, tenantId]
      );
      return reply.status(204).send();
    }
  );

  app.post(
    '/menu/modifiers/:groupId/options',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const groupId = paramId(request, 'groupId');
      const body = CreateModifierOptionSchema.parse(request.body);

      const group = await queryAll(
        `SELECT mg.id FROM modifier_groups mg
         JOIN menu_items mi ON mi.id = mg.menu_item_id
         WHERE mg.id = ? AND mi.tenant_id = ? AND mg.deleted_at IS NULL`,
        [groupId, tenantId]
      );
      if (group.length === 0) {
        return reply.status(404).send({ error: 'modifier_group_not_found' });
      }

      const id = crypto.randomUUID();
      const ts = nowMs();
      await exec(
        `INSERT INTO modifier_options (id, group_id, name, price_delta, available, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, groupId, body.name, body.price_delta, body.available ? 1 : 0, ts, ts]
      );
      return reply.status(201).send({
        id,
        group_id: groupId,
        name: body.name,
        price_delta: body.price_delta,
        available: body.available,
        created_at: ts,
        updated_at: ts,
      });
    }
  );

  app.put(
    '/menu/options/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');
      const body = UpdateModifierOptionSchema.parse(request.body);

      const existing = await queryAll(
        `SELECT mo.id FROM modifier_options mo
         JOIN modifier_groups mg ON mg.id = mo.group_id
         JOIN menu_items mi ON mi.id = mg.menu_item_id
         WHERE mo.id = ? AND mi.tenant_id = ? AND mo.deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'modifier_option_not_found' });
      }

      const ts = nowMs();
      const sets: string[] = [];
      const params: unknown[] = [];
      const setField = (col: string, val: unknown) => {
        if (val !== undefined) {
          sets.push(`${col} = ?`);
          params.push(val);
        }
      };
      setField('name', body.name);
      setField('price_delta', body.price_delta);
      if (body.available !== undefined) {
        sets.push('available = ?');
        params.push(body.available ? 1 : 0);
      }
      sets.push('updated_at = ?');
      params.push(ts);
      params.push(id, tenantId);

      await exec(`UPDATE modifier_options SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`, params);

      const row = await queryAll(
        `SELECT id, group_id, name, price_delta, available, updated_at
         FROM modifier_options WHERE id = ? AND tenant_id = ? AND deleted_at IS NULL`,
        [id, tenantId]
      );
      return reply.send(row[0]);
    }
  );

  app.delete(
    '/menu/options/:id',
    { preHandler: [tenantContext, requireRole('manager')] },
    async (request, reply) => {
      const tenantId = tenantOf(request);
      const id = paramId(request, 'id');

      const existing = await queryAll(
        `SELECT mo.id FROM modifier_options mo
         JOIN modifier_groups mg ON mg.id = mo.group_id
         JOIN menu_items mi ON mi.id = mg.menu_item_id
         WHERE mo.id = ? AND mi.tenant_id = ? AND mo.deleted_at IS NULL`,
        [id, tenantId]
      );
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'modifier_option_not_found' });
      }

      const ts = nowMs();
      await exec(
        `UPDATE modifier_options SET deleted_at = ?, updated_at = ? WHERE id = ? AND tenant_id = ?`,
        [ts, ts, id, tenantId]
      );
      return reply.status(204).send();
    }
  );
}
