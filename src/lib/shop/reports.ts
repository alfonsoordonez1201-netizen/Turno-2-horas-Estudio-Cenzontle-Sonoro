import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';

import { db } from '@/db';
import { orderItems, orders, payments, products, repairOrders, returns } from '@/db/schema';
import { dayOf, r2 } from './core';

export type SaleRow = { tipo: 'Cobro' | 'Reembolso' | 'Sin cargo'; numero: string; fecha: string; canal: string; medio: string; monto: number; entrega: number; costo: number; margen: number };

/**
 * Una fila por cobro o reembolso del período: la suma de `monto` es la venta neta (cobros menos reembolsos).
 * Margen = monto − envío − costo del día del cobro; en un reembolso el costo vuelve solo si la pieza vuelve a stock.
 */
export async function salesRows(days: number): Promise<SaleRow[]> {
  const since = Date.now() - days * 86_400_000;
  const [pays, free] = await Promise.all([
    db
      .select({ at: payments.createdAt, amount: payments.amount, method: payments.method, channel: payments.channel, returnId: payments.returnId, repairId: payments.repairId, oNumber: orders.number, fee: orders.deliveryFee, oCost: orders.costTotal, rNumber: repairOrders.number, rCost: repairOrders.costTotal, retQty: returns.qty, disposition: returns.disposition, unitCost: orderItems.unitCost })
      .from(payments)
      .leftJoin(orders, eq(orders.id, payments.orderId))
      .leftJoin(repairOrders, eq(repairOrders.id, payments.repairId))
      .leftJoin(returns, eq(returns.id, payments.returnId))
      .leftJoin(orderItems, eq(orderItems.id, returns.itemId))
      .where(gte(payments.createdAt, since))
      .orderBy(desc(payments.createdAt))
      .limit(5000),
    // Entregas en garantía: no hay cobro, pero su costo sí pesa en el margen.
    db.select().from(repairOrders).where(and(eq(repairOrders.status, 'Entregado'), gte(repairOrders.deliveredAt, since), eq(repairOrders.quoteTotal, 0))).limit(5000),
  ]);
  const rows: SaleRow[] = pays.map((p) => {
    const refund = p.returnId != null;
    const entrega = refund || p.repairId ? 0 : (p.fee ?? 0);
    const costo = r2(refund ? (p.disposition === 'stock' ? -(p.unitCost ?? 0) * (p.retQty ?? 0) : 0) : p.repairId ? (p.rCost ?? 0) : (p.oCost ?? 0));
    return { tipo: refund ? 'Reembolso' : 'Cobro', numero: p.repairId ? `R${p.rNumber}` : `#${p.oNumber}`, fecha: dayOf(p.at), canal: p.channel, medio: p.method, monto: p.amount, entrega, costo, margen: r2(p.amount - entrega - costo) };
  });
  for (const r of free) rows.push({ tipo: 'Sin cargo', numero: `R${r.number}`, fecha: dayOf(r.deliveredAt!), canal: 'taller', medio: '', monto: 0, entrega: 0, costo: r.costTotal, margen: r2(-r.costTotal) });
  return rows.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

/** Totales de un conjunto de filas; el porcentaje y el promedio son null cuando no hay con qué calcularlos. */
export function totals(rows: SaleRow[]) {
  const sum = (f: (r: SaleRow) => number) => r2(rows.reduce((a, r) => a + f(r), 0));
  const cobros = rows.filter((r) => r.tipo === 'Cobro');
  const venta = sum((r) => r.monto), margen = sum((r) => r.margen), base = r2(venta - sum((r) => r.entrega));
  return {
    venta, margen, operaciones: cobros.length, devuelto: r2(-sum((r) => (r.tipo === 'Reembolso' ? r.monto : 0))),
    margenPct: base > 0 ? r2((margen / base) * 100) : null,
    ticket: cobros.length ? r2(cobros.reduce((a, r) => a + r.monto, 0) / cobros.length) : null,
  };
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
  return chans.map((c) => ({ canal: c, ...totals(rows.filter((r) => r.canal === c)), devoluciones: rets.filter((r) => r.canal === c).length }));
}
