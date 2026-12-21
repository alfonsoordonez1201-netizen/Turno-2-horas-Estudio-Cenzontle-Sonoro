import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';

import { db } from '@/db';
import { orderItems, orders, products, repairOrders, returns } from '@/db/schema';
import { dayOf, r2 } from './core';

export type SaleRow = { tipo: string; numero: number; fecha: string; canal: string; venta: number; entrega: number; costo: number; margen: number };

/** Ventas cerradas del período: una fila por pedido y por reparación entregada. Margen = costo congelado el día de la venta. */
export async function salesRows(days: number): Promise<SaleRow[]> {
  const since = Date.now() - days * 86_400_000;
  const [os, rs] = await Promise.all([
    db.select().from(orders).where(and(inArray(orders.status, ['Entregado', 'Retirado']), gte(orders.deliveredAt, since))).orderBy(desc(orders.deliveredAt)).limit(5000),
    db.select().from(repairOrders).where(and(eq(repairOrders.status, 'Entregado'), gte(repairOrders.deliveredAt, since))).orderBy(desc(repairOrders.deliveredAt)).limit(5000),
  ]);
  return [
    ...os.map((o) => ({ tipo: 'Pedido', numero: o.number, fecha: dayOf(o.deliveredAt!), canal: o.channel, venta: r2(o.total - o.deliveryFee), entrega: o.deliveryFee, costo: o.costTotal, margen: o.marginFrozen })),
    ...rs.map((r) => ({ tipo: 'Reparación', numero: r.number, fecha: dayOf(r.deliveredAt!), canal: 'taller', venta: r.quoteTotal, entrega: 0, costo: r.costTotal, margen: r2(r.quoteTotal - r.costTotal) })),
  ].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

export type RotRow = { sku: string; producto: string; vendidas: number; stock: number; rotacion: number | null };
export async function rotationRows(days: number): Promise<RotRow[]> {
  const since = Date.now() - days * 86_400_000;
  const rows = await db
    .select({ sku: products.sku, name: products.name, units: sql<number>`sum(${orderItems.qty})`, stock: sql<number>`${products.stockVitrina} + ${products.stockBodega}` })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(products, eq(products.id, orderItems.productId))
    .where(and(inArray(orders.status, ['Entregado', 'Retirado']), gte(orders.deliveredAt, since)))
    .groupBy(products.id)
    .orderBy(desc(sql`sum(${orderItems.qty})`))
    .limit(500);
  return rows.map((r) => ({ sku: r.sku, producto: r.name, vendidas: r.units, stock: r.stock, rotacion: r.stock > 0 ? r2(r.units / r.stock) : null }));
}

export type RetRow = { numero: number; fecha: string; canal: string; estado: string; destino: string; monto: number | null };
export async function returnRows(days: number): Promise<RetRow[]> {
  const since = Date.now() - days * 86_400_000;
  const rows = await db.select().from(returns).where(gte(returns.createdAt, since)).orderBy(desc(returns.createdAt)).limit(5000);
  return rows.map((r) => ({ numero: r.number, fecha: dayOf(r.createdAt), canal: r.channel, estado: r.status, destino: r.disposition ?? '', monto: r.refundAmount }));
}

export function byChannel(rows: SaleRow[], rets: RetRow[]) {
  const chans = [...new Set([...rows.map((r) => r.canal), ...rets.map((r) => r.canal)])];
  return chans.map((c) => {
    const s = rows.filter((r) => r.canal === c);
    const venta = r2(s.reduce((a, r) => a + r.venta, 0));
    const margen = r2(s.reduce((a, r) => a + r.margen, 0));
    const dv = rets.filter((r) => r.canal === c);
    return {
      canal: c, operaciones: s.length, venta, margen, margenPct: venta > 0 ? r2((margen / venta) * 100) : null, ticket: s.length ? r2(venta / s.length) : null,
      devoluciones: dv.length, devuelto: r2(dv.filter((r) => r.estado === 'Cambio realizado').reduce((a, r) => a + (r.monto ?? 0), 0)),
    };
  });
}
