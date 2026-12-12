# RTK — Data Model (V1)

Toutes les tables métier ont : `id` (UUID texte), `tenant_id` (FK vers `tenants`), `created_at`, `updated_at`, `deleted_at` (soft delete).

Toute requête `SELECT` doit filtrer par `tenant_id`. Index sur `tenant_id` pour chaque table.

```sql
PRAGMA foreign_keys = ON;

-- ========================================================================
-- Tenant & auth
-- ========================================================================
CREATE TABLE tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  primary_color TEXT,
  languages TEXT NOT NULL DEFAULT '["fr"]',       -- JSON array
  default_currency TEXT NOT NULL DEFAULT 'DZD',
  sync_threshold_min INTEGER NOT NULL DEFAULT 8,  -- minutes
  kitchen_mode TEXT NOT NULL DEFAULT 'fifo',      -- fifo | optimized | manual
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE licenses (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,                              -- starter | pro | premium
  max_tables INTEGER,
  max_posts INTEGER,
  expires_at INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  role TEXT NOT NULL,                              -- manager | cashier | kitchen | waiter
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

-- ========================================================================
-- Table & session
-- ========================================================================
CREATE TABLE dining_tables (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  number TEXT NOT NULL,
  qr_code_id TEXT,
  is_group_table INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE qr_codes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                              -- individual | group
  url_token TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE table_sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  table_id TEXT NOT NULL REFERENCES dining_tables(id) ON DELETE CASCADE,
  status TEXT NOT NULL,                            -- open | ordering | served | closed
  opened_at INTEGER,
  closed_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE session_participants (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES table_sessions(id) ON DELETE CASCADE,
  first_name TEXT NOT NULL,
  emoji TEXT,
  joined_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

-- ========================================================================
-- Menu
-- ========================================================================
CREATE TABLE menu_categories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE menu_items (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES menu_categories(id) ON DELETE CASCADE,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  description_fr TEXT,
  description_ar TEXT,
  price_dzd INTEGER NOT NULL,                      -- en centimes DZD
  photo_url TEXT,
  prep_time_min INTEGER,
  available INTEGER NOT NULL DEFAULT 1,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE modifier_groups (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  min_select INTEGER NOT NULL DEFAULT 0,
  max_select INTEGER NOT NULL DEFAULT 0,
  required INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE modifier_options (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES modifier_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_delta INTEGER NOT NULL DEFAULT 0,          -- centimes DZD
  available INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

-- ========================================================================
-- Cart & order
-- ========================================================================
CREATE TABLE carts (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES table_sessions(id) ON DELETE CASCADE,
  status TEXT NOT NULL,                            -- open | validated | abandoned
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE cart_items (
  id TEXT PRIMARY KEY,
  cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  menu_item_id TEXT REFERENCES menu_items(id),
  participant_id TEXT REFERENCES session_participants(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  unit_price INTEGER NOT NULL,                     -- centimes DZD
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE cart_item_modifiers (
  id TEXT PRIMARY KEY,
  cart_item_id TEXT NOT NULL REFERENCES cart_items(id) ON DELETE CASCADE,
  modifier_option_id TEXT NOT NULL REFERENCES modifier_options(id) ON DELETE CASCADE
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES table_sessions(id),
  status TEXT NOT NULL,                            -- received | preparing | ready | served | cancelled
  total_dzd INTEGER NOT NULL DEFAULT 0,
  service_mode TEXT NOT NULL,                      -- sync_strict | split_service | flexible
  target_serve_at INTEGER,
  validated_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  cart_item_id TEXT REFERENCES cart_items(id),
  menu_item_id TEXT NOT NULL REFERENCES menu_items(id),
  participant_id TEXT REFERENCES session_participants(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price INTEGER NOT NULL,
  status TEXT NOT NULL,                            -- to_prepare | in_progress | ready | served | reassigned
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE order_item_status_history (
  id TEXT PRIMARY KEY,
  order_item_id TEXT NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  changed_by TEXT REFERENCES users(id)
);

-- ========================================================================
-- Kitchen
-- ========================================================================
CREATE TABLE kitchen_tickets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id),
  table_id TEXT NOT NULL REFERENCES dining_tables(id),
  status TEXT NOT NULL,
  target_serve_at INTEGER,
  ready_at INTEGER,
  served_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE kitchen_ticket_items (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES kitchen_tickets(id) ON DELETE CASCADE,
  order_item_id TEXT NOT NULL REFERENCES order_items(id),
  physical_label_code TEXT
);

-- ========================================================================
-- Cash & payment
-- ========================================================================
CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL REFERENCES orders(id),
  amount_dzd INTEGER NOT NULL,
  method TEXT NOT NULL,                            -- cash | cib | edahabia
  paid_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  cashier_id TEXT REFERENCES users(id),
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE cash_register_sessions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  opened_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  closed_at INTEGER,
  opened_by TEXT REFERENCES users(id),
  closed_by TEXT REFERENCES users(id),
  total_dzd INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

-- ========================================================================
-- Loyalty
-- ========================================================================
CREATE TABLE loyalty_accounts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE points_transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES orders(id),
  points_delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE offers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                              -- welcome | happy_hour | coupon
  value_type TEXT NOT NULL,                        -- percent | fixed | free_item
  value TEXT NOT NULL,
  conditions_json TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE coupon_redemptions (
  id TEXT PRIMARY KEY,
  offer_id TEXT NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES loyalty_accounts(id) ON DELETE CASCADE,
  order_id TEXT REFERENCES orders(id),
  redeemed_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  validated_by_cashier_id TEXT REFERENCES users(id)
);

-- ========================================================================
-- System
-- ========================================================================
CREATE TABLE staff_calls (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES table_sessions(id),
  reason TEXT NOT NULL,                            -- help | bill | complaint
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE sync_log (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  synced_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  payload_json TEXT,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

CREATE TABLE system_health_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now')*1000),
  deleted_at INTEGER
);

-- ========================================================================
-- Indexes multi-tenant (toute requête filtre par tenant_id)
-- ========================================================================
CREATE INDEX idx_licenses_tenant ON licenses(tenant_id);
CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_dining_tables_tenant ON dining_tables(tenant_id);
CREATE INDEX idx_qr_codes_tenant ON qr_codes(tenant_id);
CREATE INDEX idx_table_sessions_tenant ON table_sessions(tenant_id);
CREATE INDEX idx_session_participants_session ON session_participants(session_id);
CREATE INDEX idx_menu_categories_tenant ON menu_categories(tenant_id);
CREATE INDEX idx_menu_items_tenant ON menu_items(tenant_id);
CREATE INDEX idx_menu_items_category ON menu_items(category_id);
CREATE INDEX idx_modifier_groups_item ON modifier_groups(menu_item_id);
CREATE INDEX idx_modifier_options_group ON modifier_options(group_id);
CREATE INDEX idx_carts_session ON carts(session_id);
CREATE INDEX idx_cart_items_cart ON cart_items(cart_id);
CREATE INDEX idx_cart_item_modifiers_cart_item ON cart_item_modifiers(cart_item_id);
CREATE INDEX idx_orders_tenant ON orders(tenant_id);
CREATE INDEX idx_orders_session ON orders(session_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_item_status_history_item ON order_item_status_history(order_item_id);
CREATE INDEX idx_kitchen_tickets_tenant ON kitchen_tickets(tenant_id);
CREATE INDEX idx_kitchen_tickets_order ON kitchen_tickets(order_id);
CREATE INDEX idx_kitchen_ticket_items_ticket ON kitchen_ticket_items(ticket_id);
CREATE INDEX idx_kitchen_ticket_items_item ON kitchen_ticket_items(order_item_id);
CREATE INDEX idx_payments_tenant ON payments(tenant_id);
CREATE INDEX idx_payments_order ON payments(order_id);
CREATE INDEX idx_cash_register_sessions_tenant ON cash_register_sessions(tenant_id);
CREATE INDEX idx_loyalty_accounts_tenant ON loyalty_accounts(tenant_id);
CREATE INDEX idx_points_transactions_account ON points_transactions(account_id);
CREATE INDEX idx_offers_tenant ON offers(tenant_id);
CREATE INDEX idx_coupon_redemptions_offer ON coupon_redemptions(offer_id);
CREATE INDEX idx_coupon_redemptions_account ON coupon_redemptions(account_id);
CREATE INDEX idx_staff_calls_tenant ON staff_calls(tenant_id);
CREATE INDEX idx_sync_log_tenant ON sync_log(tenant_id);
CREATE INDEX idx_audit_log_tenant ON audit_log(tenant_id);
CREATE INDEX idx_system_health_events_tenant ON system_health_events(tenant_id);
```

## Notes d'implémentation

- `price_dzd`, `unit_price`, `amount_dzd`, `price_delta`, `total_dzd` sont stockés en **centimes DZD** (entier) pour éviter les erreurs de virgule flottante.
- `deleted_at` = soft delete : jamais de `DELETE FROM` sur les tables métier.
- `tenants.languages` est stocké en JSON (`["fr"]`, `["fr","ar"]`).
- Le fichier équivalent existe déjà dans le repo : `packages/server/migrations/0001_init.sql` et `packages/server/src/db/schema.ts` (Drizzle).
