import type { BatchItem } from 'drizzle-orm/batch';
import { and, eq, inArray, lt, sql, gte } from 'drizzle-orm';

import { db } from '@/db';
import { orderItems, orders, payments, products, proposals, staffRoles, users } from '@/db/schema';
import {
  DomainError, FREE_SHIPPING_FROM, MAX_DISCOUNT_PCT, PENDING_HOURS, WINDOWS, ZONES, dayOf, id, money, nextRev, r2, runCommand,
  type Handled, type Outcome, type ZoneKey, type WindowKey, type Ev,
} from './core';

const ACTIVE = ['Pendiente de confirmación', 'Confirmado', 'Preparado', 'En reparto'];
const ACTIVE_SQL = ACTIVE.map((s) => `'${s}'`).join(',');

// ---------- Sentencias de stock (relativas: nunca leer-y-escribir). Los CHECK de la tabla son el bloqueo final. ----------
export const reserveP = (pid: string, n: number) => db.update(products).set({ reserved: sql`reserved + ${n}` }).where(eq(products.id, pid));
export const releaseP = (pid: string, n: number) => db.update(products).set({ reserved: sql`reserved - ${n}` }).where(eq(products.id, pid));
export const takeP = (pid: string, n: number, release: boolean) =>
  db
    .update(products)
    .set({
      stockVitrina: sql`stock_vitrina - MIN(stock_vitrina, ${n})`,
      stockBodega: sql`stock_bodega - (${n} - MIN(stock_vitrina, ${n}))`,
      ...(release ? { reserved: sql`reserved - ${n}` } : {}),
    })
    .where(eq(products.id, pid));

// ---------- Cupos de reparto: 8 entregas, o 1 servicio + 4 entregas por día y ventana ----------
export async function slotLoad(day: string, w: string) {
  const rows = await db
    .select({ kind: orders.kind, n: sql<number>`count(*)` })
    .from(orders)
    .where(and(eq(orders.deliveryDay, day), eq(orders.deliveryWindow, w), sql`${orders.status} in (${sql.raw(ACTIVE_SQL)})`))
    .groupBy(orders.kind);
  const entregas = rows.find((r) => r.kind === 'entrega')?.n ?? 0;
  const servicios = rows.find((r) => r.kind === 'servicio')?.n ?? 0;
  return { entregas, servicios };
}
export const slotFits = (l: { entregas: number; servicios: number }, kind: 'entrega' | 'servicio') =>
  kind === 'servicio' ? l.servicios === 0 && l.entregas <= 4 : l.entregas < (l.servicios ? 4 : 8);

export function nextDays(from: number, count: number, skipFirst = true): string[] {
  const out: string[] = [];
  for (let i = skipFirst ? 1 : 0; out.length < count; i++) {
    const d = dayOf(from + i * 86_400_000);
    if (new Date(d + 'T12:00:00Z').getUTCDay() !== 0) out.push(d);
  }
  return out;
}

/** Días y ventanas con cupo, en una sola lectura. */
export async function slotsOpen(now = Date.now()) {
  const days = nextDays(now, 6);
  const rows = await db
    .select({ day: orders.deliveryDay, w: orders.deliveryWindow, kind: orders.kind, n: sql<number>`count(*)` })
    .from(orders)
    .where(and(gte(orders.deliveryDay, days[0]), sql`${orders.status} in (${sql.raw(ACTIVE_SQL)})`))
    .groupBy(orders.deliveryDay, orders.deliveryWindow, orders.kind);
  return days.map((day) => ({
    day,
    A: slotFits({ entregas: rows.find((r) => r.day === day && r.w === 'A' && r.kind === 'entrega')?.n ?? 0, servicios: rows.find((r) => r.day === day && r.w === 'A' && r.kind === 'servicio')?.n ?? 0 }, 'entrega'),
    B: slotFits({ entregas: rows.find((r) => r.day === day && r.w === 'B' && r.kind === 'entrega')?.n ?? 0, servicios: rows.find((r) => r.day === day && r.w === 'B' && r.kind === 'servicio')?.n ?? 0 }, 'entrega'),
  }));
}

// ---------- Vencimiento de pedidos web sin confirmar (24 h) ----------
export async function sweepExpired(): Promise<number> {
  const now = Date.now();
  const due = await db
    .select({ id: orders.id, revision: orders.revision })
    .from(orders)
    .where(and(eq(orders.status, 'Pendiente de confirmación'), lt(orders.expiresAt, now)))
    .limit(50);
  let n = 0;
  for (const o of due) {
    const res = await runCommand(
      { id: `venc-${o.id}-${o.revision}-${Math.floor(now / 3_600_000)}`, type: 'vencer_pedido', entity: 'pedido', entityId: o.id, actor: 'sistema', expectedRevision: o.revision, data: { id: o.id } },
      async () => {
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
        return {
          stmts: [
            db.update(orders).set({ status: 'Vencido', revision: nextRev(o.revision), updatedAt: now }).where(eq(orders.id, o.id)),
            ...items.map((i) => releaseP(i.productId, i.qty)),
          ],
          message: 'Pedido vencido: pasaron 24 h sin confirmar.',
          events: [{ entity: 'pedido', entityId: o.id, from: 'Pendiente de confirmación', to: 'Vencido', effect: `Se liberó la reserva de ${items.length} producto(s)`, reason: 'Sin confirmar en 24 h' }],
        };
      },
    );
    if (res.ok) n++;
  }
  if (n) console.log('expired orders', n);
  return n;
}

// ---------- Crear pedido / venta ----------
export type NewOrder = {
  commandId: string;
  channel: 'web' | 'whatsapp' | 'mostrador';
  items: { productId: string; qty: number }[];
  name: string; email: string; phone: string; address: string;
  zone?: string | null; day?: string | null; window?: string | null;
  discountPct?: number; method?: string; userId?: string | null; actorId: string;
};

export async function createOrder(inp: NewOrder): Promise<Outcome> {
  await sweepExpired();
  const orderId = `ped-${inp.commandId}`;
  return runCommand(
    { id: inp.commandId, type: inp.channel === 'mostrador' ? 'vender_mostrador' : 'crear_pedido', entity: 'pedido', entityId: orderId, actor: inp.actorId, data: { ...inp, commandId: undefined } },
    async () => {
      const now = Date.now();
      const merged = new Map<string, number>();
      for (const i of inp.items) merged.set(i.productId, (merged.get(i.productId) ?? 0) + Math.floor(i.qty));
      if (!merged.size || [...merged.values()].some((q) => q < 1 || q > 50)) throw new DomainError('Agregá al menos un producto con cantidad válida.');
      if (!inp.name.trim()) throw new DomainError('Contanos tu nombre para el pedido.');
      const prods = await db.select().from(products).where(inArray(products.id, [...merged.keys()]));
      if (prods.length !== merged.size) throw new DomainError('Uno de los productos ya no existe. Actualizá el carrito.');
      const immediate = inp.channel === 'mostrador';
      const pct = Math.max(0, Math.min(100, Number(inp.discountPct) || 0));
      if (pct > 0 && inp.channel === 'web') throw new DomainError('Los descuentos solo los aplica el equipo.', 'forbidden');
      const pendingDiscount = pct > MAX_DISCOUNT_PCT;
      for (const p of prods) {
        const q = merged.get(p.id)!;
        const avail = p.stockVitrina + p.stockBodega - p.reserved;
        if (avail < q) {
          throw new DomainError(
            p.reserved > 0 && p.stockVitrina + p.stockBodega >= q
              ? `Esa unidad la acaban de reservar (${p.name}), mirá la bodega o elegí otra.`
              : `No queda stock suficiente de ${p.name}.`,
            'conflict',
          );
        }
        if (immediate && !pendingDiscount && p.stockVitrina < q) {
          throw new DomainError(`${p.name} no está en vitrina (hay ${p.stockBodega} en bodega). Proponé la transferencia desde bodega.`, 'conflict', { transfer: { productId: p.id, qty: q - p.stockVitrina, name: p.name } });
        }
      }
      const subtotal = r2(prods.reduce((s, p) => s + p.price * merged.get(p.id)!, 0));
      const discountAmount = r2((subtotal * pct) / 100);
      const base = r2(subtotal - discountAmount);
      const cost = r2(prods.reduce((s, p) => s + p.avgCost * merged.get(p.id)!, 0));
      let zone: ZoneKey | null = null;
      let fee = 0;
      if (inp.zone) {
        if (!(inp.zone in ZONES)) throw new DomainError('Elegí una zona de entrega.');
        zone = inp.zone as ZoneKey;
        if (!inp.address.trim() || !inp.phone.trim()) throw new DomainError('Completá la dirección y el celular para la entrega.');
        if (!inp.day || !(inp.window && inp.window in WINDOWS)) throw new DomainError('Elegí el día y la ventana de entrega.');
        if (inp.day <= dayOf(now) || new Date(inp.day + 'T12:00:00Z').getUTCDay() === 0) throw new DomainError('Elegí un día de entrega a partir de mañana, de lunes a sábado.');
        if (!slotFits(await slotLoad(inp.day, inp.window), 'entrega')) throw new DomainError('Esa ventana se llenó. Elegí otra.', 'conflict');
        fee = subtotal >= FREE_SHIPPING_FROM ? 0 : ZONES[zone].fee;
      } else if (inp.channel === 'web') {
        throw new DomainError('Elegí la zona y la ventana de entrega.');
      }
      const total = r2(base + fee);
      let status = 'Pendiente de confirmación';
      if (inp.channel === 'whatsapp' && !pendingDiscount) status = 'Confirmado';
      const sellNow = immediate && !pendingDiscount;
      if (sellNow) status = 'Retirado';
      const events: Ev[] = [{ entity: 'pedido', entityId: orderId, to: status, effect: sellNow ? `Venta de mostrador por ${money(total)}, stock descontado` : `Pedido creado, ${merged.size} producto(s) reservados`, reason: pendingDiscount ? `Descuento de ${pct}%: pendiente de autorización` : '' }];
      const stmts = [
        db.insert(orders).values({
          id: orderId, number: sql`(SELECT COALESCE(MAX(number), 1000) + 1 FROM orders)` as unknown as number,
          channel: inp.channel, kind: 'entrega', status, customerUserId: inp.userId ?? null, customerName: inp.name.trim(), customerEmail: inp.email.trim().toLowerCase(),
          customerPhone: inp.phone.trim(), address: inp.address.trim(), zone, deliveryDay: zone ? inp.day : null, deliveryWindow: zone ? inp.window : null,
          deliveryFee: fee, subtotal, discountPct: pct, discountAmount, discountStatus: pct === 0 ? 'ninguno' : pendingDiscount ? 'pendiente' : 'aprobado',
          total, costTotal: cost, marginFrozen: r2(base - cost), paymentMethod: sellNow ? inp.method ?? 'efectivo' : null,
          expiresAt: status === 'Pendiente de confirmación' ? now + PENDING_HOURS * 3_600_000 : null, deliveredAt: sellNow ? now : null,
          createdAt: now, updatedAt: now,
        }),
        db.insert(orderItems).values(prods.map((p) => ({ id: id('it'), orderId, productId: p.id, qty: merged.get(p.id)!, unitPrice: p.price - (p.price * pct) / 100, unitCost: p.avgCost, takenFromStock: sellNow ? 1 : 0 }))),
        ...prods.map((p) => (sellNow ? takeP(p.id, merged.get(p.id)!, false) : reserveP(p.id, merged.get(p.id)!))),
        ...(sellNow ? [db.insert(payments).values({ id: id('pay'), orderId, channel: 'mostrador', method: inp.method ?? 'efectivo', amount: total, actorId: inp.actorId, createdAt: now })] : []),
      ];
      return { stmts, message: sellNow ? `Cobrado ${money(total)}.` : pendingDiscount ? 'Quedó pendiente de autorización del descuento.' : 'Pedido creado.', result: { orderId }, events } as Handled;
    },
  ).then(async (r) => {
    if (r.ok && r.result?.orderId) {
      const [o] = await db.select({ number: orders.number, status: orders.status, total: orders.total }).from(orders).where(eq(orders.id, String(r.result.orderId))).limit(1);
      if (o) return { ...r, result: { ...r.result, ...o } };
    }
    return r;
  });
}

// ---------- Transiciones de un pedido ----------
export type OrderAction = 'confirmar' | 'preparar' | 'despachar' | 'entregar' | 'retirar' | 'cobrar' | 'cancelar' | 'ausente';

export async function transitionOrder(p: {
  commandId: string; orderId: string; action: OrderAction; expectedRevision: number; actorId: string; role: string; method?: string;
}): Promise<Outcome> {
  if (p.action === 'confirmar' || p.action === 'cobrar' || p.action === 'cancelar') await sweepExpired();
  return runCommand(
    { id: p.commandId, type: `pedido_${p.action}`, entity: 'pedido', entityId: p.orderId, actor: p.actorId, expectedRevision: p.expectedRevision, data: { action: p.action, method: p.method ?? null } },
    async () => {
      const now = Date.now();
      const [o] = await db.select().from(orders).where(eq(orders.id, p.orderId)).limit(1);
      if (!o) throw new DomainError('No encontramos ese pedido.');
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
      const isDriver = p.role === 'reparto' || p.role === 'admin';
      const isCounter = p.role === 'mostrador' || p.role === 'admin';
      const need = (ok: boolean) => { if (!ok) throw new DomainError('Esta acción no corresponde a tu rol.', 'forbidden'); };
      const from = o.status;
      const must = (...ss: string[]) => { if (!ss.includes(from)) throw new DomainError(`El pedido está en «${from}»: no se puede hacer esto ahora.`); };
      const method = ['efectivo', 'tarjeta', 'transferencia'].includes(p.method ?? '') ? p.method! : 'efectivo';
      const set = (to: string, extra: Record<string, unknown> = {}) =>
        db.update(orders).set({ status: to, revision: nextRev(p.expectedRevision), updatedAt: now, ...extra }).where(eq(orders.id, o.id));
      // El costo que cuenta para el margen es el promedio del día en que se cobra, no el del día del pedido.
      const orderId = o.id; // valor fijo (no columna) dentro de las subconsultas
      const freezeCost = () => [
        db.update(orderItems).set({ unitCost: sql`(select avg_cost from products where products.id = order_items.product_id)` }).where(eq(orderItems.orderId, o.id)),
        db.update(orders).set({
          costTotal: sql`(select round(sum(unit_cost * qty), 2) from order_items where order_id = ${orderId})`,
          marginFrozen: sql`round(total - delivery_fee - (select sum(unit_cost * qty) from order_items where order_id = ${orderId}), 2)`,
        }).where(eq(orders.id, o.id)),
      ];
      const takeAll = () => [...freezeCost(), ...items.map((i) => takeP(i.productId, i.qty, true))];
      const markTaken = () => db.update(orderItems).set({ takenFromStock: 1 }).where(eq(orderItems.orderId, o.id));
      const pay = () => db.insert(payments).values({ id: id('pay'), orderId: o.id, channel: o.channel, method, amount: o.total, actorId: p.actorId, createdAt: now });
      const ev = (to: string, effect: string, reason = ''): Ev[] => [{ entity: 'pedido', entityId: o.id, from, to, effect, reason }];
      switch (p.action) {
        case 'confirmar':
          need(isCounter); must('Pendiente de confirmación');
          if (o.expiresAt && o.expiresAt < now) throw new DomainError('El pedido venció: pasaron 24 h sin confirmar.');
          if (o.discountStatus === 'pendiente') throw new DomainError('El descuento todavía espera autorización de administración.');
          return { stmts: [set('Confirmado', { expiresAt: null })], message: `Pedido #${o.number} confirmado.`, events: ev('Confirmado', 'Reserva confirmada') };
        case 'preparar': {
          need(isCounter); must('Confirmado');
          let driver: string | null = null;
          if (o.zone) {
            const [d] = await db.select({ id: users.id }).from(users).innerJoin(staffRoles, eq(staffRoles.email, users.email)).where(eq(staffRoles.role, 'reparto')).limit(1);
            driver = d?.id ?? null;
          }
          return { stmts: [set('Preparado', { driverId: driver })], message: `Pedido #${o.number} preparado.`, events: ev('Preparado', driver ? 'Asignado a la ruta de reparto' : 'Listo para retirar') };
        }
        case 'despachar':
          need(isDriver); must('Preparado');
          if (!o.zone) throw new DomainError('Este pedido es de retiro en mostrador.');
          if (p.role === 'reparto' && o.driverId !== p.actorId) throw new DomainError('Ese pedido no está en tu ruta.', 'forbidden');
          return { stmts: [set('En reparto')], message: `Pedido #${o.number} en reparto.`, events: ev('En reparto', 'Salió con el repartidor') };
        case 'entregar':
          need(isDriver); must('En reparto');
          if (p.role === 'reparto' && o.driverId !== p.actorId) throw new DomainError('Ese pedido no está en tu ruta.', 'forbidden');
          return { stmts: [set('Entregado', { deliveredAt: now, paymentMethod: method }), ...takeAll(), markTaken(), pay()], message: `Pedido #${o.number} entregado y cobrado.`, events: ev('Entregado', `Cobro ${money(o.total)} (${method}); stock descontado`) };
        case 'retirar':
          need(isCounter); must('Confirmado', 'Preparado');
          if (o.zone) throw new DomainError('Este pedido es para entrega a domicilio.');
          return { stmts: [set('Retirado', { deliveredAt: now, paymentMethod: method }), ...takeAll(), markTaken(), pay()], message: `Pedido #${o.number} retirado y cobrado.`, events: ev('Retirado', `Cobro ${money(o.total)} (${method}); stock descontado`) };
        case 'cobrar':
          need(isCounter); must('Pendiente de confirmación');
          if (o.channel !== 'mostrador') throw new DomainError('Los pedidos web se confirman, no se cobran en el momento.');
          if (o.discountStatus === 'pendiente') throw new DomainError('El descuento todavía espera autorización de administración.');
          if (o.discountStatus === 'rechazado') throw new DomainError('Administración rechazó el descuento.');
          return { stmts: [set('Retirado', { deliveredAt: now, paymentMethod: method, expiresAt: null }), ...takeAll(), markTaken(), pay()], message: `Cobrado ${money(o.total)}.`, events: ev('Retirado', `Cobro ${money(o.total)} (${method}); stock descontado`) };
        case 'cancelar':
          need(isCounter); must('Pendiente de confirmación', 'Confirmado', 'Preparado');
          return { stmts: [set('Cancelado'), ...items.map((i) => releaseP(i.productId, i.qty))], message: `Pedido #${o.number} cancelado, reserva liberada.`, events: ev('Cancelado', 'Reserva liberada', 'Cancelado por el equipo') };
        case 'ausente': {
          need(isDriver); must('En reparto');
          if (p.role === 'reparto' && o.driverId !== p.actorId) throw new DomainError('Ese pedido no está en tu ruta.', 'forbidden');
          let day = '', w = '';
          for (const d of nextDays(now, 10)) {
            for (const k of ['A', 'B'] as WindowKey[]) {
              if (!day && slotFits(await slotLoad(d, k), 'entrega')) { day = d; w = k; }
            }
          }
          if (!day) throw new DomainError('No hay cupo en los próximos días.');
          return { stmts: [set('Confirmado', { deliveryDay: day, deliveryWindow: w, absentCount: o.absentCount + 1 })], message: `Ausente: reprogramado al ${day}, ventana ${WINDOWS[w as WindowKey]}.`, events: ev('Confirmado', `Reprogramado al ${day} ${WINDOWS[w as WindowKey]}`, 'Cliente ausente') };
        }
      }
    },
  );
}

export async function authorizeDiscount(p: { commandId: string; orderId: string; expectedRevision: number; actorId: string; approve: boolean }): Promise<Outcome> {
  return runCommand(
    { id: p.commandId, type: p.approve ? 'autorizar_descuento' : 'rechazar_descuento', entity: 'pedido', entityId: p.orderId, actor: p.actorId, expectedRevision: p.expectedRevision, data: { approve: p.approve } },
    async () => {
      const now = Date.now();
      const [o] = await db.select().from(orders).where(eq(orders.id, p.orderId)).limit(1);
      if (!o || o.discountStatus !== 'pendiente') throw new DomainError('Ese descuento ya no está pendiente.');
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, o.id));
      const upd = (set: Record<string, unknown>) => db.update(orders).set({ revision: nextRev(p.expectedRevision), updatedAt: now, ...set }).where(eq(orders.id, o.id));
      if (p.approve)
        return { stmts: [upd({ discountStatus: 'aprobado' })], message: `Descuento de ${o.discountPct}% autorizado.`, events: [{ entity: 'pedido', entityId: o.id, from: o.status, to: o.status, effect: `Descuento ${o.discountPct}% autorizado`, reason: 'Administración' }] };
      return {
        stmts: [upd({ discountStatus: 'rechazado', status: 'Cancelado' }), ...items.map((i) => releaseP(i.productId, i.qty))],
        message: 'Descuento rechazado; el pedido se canceló y se liberó la reserva.',
        events: [{ entity: 'pedido', entityId: o.id, from: o.status, to: 'Cancelado', effect: 'Descuento rechazado, reserva liberada' }],
      };
    },
  );
}

// ---------- Transferencia bodega → vitrina (propuesta) ----------
export async function proposeTransfer(p: { commandId: string; productId: string; qty: number; actorId: string }): Promise<Outcome> {
  const pid = `prop-${p.commandId}`;
  return runCommand({ id: p.commandId, type: 'proponer_transferencia', entity: 'propuesta', entityId: pid, actor: p.actorId, data: { productId: p.productId, qty: p.qty } }, async () => {
    const now = Date.now();
    const [pr] = await db.select().from(products).where(eq(products.id, p.productId)).limit(1);
    if (!pr) throw new DomainError('Producto no encontrado.');
    if (p.qty < 1 || p.qty > pr.stockBodega) throw new DomainError(`En bodega hay ${pr.stockBodega} de ${pr.name}.`);
    return {
      stmts: [db.insert(proposals).values({ id: pid, type: 'transferencia', entity: 'producto', entityId: pr.id, qty: p.qty, note: `Pasar ${p.qty} de bodega a vitrina`, status: 'pendiente', proposedBy: p.actorId, createdAt: now, updatedAt: now })],
      message: `Propuesta creada: pasar ${p.qty} de ${pr.name} de bodega a vitrina.`, result: { proposalId: pid },
      events: [{ entity: 'propuesta', entityId: pid, to: 'pendiente', effect: `Transferir ${p.qty} × ${pr.name}` }],
    };
  });
}

export async function resolveProposal(p: { commandId: string; proposalId: string; apply: boolean; note?: string; actorId: string }): Promise<Outcome> {
  return runCommand({ id: p.commandId, type: p.apply ? 'aplicar_propuesta' : 'rechazar_propuesta', entity: 'propuesta', entityId: p.proposalId, actor: p.actorId, data: { apply: p.apply, note: p.note ?? '' } }, async () => {
    const now = Date.now();
    const [pr] = await db.select().from(proposals).where(eq(proposals.id, p.proposalId)).limit(1);
    if (!pr || pr.status !== 'pendiente') throw new DomainError('Esa propuesta ya fue resuelta.');
    if (pr.proposedBy === p.actorId && p.apply) throw new DomainError('Otra persona tiene que revisar la propuesta.', 'forbidden');
    const set = db.update(proposals).set({ status: sql`CASE WHEN status = 'pendiente' THEN ${p.apply ? 'aplicada' : 'rechazada'} ELSE NULL END`, reviewedBy: p.actorId, reviewNote: p.note ?? '', updatedAt: now }).where(eq(proposals.id, pr.id));
    const stmts: BatchItem<'sqlite'>[] = [set];
    if (p.apply && pr.type === 'transferencia')
      stmts.push(db.update(products).set({ stockBodega: sql`stock_bodega - ${pr.qty}`, stockVitrina: sql`stock_vitrina + ${pr.qty}` }).where(eq(products.id, pr.entityId)));
    return { stmts, message: p.apply ? 'Propuesta aplicada.' : 'Propuesta rechazada.', events: [{ entity: 'propuesta', entityId: pr.id, from: 'pendiente', to: p.apply ? 'aplicada' : 'rechazada', effect: p.apply && pr.type === 'transferencia' ? `Transferidas ${pr.qty} unidades a vitrina` : 'Sin cambios de stock', reason: p.note ?? '' }] };
  });
}
