import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export * from './schema.auth';

// Dinero en pesos mexicanos (MXN). Fechas: milisegundos; `day` = 'AAAA-MM-DD' (hora de Ciudad de México).
// Las restricciones CHECK son el bloqueo final: si dos canales quieren la última unidad, el segundo lote falla entero.

export const staffRoles = sqliteTable(
  'staff_roles',
  {
    email: text().primaryKey(),
    role: text().notNull(), // admin | mostrador | tecnico | reparto
    createdAt: integer().notNull(),
  },
  (t) => [index('staff_roles_role_idx').on(t.role, t.email)],
);

export const suppliers = sqliteTable('suppliers', {
  id: text().primaryKey(),
  name: text().notNull(),
  kind: text().notNull(), // accesorios | refacciones
  leadDays: integer().notNull(),
});

export const products = sqliteTable(
  'products',
  {
    id: text().primaryKey(),
    sku: text().notNull(),
    name: text().notNull(),
    category: text().notNull(),
    compat: text().notNull().default(''), // modelos compatibles, separados por coma
    price: integer().notNull(),
    avgCost: real().notNull(),
    stockVitrina: integer().notNull().default(0),
    stockBodega: integer().notNull().default(0),
    reserved: integer().notNull().default(0),
    stockMin: integer().notNull().default(0),
    serial: text(),
    supplierId: text().references(() => suppliers.id),
    revision: integer().notNull().default(0),
    createdAt: integer().notNull(),
  },
  (t) => [
    uniqueIndex('products_sku_idx').on(t.sku),
    index('products_supplier_idx').on(t.supplierId),
    uniqueIndex('products_serial_idx').on(t.serial),
    index('products_category_idx').on(t.category, t.name),
    index('products_name_idx').on(t.name),
    check(
      'products_stock_chk',
      sql`${t.stockVitrina} >= 0 and ${t.stockBodega} >= 0 and ${t.reserved} >= 0 and ${t.stockVitrina} + ${t.stockBodega} >= ${t.reserved}`,
    ),
  ],
);

export const parts = sqliteTable(
  'parts',
  {
    id: text().primaryKey(),
    code: text().notNull(),
    name: text().notNull(),
    compat: text().notNull().default(''),
    price: integer().notNull(),
    avgCost: real().notNull(),
    stock: integer().notNull().default(0),
    reserved: integer().notNull().default(0),
    supplierId: text().references(() => suppliers.id),
  },
  (t) => [
    uniqueIndex('parts_code_idx').on(t.code),
    index('parts_supplier_idx').on(t.supplierId),
    check('parts_stock_chk', sql`${t.stock} >= 0 and ${t.reserved} >= 0 and ${t.stock} >= ${t.reserved}`),
  ],
);

export const labor = sqliteTable('labor', {
  id: text().primaryKey(),
  name: text().notNull(),
  fault: text().notNull(), // clave de falla del cotizador
  price: integer().notNull(),
  minutes: integer().notNull(),
}, (t) => [index('labor_fault_idx').on(t.fault)]);

export const purchases = sqliteTable(
  'purchases',
  {
    id: text().primaryKey(),
    supplierId: text().notNull().references(() => suppliers.id),
    productId: text().references(() => products.id),
    partId: text().references(() => parts.id),
    qty: integer().notNull(),
    unitCost: real().notNull(),
    actorId: text().notNull(),
    createdAt: integer().notNull(),
  },
  (t) => [index('purchases_created_idx').on(t.createdAt), index('purchases_product_idx').on(t.productId), index('purchases_part_idx').on(t.partId), index('purchases_supplier_idx').on(t.supplierId)],
);

export const orders = sqliteTable(
  'orders',
  {
    id: text().primaryKey(),
    number: integer().notNull(),
    channel: text().notNull(), // web | whatsapp | mostrador
    kind: text().notNull().default('entrega'), // entrega | servicio
    status: text().notNull(),
    customerUserId: text(),
    customerName: text().notNull(),
    customerEmail: text().notNull().default(''),
    customerPhone: text().notNull().default(''),
    address: text().notNull().default(''),
    zone: text(), // centro | media | periferica
    deliveryDay: text(),
    deliveryWindow: text(), // A | B
    driverId: text(),
    deliveryFee: real().notNull().default(0),
    subtotal: real().notNull(),
    discountPct: real().notNull().default(0),
    discountAmount: real().notNull().default(0),
    discountStatus: text().notNull().default('ninguno'), // ninguno | aprobado | pendiente | rechazado
    total: real().notNull(),
    costTotal: real().notNull().default(0),
    marginFrozen: real().notNull().default(0),
    paymentMethod: text(),
    absentCount: integer().notNull().default(0),
    expiresAt: integer(),
    deliveredAt: integer(),
    revision: integer().notNull().default(0),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (t) => [
    uniqueIndex('orders_number_idx').on(t.number),
    index('orders_status_idx').on(t.status, t.createdAt),
    index('orders_customer_idx').on(t.customerUserId, t.createdAt),
    index('orders_email_idx').on(t.customerEmail, t.createdAt),
    index('orders_route_idx').on(t.driverId, t.deliveryDay, t.deliveryWindow),
    index('orders_slot_idx').on(t.deliveryDay, t.deliveryWindow, t.status),
    index('orders_expiry_idx').on(t.status, t.expiresAt),
    index('orders_channel_idx').on(t.channel, t.createdAt),
    index('orders_discount_idx').on(t.discountStatus, t.createdAt),
    index('orders_delivered_idx').on(t.deliveredAt),
  ],
);

export const orderItems = sqliteTable(
  'order_items',
  {
    id: text().primaryKey(),
    orderId: text().notNull().references(() => orders.id),
    productId: text().notNull().references(() => products.id),
    qty: integer().notNull(),
    unitPrice: real().notNull(),
    unitCost: real().notNull(), // costo promedio del día de la venta
    takenFromStock: integer().notNull().default(0), // 1 = ya descontado del stock físico
  },
  (t) => [index('order_items_order_idx').on(t.orderId), index('order_items_product_idx').on(t.productId)],
);

export const payments = sqliteTable(
  'payments',
  {
    id: text().primaryKey(),
    orderId: text().references(() => orders.id),
    repairId: text(),
    returnId: text(),
    channel: text().notNull(),
    method: text().notNull(), // efectivo | tarjeta | transferencia | nota de crédito
    amount: real().notNull(), // negativo = reembolso / nota de crédito
    actorId: text().notNull(),
    closingId: text(),
    createdAt: integer().notNull(),
  },
  (t) => [
    index('payments_created_idx').on(t.createdAt),
    index('payments_closing_idx').on(t.closingId, t.method),
    index('payments_order_idx').on(t.orderId),
  ],
);

export const repairOrders = sqliteTable(
  'repair_orders',
  {
    id: text().primaryKey(),
    number: integer().notNull(),
    status: text().notNull(),
    customerUserId: text(),
    customerName: text().notNull(),
    customerEmail: text().notNull().default(''),
    customerPhone: text().notNull().default(''),
    model: text().notNull(),
    fault: text().notNull(), // clave de falla
    description: text().notNull().default(''),
    photos: text().notNull().default('[]'),
    estimateMin: integer(),
    estimateMax: integer(),
    diagnosis: text().notNull().default(''),
    quoteTotal: real().notNull().default(0),
    costTotal: real().notNull().default(0),
    originalRepairId: text(),
    warranty: integer().notNull().default(0),
    approvedAt: integer(),
    readyAt: integer(),
    deliveredAt: integer(),
    revision: integer().notNull().default(0),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (t) => [
    uniqueIndex('repair_number_idx').on(t.number),
    index('repair_status_idx').on(t.status, t.createdAt),
    index('repair_customer_idx').on(t.customerUserId, t.createdAt),
    index('repair_email_idx').on(t.customerEmail, t.createdAt),
    index('repair_delivered_idx').on(t.deliveredAt),
  ],
);

export const repairItems = sqliteTable(
  'repair_items',
  {
    id: text().primaryKey(),
    repairId: text().notNull().references(() => repairOrders.id),
    kind: text().notNull(), // refaccion | mano_obra
    refId: text().notNull(),
    name: text().notNull(),
    qty: integer().notNull().default(1),
    unitPrice: real().notNull(),
    unitCost: real().notNull().default(0),
    consumed: integer().notNull().default(0),
  },
  (t) => [index('repair_items_repair_idx').on(t.repairId)],
);

export const returns = sqliteTable(
  'returns',
  {
    id: text().primaryKey(),
    number: integer().notNull(),
    orderId: text().notNull().references(() => orders.id),
    itemId: text().notNull().references(() => orderItems.id),
    qty: integer().notNull(),
    status: text().notNull(),
    reason: text().notNull(),
    unused: integer().notNull().default(0),
    packaging: integer().notNull().default(0),
    customerUserId: text(),
    channel: text().notNull(),
    refundAmount: real(),
    disposition: text(), // stock | proveedor | merma
    creditNote: text(),
    reviewNote: text().notNull().default(''),
    revision: integer().notNull().default(0),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (t) => [
    uniqueIndex('returns_number_idx').on(t.number),
    index('returns_item_idx').on(t.itemId),
    index('returns_status_idx').on(t.status, t.createdAt),
    index('returns_created_idx').on(t.createdAt),
    index('returns_order_idx').on(t.orderId),
    index('returns_customer_idx').on(t.customerUserId, t.createdAt),
  ],
);

export const cashClosings = sqliteTable(
  'cash_closings',
  {
    id: text().primaryKey(),
    day: text().notNull(),
    registered: real().notNull(),
    counted: real().notNull(),
    difference: real().notNull(),
    reason: text().notNull().default(''),
    actorId: text().notNull(),
    createdAt: integer().notNull(),
  },
  (t) => [index('closings_day_idx').on(t.day), index('closings_created_idx').on(t.createdAt)],
);

// Propuestas: transferencias bodega→vitrina y ajustes de cierre. Se aplican o se rechazan; nunca se editan cobros.
export const proposals = sqliteTable(
  'proposals',
  {
    id: text().primaryKey(),
    type: text().notNull(), // transferencia | ajuste_cierre
    entity: text().notNull(),
    entityId: text().notNull(),
    qty: integer(),
    amount: real(),
    note: text().notNull().default(''),
    status: text().notNull(), // pendiente | aplicada | rechazada
    proposedBy: text().notNull(),
    reviewedBy: text(),
    reviewNote: text().notNull().default(''),
    createdAt: integer().notNull(),
    updatedAt: integer().notNull(),
  },
  (t) => [index('proposals_status_idx').on(t.status, t.type, t.createdAt)],
);

export const commands = sqliteTable(
  'commands',
  {
    id: text().primaryKey(),
    type: text().notNull(),
    entity: text().notNull(),
    entityId: text(),
    actor: text().notNull(),
    at: integer().notNull(),
    expectedRevision: integer(),
    data: text().notNull(),
    dataHash: text().notNull(),
    status: text().notNull(), // aplicado | rechazado
    result: text().notNull(),
  },
  (t) => [index('commands_at_idx').on(t.at), index('commands_entity_idx').on(t.entity, t.entityId, t.at)],
);

export const events = sqliteTable(
  'events',
  {
    id: text().primaryKey(),
    commandId: text().notNull().references(() => commands.id),
    entity: text().notNull(),
    entityId: text().notNull(),
    fromState: text().notNull().default(''),
    toState: text().notNull().default(''),
    effect: text().notNull(),
    reason: text().notNull().default(''),
    at: integer().notNull(),
  },
  (t) => [index('events_at_idx').on(t.at), index('events_command_idx').on(t.commandId)],
);
