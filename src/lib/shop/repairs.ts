import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { labor, parts, payments, repairItems, repairOrders } from '@/db/schema';
import { DomainError, FAULTS, WARRANTY_DAYS, id, money, nextRev, r2, runCommand, type Ev, type Outcome } from './core';

const PART_KEY: Record<string, string[]> = {
  pantalla: ['Pantalla'], bateria: ['Batería'], carga: ['Puerto de carga'], camara: ['Cámara'], altavoz: ['Altavoz', 'Micrófono'], agua: [], software: [],
};

/** Presupuesto estimado: mano de obra de la falla + rango de refacciones compatibles con el modelo. */
export async function estimate(model: string, fault: string): Promise<{ min: number; max: number; labor: string } | null> {
  const [l] = await db.select().from(labor).where(eq(labor.fault, fault)).limit(1);
  if (!l) return null;
  const m = model.trim().toLowerCase();
  const keys = PART_KEY[fault] ?? [];
  const all = keys.length ? await db.select().from(parts) : [];
  const ps = all.filter((p) => keys.some((k) => p.name.includes(k)) && p.compat.toLowerCase().split(',').some((c) => c.trim() && (m.includes(c.trim()) || c.trim().includes(m))));
  if (!ps.length) return { min: l.price, max: Math.round(l.price * 1.3), labor: l.name };
  const prices = ps.map((p) => p.price);
  return { min: l.price + Math.min(...prices), max: l.price + Math.max(...prices), labor: l.name };
}

export async function compatibleParts(model: string) {
  const m = model.trim().toLowerCase();
  const all = await db.select().from(parts);
  return all.filter((p) => p.compat.toLowerCase().split(',').some((c) => c.trim() && (m.includes(c.trim()) || c.trim().includes(m))));
}

export async function createRepair(p: {
  commandId: string; name: string; email: string; phone: string; model: string; fault: string; description: string; photos: string[]; userId?: string | null; actorId: string;
}): Promise<Outcome> {
  const rid = `rep-${p.commandId}`;
  const res = await runCommand({ id: p.commandId, type: 'crear_orden_reparacion', entity: 'reparacion', entityId: rid, actor: p.actorId, data: { ...p, commandId: undefined, photos: p.photos.length } }, async () => {
    const now = Date.now();
    if (!p.name.trim() || !p.model.trim()) throw new DomainError('Contanos tu nombre y el modelo del celular.');
    if (!(p.fault in FAULTS)) throw new DomainError('Elegí la falla que más se parece.');
    if (!p.phone.trim() && !p.email.trim()) throw new DomainError('Dejanos un celular o un correo para avisarte.');
    const est = await estimate(p.model, p.fault);
    return {
      stmts: [db.insert(repairOrders).values({
        id: rid, number: sql`(SELECT COALESCE(MAX(number), 2000) + 1 FROM repair_orders)` as unknown as number, status: 'Recibido', customerUserId: p.userId ?? null,
        customerName: p.name.trim(), customerEmail: p.email.trim().toLowerCase(), customerPhone: p.phone.trim(), model: p.model.trim(), fault: p.fault,
        description: p.description.trim(), photos: JSON.stringify(p.photos), estimateMin: est?.min ?? null, estimateMax: est?.max ?? null, createdAt: now, updatedAt: now,
      })],
      message: est ? `Presupuesto estimado: ${money(est.min)} a ${money(est.max)}.` : 'Recibimos tu consulta.',
      result: { repairId: rid, min: est?.min ?? null, max: est?.max ?? null },
      events: [{ entity: 'reparacion', entityId: rid, to: 'Recibido', effect: `Orden creada: ${p.model} · ${FAULTS[p.fault]}` }],
    };
  });
  if (res.ok && res.result?.repairId) {
    const [r] = await db.select({ number: repairOrders.number }).from(repairOrders).where(eq(repairOrders.id, String(res.result.repairId))).limit(1);
    if (r) return { ...res, result: { ...res.result, number: r.number } };
  }
  return res;
}

export type RepairAction = 'diagnosticar' | 'presupuestar' | 'aprobar' | 'iniciar' | 'consumir' | 'listo' | 'entregar' | 'sin_reparacion' | 'sin_respuesta';

export async function repairAction(p: {
  commandId: string; repairId: string; action: RepairAction; expectedRevision: number; actorId: string; role: string; userId?: string; email?: string;
  diagnosis?: string; partIds?: string[]; laborIds?: string[]; itemId?: string; method?: string;
}): Promise<Outcome> {
  return runCommand(
    { id: p.commandId, type: `reparacion_${p.action}`, entity: 'reparacion', entityId: p.repairId, actor: p.actorId, expectedRevision: p.expectedRevision, data: { a: p.action, d: p.diagnosis ?? '', parts: p.partIds ?? [], labor: p.laborIds ?? [], item: p.itemId ?? '', m: p.method ?? '' } },
    async () => {
      const now = Date.now();
      const [o] = await db.select().from(repairOrders).where(eq(repairOrders.id, p.repairId)).limit(1);
      if (!o) throw new DomainError('No encontramos esa orden.');
      const items = await db.select().from(repairItems).where(eq(repairItems.repairId, o.id));
      const from = o.status;
      const tech = p.role === 'tecnico' || p.role === 'admin';
      const counter = p.role === 'mostrador' || p.role === 'admin';
      const need = (ok: boolean) => { if (!ok) throw new DomainError('Esta acción no corresponde a tu rol.', 'forbidden'); };
      const must = (...ss: string[]) => { if (!ss.includes(from)) throw new DomainError(`La orden está en «${from}»: no se puede hacer esto ahora.`); };
      const set = (to: string, extra: Record<string, unknown> = {}) => db.update(repairOrders).set({ status: to, revision: nextRev(p.expectedRevision), updatedAt: now, ...extra }).where(eq(repairOrders.id, o.id));
      const ev = (to: string, effect: string, reason = ''): Ev[] => [{ entity: 'reparacion', entityId: o.id, from, to, effect, reason }];
      const partItems = items.filter((i) => i.kind === 'refaccion');
      const releaseParts = () => partItems.filter((i) => !i.consumed).map((i) => db.update(parts).set({ reserved: sql`reserved - ${i.qty}` }).where(eq(parts.id, i.refId)));
      const reservedNow = from === 'Aprobado' || from === 'En reparación' || from === 'Listo';
      switch (p.action) {
        case 'diagnosticar': need(tech); must('Recibido'); return { stmts: [set('En diagnóstico')], message: `Orden #${o.number} en diagnóstico.`, events: ev('En diagnóstico', 'Técnico empezó el diagnóstico') };
        case 'presupuestar': {
          need(tech); must('En diagnóstico');
          if (!p.diagnosis?.trim()) throw new DomainError('Escribí el diagnóstico para el cliente.');
          const ps = p.partIds?.length ? await db.select().from(parts).where(sql`${parts.id} in (${sql.join(p.partIds.map((x) => sql`${x}`), sql`,`)})`) : [];
          const ls = p.laborIds?.length ? await db.select().from(labor).where(sql`${labor.id} in (${sql.join(p.laborIds.map((x) => sql`${x}`), sql`,`)})`) : [];
          if (!ps.length && !ls.length) throw new DomainError('Elegí al menos una refacción o una mano de obra.');
          const total = o.warranty ? 0 : r2(ps.reduce((s, x) => s + x.price, 0) + ls.reduce((s, x) => s + x.price, 0));
          const rows = [
            ...ps.map((x) => ({ id: id('ri'), repairId: o.id, kind: 'refaccion', refId: x.id, name: x.name, qty: 1, unitPrice: o.warranty ? 0 : x.price, unitCost: 0, consumed: 0 })),
            ...ls.map((x) => ({ id: id('ri'), repairId: o.id, kind: 'mano_obra', refId: x.id, name: x.name, qty: 1, unitPrice: o.warranty ? 0 : x.price, unitCost: 0, consumed: 0 })),
          ];
          return { stmts: [set('Presupuestado', { diagnosis: p.diagnosis.trim(), quoteTotal: total }), db.insert(repairItems).values(rows)], message: o.warranty ? 'Garantía: presupuesto sin cargo.' : `Presupuesto de ${money(total)} enviado al cliente.`, events: ev('Presupuestado', `Presupuesto ${money(total)}${o.warranty ? ' (garantía sin cargo)' : ''}`) };
        }
        case 'aprobar': {
          const mine = (p.userId && o.customerUserId === p.userId) || (p.email && o.customerEmail === p.email.toLowerCase());
          need(!!mine || counter); must('Presupuestado');
          return { stmts: [set('Aprobado', { approvedAt: now }), ...partItems.map((i) => db.update(parts).set({ reserved: sql`reserved + ${i.qty}` }).where(eq(parts.id, i.refId)))], message: `Presupuesto aprobado. Reservamos las refacciones de la orden #${o.number}.`, events: ev('Aprobado', `Refacciones reservadas (${partItems.length})`, 'Aprobado por el cliente') };
        }
        case 'iniciar': need(tech); must('Aprobado'); return { stmts: [set('En reparación')], message: `Orden #${o.number} en reparación.`, events: ev('En reparación', 'Reparación iniciada') };
        case 'consumir': {
          need(tech); must('En reparación');
          const it = partItems.find((i) => i.id === p.itemId);
          if (!it || it.consumed) throw new DomainError('Esa refacción ya se consumió o no es de esta orden.');
          return {
            stmts: [
              set('En reparación'),
              db.update(parts).set({ stock: sql`stock - ${it.qty}`, reserved: sql`reserved - ${it.qty}` }).where(eq(parts.id, it.refId)),
              db.update(repairItems).set({ consumed: 1, unitCost: sql`(select ${parts.avgCost} from ${parts} where ${eq(parts.id, it.refId)})` }).where(eq(repairItems.id, it.id)),
            ],
            message: `Consumida: ${it.name}.`, events: ev('En reparación', `Refacción consumida: ${it.name}`),
          };
        }
        case 'listo': {
          need(tech); must('En reparación');
          if (partItems.some((i) => !i.consumed)) throw new DomainError('Falta consumir alguna refacción antes de marcar listo.');
          const cost = r2(partItems.reduce((s, i) => s + i.unitCost * i.qty, 0));
          return { stmts: [set('Listo', { readyAt: now, costTotal: cost })], message: `Orden #${o.number} lista. Avisale al cliente.`, events: ev('Listo', 'Equipo listo para retirar') };
        }
        case 'entregar': {
          need(counter); must('Listo');
          const method = ['efectivo', 'tarjeta', 'transferencia'].includes(p.method ?? '') ? p.method! : 'efectivo';
          const stmts = [set('Entregado', { deliveredAt: now })];
          if (o.quoteTotal > 0) stmts.push(db.insert(payments).values({ id: id('pay'), repairId: o.id, channel: 'taller', method, amount: o.quoteTotal, actorId: p.actorId, createdAt: now }) as never);
          return { stmts, message: o.quoteTotal > 0 ? `Entregado y cobrado ${money(o.quoteTotal)}.` : 'Entregado sin cargo (garantía).', events: ev('Entregado', o.quoteTotal > 0 ? `Cobro ${money(o.quoteTotal)} (${method})` : 'Entrega en garantía, sin cargo') };
        }
        case 'sin_reparacion':
          need(tech); must('Recibido', 'En diagnóstico', 'Presupuestado', 'Aprobado', 'En reparación');
          return { stmts: [set('Sin reparación'), ...(reservedNow ? releaseParts() : [])], message: `Orden #${o.number}: sin reparación.`, events: ev('Sin reparación', 'Refacciones reservadas liberadas', p.diagnosis ?? '') };
        case 'sin_respuesta':
          need(tech || counter); must('Presupuestado', 'Listo');
          return { stmts: [set('Sin respuesta'), ...(reservedNow ? releaseParts() : [])], message: `Orden #${o.number}: sin respuesta del cliente.`, events: ev('Sin respuesta', 'Cliente no respondió; reservas liberadas') };
      }
    },
  );
}

/** Garantía: ≤30 días desde la entrega y la misma falla, sin cargo, ligada a la orden original. */
export async function requestWarranty(p: { commandId: string; originalId: string; userId: string; email: string }): Promise<Outcome> {
  const rid = `rep-${p.commandId}`;
  return runCommand({ id: p.commandId, type: 'solicitar_garantia', entity: 'reparacion', entityId: rid, actor: p.userId, data: { o: p.originalId } }, async () => {
    const now = Date.now();
    const [o] = await db.select().from(repairOrders).where(eq(repairOrders.id, p.originalId)).limit(1);
    if (!o || !(o.customerUserId === p.userId || (o.customerEmail && o.customerEmail === p.email.toLowerCase()))) throw new DomainError('No encontramos esa orden en tu cuenta.', 'forbidden');
    if (o.status !== 'Entregado' || !o.deliveredAt) throw new DomainError('La garantía se pide sobre una reparación ya entregada.');
    if (now - o.deliveredAt > WARRANTY_DAYS * 86_400_000) throw new DomainError(`Pasaron más de ${WARRANTY_DAYS} días desde la entrega: ya no cubre la garantía.`);
    const [open] = await db.select({ id: repairOrders.id }).from(repairOrders).where(and(eq(repairOrders.originalRepairId, o.id), sql`status not in ('Entregado','Sin reparación','Sin respuesta')`)).limit(1);
    if (open) throw new DomainError('Ya hay un reclamo de garantía abierto para esta reparación.');
    const originalId = o.id;
    return {
      stmts: [db.insert(repairOrders).values({
        id: rid, number: sql`CASE WHEN EXISTS (SELECT 1 FROM repair_orders WHERE original_repair_id = ${originalId} AND status NOT IN ('Entregado','Sin reparación','Sin respuesta')) THEN NULL ELSE (SELECT COALESCE(MAX(number), 2000) + 1 FROM repair_orders) END` as unknown as number, status: 'Recibido', customerUserId: o.customerUserId ?? p.userId,
        customerName: o.customerName, customerEmail: o.customerEmail, customerPhone: o.customerPhone, model: o.model, fault: o.fault, description: `Garantía de la orden #${o.number}: misma falla.`,
        originalRepairId: o.id, warranty: 1, createdAt: now, updatedAt: now,
      })],
      message: `Garantía registrada, sin cargo. Traé tu equipo al taller.`, result: { repairId: rid },
      events: [{ entity: 'reparacion', entityId: rid, to: 'Recibido', effect: `Garantía ligada a la orden #${o.number}`, reason: 'Misma falla ≤30 días' }],
    };
  });
}
