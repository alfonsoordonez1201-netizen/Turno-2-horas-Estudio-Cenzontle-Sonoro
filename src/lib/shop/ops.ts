import { and, eq, gt, sql } from 'drizzle-orm';

import { db } from '@/db';
import { cashClosings, parts, payments, products, proposals, purchases, staffRoles } from '@/db/schema';
import { DomainError, dayOf, id, money, r2, runCommand, type Outcome } from './core';

/** Compra recibida: entra a bodega y recalcula el costo promedio ponderado. */
export async function receivePurchase(p: { commandId: string; kind: 'producto' | 'refaccion'; refId: string; qty: number; unitCost: number; actorId: string }): Promise<Outcome> {
  return runCommand({ id: p.commandId, type: 'recibir_compra', entity: 'compra', entityId: p.refId, actor: p.actorId, data: { k: p.kind, q: p.qty, c: p.unitCost } }, async () => {
    const now = Date.now();
    if (!(p.qty >= 1) || !(p.unitCost > 0)) throw new DomainError('Poné una cantidad y un costo unitario mayores a cero.');
    if (p.kind === 'producto') {
      const [pr] = await db.select().from(products).where(eq(products.id, p.refId)).limit(1);
      if (!pr || !pr.supplierId) throw new DomainError('Producto no encontrado.');
      const on = pr.stockVitrina + pr.stockBodega;
      if (pr.serial && on + p.qty > 1) throw new DomainError(`${pr.name} tiene número de serie: es una sola unidad.`);
      const avg = r2((pr.avgCost * on + p.unitCost * p.qty) / (on + p.qty));
      return {
        stmts: [
          db.update(products).set({ stockBodega: sql`stock_bodega + ${p.qty}`, avgCost: sql`round((avg_cost * (stock_vitrina + stock_bodega) + ${p.unitCost} * ${p.qty}) / (stock_vitrina + stock_bodega + ${p.qty}), 2)` }).where(eq(products.id, pr.id)),
          db.insert(purchases).values({ id: id('cmp'), supplierId: pr.supplierId, productId: pr.id, qty: p.qty, unitCost: p.unitCost, actorId: p.actorId, createdAt: now }),
        ],
        message: `Recibidas ${p.qty} × ${pr.name}. Costo promedio: ${money(pr.avgCost)} → ${money(avg)}.`,
        events: [{ entity: 'producto', entityId: pr.id, effect: `Compra de ${p.qty} a ${money(p.unitCost)}; costo promedio ${money(avg)}` }],
      };
    }
    const [pt] = await db.select().from(parts).where(eq(parts.id, p.refId)).limit(1);
    if (!pt || !pt.supplierId) throw new DomainError('Refacción no encontrada.');
    const avg = r2((pt.avgCost * pt.stock + p.unitCost * p.qty) / (pt.stock + p.qty));
    return {
      stmts: [
        db.update(parts).set({ stock: sql`stock + ${p.qty}`, avgCost: sql`round((avg_cost * stock + ${p.unitCost} * ${p.qty}) / (stock + ${p.qty}), 2)` }).where(eq(parts.id, pt.id)),
        db.insert(purchases).values({ id: id('cmp'), supplierId: pt.supplierId, partId: pt.id, qty: p.qty, unitCost: p.unitCost, actorId: p.actorId, createdAt: now }),
      ],
      message: `Recibidas ${p.qty} × ${pt.name}. Costo promedio: ${money(avg)}.`,
      events: [{ entity: 'producto', entityId: pt.id, effect: `Compra de refacción ${p.qty} a ${money(p.unitCost)}; costo promedio ${money(avg)}` }],
    };
  });
}

/** Efectivo registrado desde el último cierre (los cobros nunca se editan). */
export async function cashSinceLastClosing() {
  const [last] = await db.select().from(cashClosings).orderBy(sql`created_at desc`).limit(1);
  const since = last?.createdAt ?? 0;
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(amount),0)`, n: sql<number>`count(*)` })
    .from(payments)
    .where(and(eq(payments.method, 'efectivo'), gt(payments.createdAt, since)));
  return { registered: r2(row?.total ?? 0), count: row?.n ?? 0, since };
}

export async function closeCash(p: { commandId: string; counted: number; reason: string; actorId: string }): Promise<Outcome> {
  return runCommand({ id: p.commandId, type: 'cerrar_caja', entity: 'caja', entityId: `cierre-${p.commandId}`, actor: p.actorId, data: { c: p.counted, r: p.reason } }, async () => {
    const now = Date.now();
    if (!Number.isFinite(p.counted) || p.counted < 0) throw new DomainError('Poné el efectivo contado.');
    const { registered } = await cashSinceLastClosing();
    const diff = r2(p.counted - registered);
    if (diff !== 0 && !p.reason.trim()) throw new DomainError(`Hay una diferencia de ${money(diff)}: escribí el motivo.`);
    const cid = `cierre-${p.commandId}`;
    return {
      stmts: [db.insert(cashClosings).values({ id: cid, day: dayOf(now), registered, counted: p.counted, difference: diff, reason: p.reason.trim(), actorId: p.actorId, createdAt: now })],
      message: diff === 0 ? 'Caja cerrada, sin diferencias.' : `Caja cerrada con diferencia de ${money(diff)}.`,
      events: [{ entity: 'caja', entityId: cid, effect: `Registrado ${money(registered)} · contado ${money(p.counted)} · diferencia ${money(diff)}`, reason: p.reason }],
    };
  });
}

/** Corrección autorizada de un cierre: se guarda aparte y ligada; el cierre y los cobros no se tocan. */
export async function adjustClosing(p: { commandId: string; closingId: string; amount: number; note: string; actorId: string }): Promise<Outcome> {
  return runCommand({ id: p.commandId, type: 'ajustar_cierre', entity: 'caja', entityId: p.closingId, actor: p.actorId, data: { a: p.amount, n: p.note } }, async () => {
    const now = Date.now();
    const [c] = await db.select().from(cashClosings).where(eq(cashClosings.id, p.closingId)).limit(1);
    if (!c) throw new DomainError('No encontramos ese cierre.');
    if (!p.amount || !p.note.trim()) throw new DomainError('Poné el monto del ajuste y el motivo.');
    return {
      stmts: [db.insert(proposals).values({ id: `aj-${p.commandId}`, type: 'ajuste_cierre', entity: 'caja', entityId: c.id, amount: r2(p.amount), note: p.note.trim(), status: 'aplicada', proposedBy: p.actorId, reviewedBy: p.actorId, createdAt: now, updatedAt: now })],
      message: `Ajuste de ${money(p.amount)} guardado, ligado al cierre del ${c.day}.`,
      events: [{ entity: 'caja', entityId: c.id, effect: `Ajuste vinculado de ${money(p.amount)}`, reason: p.note.trim() }],
    };
  });
}

export async function setStaffRole(p: { commandId: string; email: string; role: string; actorId: string }): Promise<Outcome> {
  return runCommand({ id: p.commandId, type: 'asignar_rol', entity: 'rol', entityId: p.email, actor: p.actorId, data: { r: p.role } }, async () => {
    const email = p.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new DomainError('Escribí un correo válido.');
    if (p.role === 'cliente')
      return { stmts: [db.delete(staffRoles).where(eq(staffRoles.email, email))], message: `${email} vuelve a ser cliente.`, events: [{ entity: 'rol', entityId: email, effect: 'Rol quitado' }] };
    if (!['admin', 'mostrador', 'tecnico', 'reparto'].includes(p.role)) throw new DomainError('Rol no válido.');
    return {
      stmts: [db.insert(staffRoles).values({ email, role: p.role, createdAt: Date.now() }).onConflictDoUpdate({ target: staffRoles.email, set: { role: p.role } })],
      message: `${email} ahora es ${p.role}. Cuando entre con ese correo verá su pantalla.`, events: [{ entity: 'rol', entityId: email, effect: `Rol ${p.role}` }],
    };
  });
}
