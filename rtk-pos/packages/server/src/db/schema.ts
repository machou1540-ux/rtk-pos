import {
  index,
  integer,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

const createdAt = () =>
  integer('created_at', { mode: 'timestamp' })
    .notNull()
    .defaultNow();
const updatedAt = () =>
  integer('updated_at', { mode: 'timestamp' }).notNull().defaultNow();
const deletedAt = () => integer('deleted_at', { mode: 'timestamp' });
const tenantId = () => text('tenant_id').notNull();

// ---------------------------------------------------------------------------
// Tenant & auth
// ---------------------------------------------------------------------------

export const tenants = sqliteTable(
  'tenants',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    logoUrl: text('logo_url'),
    primaryColor: text('primary_color'),
    languages: text('languages', { mode: 'json' }).notNull().default(['fr']),
    defaultCurrency: text('default_currency').notNull().default('DZD'),
    syncThresholdMin: integer('sync_threshold_min').notNull().default(8),
    kitchenMode: text('kitchen_mode').notNull().default('fifo'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    tenantsIdx: index('tenants_idx').on(t.id),
  })
);

export const licenses = sqliteTable(
  'licenses',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    plan: text('plan').notNull(),
    maxTables: integer('max_tables'),
    maxPosts: integer('max_posts'),
    expiresAt: integer('expires_at', { mode: 'timestamp' }),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    licensesTenantIdx: index('licenses_tenant_idx').on(t.tenantId),
  })
);

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    email: text('email').notNull(),
    pinHash: text('pin_hash').notNull(),
    role: text('role').notNull(),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    usersTenantIdx: index('users_tenant_idx').on(t.tenantId),
  })
);

// ---------------------------------------------------------------------------
// Table & session
// ---------------------------------------------------------------------------

export const diningTables = sqliteTable(
  'dining_tables',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    number: text('number').notNull(),
    qrCodeId: text('qr_code_id'),
    isGroupTable: integer('is_group_table', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    diningTablesTenantIdx: index('dining_tables_tenant_idx').on(t.tenantId),
  })
);

export const qrCodes = sqliteTable(
  'qr_codes',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    tableId: text('table_id')
      .notNull()
      .references(() => diningTables.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    urlToken: text('url_token').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    qrCodesTenantIdx: index('qr_codes_tenant_idx').on(t.tenantId),
  })
);

export const tableSessions = sqliteTable(
  'table_sessions',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    tableId: text('table_id')
      .notNull()
      .references(() => diningTables.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    openedAt: integer('opened_at', { mode: 'timestamp' }),
    closedAt: integer('closed_at', { mode: 'timestamp' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    tableSessionsTenantIdx: index('table_sessions_tenant_idx').on(t.tenantId),
  })
);

export const sessionParticipants = sqliteTable(
  'session_participants',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => tableSessions.id, { onDelete: 'cascade' }),
    firstName: text('first_name').notNull(),
    emoji: text('emoji'),
    joinedAt: integer('joined_at', { mode: 'timestamp' }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    sessionParticipantsSessionIdx: index(
      'session_participants_session_idx'
    ).on(t.sessionId),
  })
);

// ---------------------------------------------------------------------------
// Menu
// ---------------------------------------------------------------------------

export const menuCategories = sqliteTable(
  'menu_categories',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    nameFr: text('name_fr').notNull(),
    nameAr: text('name_ar').notNull(),
    position: integer('position').notNull().default(0),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    menuCategoriesTenantIdx: index('menu_categories_tenant_idx').on(t.tenantId),
  })
);

export const menuItems = sqliteTable(
  'menu_items',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    categoryId: text('category_id')
      .notNull()
      .references(() => menuCategories.id, { onDelete: 'cascade' }),
    nameFr: text('name_fr').notNull(),
    nameAr: text('name_ar').notNull(),
    descriptionFr: text('description_fr'),
    descriptionAr: text('description_ar'),
    priceDzd: integer('price_dzd').notNull(),
    photoUrl: text('photo_url'),
    prepTimeMin: integer('prep_time_min'),
    available: integer('available', { mode: 'boolean' })
      .notNull()
      .default(true),
    position: integer('position').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    menuItemsTenantIdx: index('menu_items_tenant_idx').on(t.tenantId),
    menuItemsCategoryIdx: index('menu_items_category_idx').on(t.categoryId),
  })
);

export const modifierGroups = sqliteTable(
  'modifier_groups',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    menuItemId: text('menu_item_id')
      .notNull()
      .references(() => menuItems.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    minSelect: integer('min_select').notNull().default(0),
    maxSelect: integer('max_select').notNull().default(0),
    required: integer('required', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    modifierGroupsItemIdx: index('modifier_groups_item_idx').on(t.menuItemId),
  })
);

export const modifierOptions = sqliteTable(
  'modifier_options',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => modifierGroups.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    priceDelta: integer('price_delta').notNull().default(0),
    available: integer('available', { mode: 'boolean' })
      .notNull()
      .default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    modifierOptionsGroupIdx: index('modifier_options_group_idx').on(t.groupId),
  })
);

// ---------------------------------------------------------------------------
// Cart & order
// ---------------------------------------------------------------------------

export const carts = sqliteTable(
  'carts',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => tableSessions.id, { onDelete: 'cascade' }),
    status: text('status').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    cartsSessionIdx: index('carts_session_idx').on(t.sessionId),
  })
);

export const cartItems = sqliteTable(
  'cart_items',
  {
    id: text('id').primaryKey(),
    cartId: text('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    menuItemId: text('menu_item_id').references(() => menuItems.id),
    participantId: text('participant_id').references(
      () => sessionParticipants.id
    ),
    quantity: integer('quantity').notNull().default(1),
    notes: text('notes'),
    unitPrice: integer('unit_price').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    cartItemsCartIdx: index('cart_items_cart_idx').on(t.cartId),
  })
);

export const cartItemModifiers = sqliteTable(
  'cart_item_modifiers',
  {
    id: text('id').primaryKey(),
    cartItemId: text('cart_item_id')
      .notNull()
      .references(() => cartItems.id, { onDelete: 'cascade' }),
    modifierOptionId: text('modifier_option_id')
      .notNull()
      .references(() => modifierOptions.id, { onDelete: 'cascade' }),
  }
);

export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    sessionId: text('session_id')
      .notNull()
      .references(() => tableSessions.id),
    status: text('status').notNull(),
    totalDzd: integer('total_dzd').notNull().default(0),
    serviceMode: text('service_mode').notNull(),
    targetServeAt: integer('target_serve_at', { mode: 'timestamp' }),
    validatedAt: integer('validated_at', { mode: 'timestamp' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    ordersTenantIdx: index('orders_tenant_idx').on(t.tenantId),
    ordersSessionIdx: index('orders_session_idx').on(t.sessionId),
  })
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    cartItemId: text('cart_item_id').references(() => cartItems.id),
    menuItemId: text('menu_item_id')
      .notNull()
      .references(() => menuItems.id),
    participantId: text('participant_id').references(() => sessionParticipants.id),
    quantity: integer('quantity').notNull().default(1),
    unitPrice: integer('unit_price').notNull(),
    status: text('status').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    orderItemsOrderIdx: index('order_items_order_idx').on(t.orderId),
  })
);

export const orderItemStatusHistory = sqliteTable(
  'order_item_status_history',
  {
    id: text('id').primaryKey(),
    orderItemId: text('order_item_id')
      .notNull()
      .references(() => orderItems.id, { onDelete: 'cascade' }),
    fromStatus: text('from_status'),
    toStatus: text('to_status').notNull(),
    changedAt: integer('changed_at', { mode: 'timestamp' })
      .notNull()
      .defaultNow(),
    changedBy: text('changed_by').references(() => users.id),
  },
  (t) => ({
    orderItemStatusHistoryItemIdx: index(
      'order_item_status_history_item_idx'
    ).on(t.orderItemId),
  })
);

// ---------------------------------------------------------------------------
// Kitchen
// ---------------------------------------------------------------------------

export const kitchenTickets = sqliteTable(
  'kitchen_tickets',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    tableId: text('table_id')
      .notNull()
      .references(() => diningTables.id),
    status: text('status').notNull(),
    targetServeAt: integer('target_serve_at', { mode: 'timestamp' }),
    readyAt: integer('ready_at', { mode: 'timestamp' }),
    servedAt: integer('served_at', { mode: 'timestamp' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    kitchenTicketsTenantIdx: index('kitchen_tickets_tenant_idx').on(t.tenantId),
    kitchenTicketsOrderIdx: index('kitchen_tickets_order_idx').on(t.orderId),
  })
);

export const kitchenTicketItems = sqliteTable(
  'kitchen_ticket_items',
  {
    id: text('id').primaryKey(),
    ticketId: text('ticket_id')
      .notNull()
      .references(() => kitchenTickets.id, { onDelete: 'cascade' }),
    orderItemId: text('order_item_id')
      .notNull()
      .references(() => orderItems.id),
    physicalLabelCode: text('physical_label_code'),
  },
  (t) => ({
    kitchenTicketItemsTicketIdx: index(
      'kitchen_ticket_items_ticket_idx'
    ).on(t.ticketId),
    kitchenTicketItemsItemIdx: index(
      'kitchen_ticket_items_item_idx'
    ).on(t.orderItemId),
  })
);

// ---------------------------------------------------------------------------
// Cash & payment
// ---------------------------------------------------------------------------

export const payments = sqliteTable(
  'payments',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    amountDzd: integer('amount_dzd').notNull(),
    method: text('method').notNull(),
    paidAt: integer('paid_at', { mode: 'timestamp' }).notNull().defaultNow(),
    cashierId: text('cashier_id').references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    paymentsTenantIdx: index('payments_tenant_idx').on(t.tenantId),
    paymentsOrderIdx: index('payments_order_idx').on(t.orderId),
  })
);

export const cashRegisterSessions = sqliteTable(
  'cash_register_sessions',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    openedAt: integer('opened_at', { mode: 'timestamp' })
      .notNull()
      .defaultNow(),
    closedAt: integer('closed_at', { mode: 'timestamp' }),
    openedBy: text('opened_by').references(() => users.id),
    closedBy: text('closed_by').references(() => users.id),
    totalDzd: integer('total_dzd').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    cashRegisterSessionsTenantIdx: index(
      'cash_register_sessions_tenant_idx'
    ).on(t.tenantId),
  })
);

// ---------------------------------------------------------------------------
// Loyalty
// ---------------------------------------------------------------------------

export const loyaltyAccounts = sqliteTable(
  'loyalty_accounts',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    phone: text('phone').notNull(),
    points: integer('points').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    loyaltyAccountsTenantIdx: index('loyalty_accounts_tenant_idx').on(t.tenantId),
  })
);

export const pointsTransactions = sqliteTable(
  'points_transactions',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id')
      .notNull()
      .references(() => loyaltyAccounts.id, { onDelete: 'cascade' }),
    orderId: text('order_id').references(() => orders.id),
    pointsDelta: integer('points_delta').notNull(),
    reason: text('reason').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .defaultNow(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    pointsTransactionsAccountIdx: index(
      'points_transactions_account_idx'
    ).on(t.accountId),
  })
);

export const offers = sqliteTable(
  'offers',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    type: text('type').notNull(),
    valueType: text('value_type').notNull(),
    value: text('value').notNull(),
    conditionsJson: text('conditions_json'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    offersTenantIdx: index('offers_tenant_idx').on(t.tenantId),
  })
);

export const couponRedemptions = sqliteTable(
  'coupon_redemptions',
  {
    id: text('id').primaryKey(),
    offerId: text('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    accountId: text('account_id')
      .notNull()
      .references(() => loyaltyAccounts.id, { onDelete: 'cascade' }),
    orderId: text('order_id').references(() => orders.id),
    redeemedAt: integer('redeemed_at', { mode: 'timestamp' }).notNull().defaultNow(),
    validatedByCashierId: text('validated_by_cashier_id').references(() => users.id),
  },
  (t) => ({
    couponRedemptionsOfferIdx: index('coupon_redemptions_offer_idx').on(t.offerId),
    couponRedemptionsAccountIdx: index(
      'coupon_redemptions_account_idx'
    ).on(t.accountId),
  })
);

// ---------------------------------------------------------------------------
// System
// ---------------------------------------------------------------------------

export const staffCalls = sqliteTable(
  'staff_calls',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    sessionId: text('session_id').references(() => tableSessions.id),
    reason: text('reason').notNull(),
    status: text('status').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .defaultNow(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    staffCallsTenantIdx: index('staff_calls_tenant_idx').on(t.tenantId),
  })
);

export const syncLog = sqliteTable(
  'sync_log',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    syncedAt: integer('synced_at', { mode: 'timestamp' }).notNull().defaultNow(),
    status: text('status').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    syncLogTenantIdx: index('sync_log_tenant_idx').on(t.tenantId),
  })
);

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    userId: text('user_id').references(() => users.id),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    payloadJson: text('payload_json'),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .defaultNow(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    auditLogTenantIdx: index('audit_log_tenant_idx').on(t.tenantId),
  })
);

export const systemHealthEvents = sqliteTable(
  'system_health_events',
  {
    id: text('id').primaryKey(),
    tenantId: tenantId().references(() => tenants.id, {
      onDelete: 'cascade',
    }),
    eventType: text('event_type').notNull(),
    severity: text('severity').notNull(),
    message: text('message').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .defaultNow(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => ({
    systemHealthEventsTenantIdx: index(
      'system_health_events_tenant_idx'
    ).on(t.tenantId),
  })
);

// ---------------------------------------------------------------------------
// Relations
// ---------------------------------------------------------------------------

export const tenantsRelations = relations(tenants, ({ many }) => ({
  licenses: many(licenses),
  users: many(users),
  diningTables: many(diningTables),
  qrCodes: many(qrCodes),
  tableSessions: many(tableSessions),
  menuCategories: many(menuCategories),
  menuItems: many(menuItems),
  orders: many(orders),
  payments: many(payments),
  cashRegisterSessions: many(cashRegisterSessions),
  loyaltyAccounts: many(loyaltyAccounts),
  offers: many(offers),
  staffCalls: many(staffCalls),
  syncLog: many(syncLog),
  auditLog: many(auditLog),
  systemHealthEvents: many(systemHealthEvents),
}));

export const licensesRelations = relations(licenses, ({ one }) => ({
  tenant: one(tenants, {
    fields: [licenses.tenantId],
    references: [tenants.id],
  }),
}));

export const usersRelations = relations(users, ({ one }) => ({
  tenant: one(tenants, {
    fields: [users.tenantId],
    references: [tenants.id],
  }),
}));

export const diningTablesRelations = relations(diningTables, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [diningTables.tenantId],
    references: [tenants.id],
  }),
  qrCode: one(qrCodes, {
    fields: [diningTables.qrCodeId],
    references: [qrCodes.id],
  }),
  tableSessions: many(tableSessions),
  kitchenTickets: many(kitchenTickets),
}));

export const qrCodesRelations = relations(qrCodes, ({ one }) => ({
  tenant: one(tenants, {
    fields: [qrCodes.tenantId],
    references: [tenants.id],
  }),
  table: one(diningTables, {
    fields: [qrCodes.tableId],
    references: [diningTables.id],
  }),
}));

export const tableSessionsRelations = relations(tableSessions, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [tableSessions.tenantId],
    references: [tenants.id],
  }),
  table: one(diningTables, {
    fields: [tableSessions.tableId],
    references: [diningTables.id],
  }),
  participants: many(sessionParticipants),
  carts: many(carts),
  orders: many(orders),
}));

export const sessionParticipantsRelations = relations(
  sessionParticipants,
  ({ one, many }) => ({
    session: one(tableSessions, {
      fields: [sessionParticipants.sessionId],
      references: [tableSessions.id],
    }),
    cartItems: many(cartItems),
    orderItems: many(orderItems),
  })
);

export const menuCategoriesRelations = relations(
  menuCategories,
  ({ one, many }) => ({
    tenant: one(tenants, {
      fields: [menuCategories.tenantId],
      references: [tenants.id],
    }),
    menuItems: many(menuItems),
  })
);

export const menuItemsRelations = relations(menuItems, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [menuItems.tenantId],
    references: [tenants.id],
  }),
  category: one(menuCategories, {
    fields: [menuItems.categoryId],
    references: [menuCategories.id],
  }),
  modifierGroups: many(modifierGroups),
  cartItems: many(cartItems),
  orderItems: many(orderItems),
}));

export const modifierGroupsRelations = relations(
  modifierGroups,
  ({ one, many }) => ({
    tenant: one(tenants, {
      fields: [modifierGroups.tenantId],
      references: [tenants.id],
    }),
    menuItem: one(menuItems, {
      fields: [modifierGroups.menuItemId],
      references: [menuItems.id],
    }),
    options: many(modifierOptions),
  })
);

export const modifierOptionsRelations = relations(modifierOptions, ({ one }) => ({
  group: one(modifierGroups, {
    fields: [modifierOptions.groupId],
    references: [modifierGroups.id],
  }),
}));

export const cartsRelations = relations(carts, ({ one, many }) => ({
  session: one(tableSessions, {
    fields: [carts.sessionId],
    references: [tableSessions.id],
  }),
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one, many }) => ({
  cart: one(carts, {
    fields: [cartItems.cartId],
    references: [carts.id],
  }),
  menuItem: one(menuItems, {
    fields: [cartItems.menuItemId],
    references: [menuItems.id],
  }),
  participant: one(sessionParticipants, {
    fields: [cartItems.participantId],
    references: [sessionParticipants.id],
  }),
  modifiers: many(cartItemModifiers),
}));

export const cartItemModifiersRelations = relations(
  cartItemModifiers,
  ({ one }) => ({
    cartItem: one(cartItems, {
      fields: [cartItemModifiers.cartItemId],
      references: [cartItems.id],
    }),
    modifierOption: one(modifierOptions, {
      fields: [cartItemModifiers.modifierOptionId],
      references: [modifierOptions.id],
    }),
  })
);

export const ordersRelations = relations(orders, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [orders.tenantId],
    references: [tenants.id],
  }),
  session: one(tableSessions, {
    fields: [orders.sessionId],
    references: [tableSessions.id],
  }),
  items: many(orderItems),
  payments: many(payments),
  kitchenTicket: one(kitchenTickets, {
    fields: [orders.id],
    references: [kitchenTickets.orderId],
  }),
}));

export const orderItemsRelations = relations(orderItems, ({ one, many }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  cartItem: one(cartItems, {
    fields: [orderItems.cartItemId],
    references: [cartItems.id],
  }),
  menuItem: one(menuItems, {
    fields: [orderItems.menuItemId],
    references: [menuItems.id],
  }),
  participant: one(sessionParticipants, {
    fields: [orderItems.participantId],
    references: [sessionParticipants.id],
  }),
  statusHistory: many(orderItemStatusHistory),
  kitchenTicketItem: one(kitchenTicketItems, {
    fields: [orderItems.id],
    references: [kitchenTicketItems.orderItemId],
  }),
}));

export const orderItemStatusHistoryRelations = relations(
  orderItemStatusHistory,
  ({ one }) => ({
    orderItem: one(orderItems, {
      fields: [orderItemStatusHistory.orderItemId],
      references: [orderItems.id],
    }),
    changedBy: one(users, {
      fields: [orderItemStatusHistory.changedBy],
      references: [users.id],
    }),
  })
);

export const kitchenTicketsRelations = relations(kitchenTickets, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [kitchenTickets.tenantId],
    references: [tenants.id],
  }),
  order: one(orders, {
    fields: [kitchenTickets.orderId],
    references: [orders.id],
  }),
  table: one(diningTables, {
    fields: [kitchenTickets.tableId],
    references: [diningTables.id],
  }),
  items: many(kitchenTicketItems),
}));

export const kitchenTicketItemsRelations = relations(
  kitchenTicketItems,
  ({ one }) => ({
    ticket: one(kitchenTickets, {
      fields: [kitchenTicketItems.ticketId],
      references: [kitchenTickets.id],
    }),
    orderItem: one(orderItems, {
      fields: [kitchenTicketItems.orderItemId],
      references: [orderItems.id],
    }),
  })
);

export const paymentsRelations = relations(payments, ({ one }) => ({
  tenant: one(tenants, {
    fields: [payments.tenantId],
    references: [tenants.id],
  }),
  order: one(orders, {
    fields: [payments.orderId],
    references: [orders.id],
  }),
  cashier: one(users, {
    fields: [payments.cashierId],
    references: [users.id],
  }),
}));

export const cashRegisterSessionsRelations = relations(
  cashRegisterSessions,
  ({ one }) => ({
    tenant: one(tenants, {
      fields: [cashRegisterSessions.tenantId],
      references: [tenants.id],
    }),
    openedBy: one(users, {
      fields: [cashRegisterSessions.openedBy],
      references: [users.id],
    }),
    closedBy: one(users, {
      fields: [cashRegisterSessions.closedBy],
      references: [users.id],
    }),
  })
);

export const loyaltyAccountsRelations = relations(
  loyaltyAccounts,
  ({ one, many }) => ({
    tenant: one(tenants, {
      fields: [loyaltyAccounts.tenantId],
      references: [tenants.id],
    }),
    pointsTransactions: many(pointsTransactions),
    couponRedemptions: many(couponRedemptions),
  })
);

export const pointsTransactionsRelations = relations(
  pointsTransactions,
  ({ one }) => ({
    account: one(loyaltyAccounts, {
      fields: [pointsTransactions.accountId],
      references: [loyaltyAccounts.id],
    }),
    order: one(orders, {
      fields: [pointsTransactions.orderId],
      references: [orders.id],
    }),
  })
);

export const offersRelations = relations(offers, ({ one, many }) => ({
  tenant: one(tenants, {
    fields: [offers.tenantId],
    references: [tenants.id],
  }),
  couponRedemptions: many(couponRedemptions),
}));

export const couponRedemptionsRelations = relations(
  couponRedemptions,
  ({ one }) => ({
    offer: one(offers, {
      fields: [couponRedemptions.offerId],
      references: [offers.id],
    }),
    account: one(loyaltyAccounts, {
      fields: [couponRedemptions.accountId],
      references: [loyaltyAccounts.id],
    }),
    order: one(orders, {
      fields: [couponRedemptions.orderId],
      references: [orders.id],
    }),
    validatedByCashier: one(users, {
      fields: [couponRedemptions.validatedByCashierId],
      references: [users.id],
    }),
  })
);

export const staffCallsRelations = relations(staffCalls, ({ one }) => ({
  tenant: one(tenants, {
    fields: [staffCalls.tenantId],
    references: [tenants.id],
  }),
  session: one(tableSessions, {
    fields: [staffCalls.sessionId],
    references: [tableSessions.id],
  }),
}));

export const syncLogRelations = relations(syncLog, ({ one }) => ({
  tenant: one(tenants, {
    fields: [syncLog.tenantId],
    references: [tenants.id],
  }),
}));

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  tenant: one(tenants, {
    fields: [auditLog.tenantId],
    references: [tenants.id],
  }),
  user: one(users, {
    fields: [auditLog.userId],
    references: [users.id],
  }),
}));

export const systemHealthEventsRelations = relations(
  systemHealthEvents,
  ({ one }) => ({
    tenant: one(tenants, {
      fields: [systemHealthEvents.tenantId],
      references: [tenants.id],
    }),
  })
);
