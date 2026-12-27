import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { orderItems, orders, payments, products, returns } from '@/db/schema';
import { DomainError, RETURN_DAYS, id, money, nextRev, r2, runCommand, type Ev, type Outcome } from './core';

export async function requestReturn(p: { commandId: string; orderId: string; itemId: string; qty: number; reason: string; unused: boolean; packaging: boolean; userId: string; email: string }): Promise<Outcome> {
  const rid = `dev-${p.commandId}`;
  return runCommand({ id: p.commandId, type: 'solicitar_devolucion', entity: 'devolucion', entityId: rid, actor: p.userId, data: { ...p, commandId: undefined } }, async () => {
    const now = Date.now();
    const [o] = await db.select().from(orders).where(eq(orders.id, p.orderId)).limit(1);
    if (!o || !(o.customerUserId === p.userId || (o.customerEmail && o.customerEmail === p.email.toLowerCase()))) throw new DomainError('No encontramos ese pedido en tu cuenta.', 'forbidden');
    if (!['Entregado', 'Retirado'].includes(o.status) || !o.deliveredAt) throw new DomainError('Solo se devuelve un pedido ya entregado o retirado.');
    if (now - o.deliveredAt > RETURN_DAYS * 86_400_000) throw new DomainError(`Pasaron más de ${RETURN_DAYS} días desde la entrega: ya no se acepta la devolución.`);
    if (!p.unused || !p.packaging) throw new DomainError('Aceptamos devoluciones de productos sin uso y con su empaque. Marcá ambas casillas si es así.');
    if (!p.reason.trim()) throw new DomainError('Contanos el motivo de la devolución.');
    const [it] = await db.select().from(orderItems).where(and(eq(orderItems.id, p.itemId), eq(orderItems.orderId, o.id))).limit(1);
    if (!it) throw new DomainError('Ese producto no es de este pedido.');
    const [done] = await db.select({ n: sql<number>`coalesce(sum(qty),0)` }).from(returns).where(and(eq(returns.itemId, it.id), sql`status not in ('Rechazada')`));
    if (p.qty < 1 || p.qty + (done?.n ?? 0) > it.qty) throw new DomainError('La cantidad supera lo que compraste.');
    const itemId = it.id, bought = it.qty, asked = p.qty; // valores fijos dentro de la subconsulta
    return {
      stmts: [db.insert(returns).values({
        id: rid, // Se vuelve a contar dentro de la escritura: dos solicitudes a la vez no devuelven dos veces la misma unidad.
        number: sql`CASE WHEN (SELECT COALESCE(SUM(qty), 0) FROM returns WHERE item_id = ${itemId} AND status <> 'Rechazada') + ${asked} <= ${bought} THEN (SELECT COALESCE(MAX(number), 3000) + 1 FROM returns) ELSE NULL END` as unknown as number, orderId: o.id, itemId: it.id, qty: p.qty, status: 'Solicitada', reason: p.reason.trim(),
        unused: 1, packaging: 1, customerUserId: p.userId, channel: o.channel, createdAt: now, updatedAt: now,
      })],
      message: 'Pedimos la devolución. El mostrador la revisa y te avisamos.', events: [{ entity: 'devolucion', entityId: rid, to: 'Solicitada', effect: `Devolución del pedido #${o.number}` }],
    };
  });
}

export type ReturnAction = 'revisar' | 'aceptar' | 'rechazar' | 'cambio';
export async function reviewReturn(p: { commandId: string; returnId: string; action: ReturnAction; expectedRevision: number; actorId: string; role: string; disposition?: string; note?: string; method?: string }): Promise<Outcome> {
  return runCommand({ id: p.commandId, type: `devolucion_${p.action}`, entity: 'devolucion', entityId: p.returnId, actor: p.actorId, expectedRevision: p.expectedRevision, data: { a: p.action, d: p.disposition ?? '', n: p.note ?? '', m: p.method ?? '' } }, async () => {
    const now = Date.now();
    if (!['mostrador', 'admin'].includes(p.role)) throw new DomainError('Esta acción no corresponde a tu rol.', 'forbidden');
    const [r] = await db.select().from(returns).where(eq(returns.id, p.returnId)).limit(1);
    if (!r) throw new DomainError('No encontramos esa devolución.');
    const [it] = await db.select().from(orderItems).where(eq(orderItems.id, r.itemId)).limit(1);
    const from = r.status;
    const must = (...ss: string[]) => { if (!ss.includes(from)) throw new DomainError(`La devolución está en «${from}»: no se puede hacer esto ahora.`); };
    const set = (to: string, extra: Record<string, unknown> = {}) => db.update(returns).set({ status: to, revision: nextRev(p.expectedRevision), updatedAt: now, ...extra }).where(eq(returns.id, r.id));
    const ev = (to: string, effect: string, reason = ''): Ev[] => [{ entity: 'devolucion', entityId: r.id, from, to, effect, reason }];
    switch (p.action) {
      case 'revisar': must('Solicitada'); return { stmts: [set('En revisión')], message: 'En revisión.', events: ev('En revisión', 'Revisión iniciada') };
      case 'rechazar': must('Solicitada', 'En revisión'); return { stmts: [set('Rechazada', { reviewNote: p.note ?? '' })], message: 'Devolución rechazada.', events: ev('Rechazada', 'Sin reembolso', p.note ?? '') };
      case 'aceptar': {
        must('En revisión');
        if (!['stock', 'proveedor', 'merma'].includes(p.disposition ?? '')) throw new DomainError('Elegí a dónde va la pieza: stock, proveedor o merma.');
        const refund = r2(it.unitPrice * r.qty); // precio cobrado: nunca incluye el costo de entrega
        const nc = `NC-${r.number}`;
        return { stmts: [set('Aceptada', { refundAmount: refund, disposition: p.disposition, creditNote: nc, reviewNote: p.note ?? '' })], message: `Aceptada. Nota de crédito ${nc} por ${money(refund)} (sin costo de entrega).`, events: ev('Aceptada', `Nota de crédito ${nc} por ${money(refund)}; pieza a ${p.disposition}`, p.note ?? '') };
      }
      case 'cambio': {
        must('Aceptada');
        const method = ['nota de crédito', 'efectivo', 'transferencia'].includes(p.method ?? '') ? p.method! : 'nota de crédito';
        const stmts = [set('Cambio realizado'), db.insert(payments).values({ id: id('pay'), orderId: r.orderId, returnId: r.id, channel: r.channel, method, amount: -(r.refundAmount ?? 0), actorId: p.actorId, createdAt: now })];
        if (r.disposition === 'stock') stmts.push(db.update(products).set({ stockBodega: sql`stock_bodega + ${r.qty}` }).where(eq(products.id, it.productId)) as never);
        return { stmts, message: `Cambio realizado: ${money(r.refundAmount)} por ${method}${r.disposition === 'stock' ? '; la unidad volvió a bodega' : ''}.`, events: ev('Cambio realizado', `Devuelto ${money(r.refundAmount)} (${method}); pieza a ${r.disposition}`) };
      }
    }
  });
}
