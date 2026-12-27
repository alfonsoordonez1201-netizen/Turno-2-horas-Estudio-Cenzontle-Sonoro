// Caso de aceptación del cargador 20 W: npx tsx scripts/acceptance.ts (solo base de desarrollo; limpia lo que crea).
import { eq, like, sql } from 'drizzle-orm';

import { db } from '@/db';
import { commands, events, orderItems, orders, payments, products, returns } from '@/db/schema';
import { runCommand } from '@/lib/shop/core';
import { nextDays, createOrder, transitionOrder } from '@/lib/shop/orders';
import { salesRows, totals } from '@/lib/shop/reports';
import { reviewReturn } from '@/lib/shop/returns';
import { requestReturn } from '@/lib/shop/returns';

if (process.env.TOTALUM_ENV !== 'dev') throw new Error('solo desarrollo');
const P = 'prd-car-20w';
const ok = (c: boolean, m: string) => { console.log(c ? 'OK  ' : 'FALLA', m); if (!c) process.exitCode = 1; };
const stock = async () => (await db.select().from(products).where(eq(products.id, P)))[0];
const reset = () => db.update(products).set({ stockVitrina: 1, stockBodega: 0, reserved: 0 }).where(eq(products.id, P));
async function cleanup() {
  const os = await db.select({ id: orders.id }).from(orders).where(like(orders.id, 'ped-acc-%'));
  for (const o of os) {
    await db.delete(payments).where(eq(payments.orderId, o.id));
    await db.delete(returns).where(eq(returns.orderId, o.id));
    await db.delete(orderItems).where(eq(orderItems.orderId, o.id));
    await db.delete(orders).where(eq(orders.id, o.id));
  }
  await db.delete(events).where(like(events.commandId, 'acc-%'));
  await db.delete(events).where(like(events.commandId, 'venc-ped-acc-%'));
  await db.delete(commands).where(like(commands.id, 'venc-ped-acc-%'));
  await db.delete(commands).where(like(commands.id, 'acc-%'));
}
await cleanup();
await reset();
const [day] = nextDays(Date.now(), 1);
const web = (id: string) => createOrder({ commandId: id, channel: 'web', items: [{ productId: P, qty: 1 }], name: 'Lucía Fernández', email: 'cliente@taller-demo.mx', phone: '55 5000 0000', address: 'Calle Ficticia 1', zone: 'centro', day, window: 'B', userId: 'usr-cliente', actorId: 'usr-cliente' });
const counter = (id: string) => createOrder({ commandId: id, channel: 'mostrador', items: [{ productId: P, qty: 1 }], name: 'Cliente de mostrador', email: '', phone: '', address: '', actorId: 'usr-mostrador' });

// 1) la clienta compra en la web y mostrador no puede vender la misma unidad
const a = await web('acc-1');
ok(a.ok, 'pedido web creado: ' + a.message);
const s1 = await stock();
ok(s1.reserved === 1, 'reserva = 1, disponible = ' + (s1.stockVitrina + s1.stockBodega - s1.reserved));
const b = await counter('acc-2');
ok(!b.ok, 'mostrador rechazado: ' + b.message);
// 2) vence sin confirmar y el mostrador la vende
await db.update(orders).set({ expiresAt: Date.now() - 1000 }).where(eq(orders.id, 'ped-acc-1'));
const c = await counter('acc-3');
ok(c.ok, 'tras vencer, mostrador vende: ' + c.message);
const [o1] = await db.select().from(orders).where(eq(orders.id, 'ped-acc-1'));
ok(o1.status === 'Vencido', 'pedido web quedó Vencido');
// 3) idempotencia
const c2 = await counter('acc-3');
ok(c2.ok && c2.replay === true, 'mismo comando y datos: mismo resultado sin repetir efecto');
const c3 = await createOrder({ commandId: 'acc-3', channel: 'mostrador', items: [{ productId: P, qty: 2 }], name: 'X', email: '', phone: '', address: '', actorId: 'usr-mostrador' });
ok(!c3.ok && c3.code === 'idempotency', 'mismo id con otros datos: rechazo');
// 4) entrega y devolución a los 5 días
await reset();
const d = await web('acc-4');
ok(d.ok, 'segundo pedido web');
const id4 = 'ped-acc-4';
let rev = 0;
const step = async (cmd: string, action: 'confirmar' | 'preparar' | 'despachar' | 'entregar', role: string, actor: string) => {
  const r = await transitionOrder({ commandId: cmd, orderId: id4, action, expectedRevision: rev, actorId: actor, role });
  ok(r.ok, `${action}: ${r.message}`);
  if (r.ok) rev++;
};
const stale = await transitionOrder({ commandId: 'acc-5x', orderId: id4, action: 'confirmar', expectedRevision: 9, actorId: 'usr-mostrador', role: 'mostrador' });
ok(!stale.ok && stale.code === 'stale', 'revisión desactualizada: rechazo sin escrituras');
await step('acc-5', 'confirmar', 'mostrador', 'usr-mostrador');
await step('acc-6', 'preparar', 'mostrador', 'usr-mostrador');
await step('acc-7', 'despachar', 'reparto', 'usr-reparto');
await step('acc-8', 'entregar', 'reparto', 'usr-reparto');
await db.update(orders).set({ deliveredAt: Date.now() - 5 * 86_400_000 }).where(eq(orders.id, id4));
const [item] = await db.select().from(orderItems).where(eq(orderItems.orderId, id4));
const rr = await requestReturn({ commandId: 'acc-9', orderId: id4, itemId: item.id, qty: 1, reason: 'No lo usé', unused: true, packaging: true, userId: 'usr-cliente', email: 'cliente@taller-demo.mx' });
ok(rr.ok, 'devolución a los 5 días: ' + rr.message);
const [ret] = await db.select().from(returns).where(eq(returns.orderId, id4));
const rv = async (cmd: string, action: 'revisar' | 'aceptar' | 'cambio', r: number, extra = {}) => reviewReturn({ commandId: cmd, returnId: ret.id, action, expectedRevision: r, actorId: 'usr-mostrador', role: 'mostrador', ...extra });
await rv('acc-10', 'revisar', 0);
const acc = await rv('acc-11', 'aceptar', 1, { disposition: 'stock' });
ok(acc.ok, acc.message);
await rv('acc-12', 'cambio', 2);
const [fin] = await db.select().from(returns).where(eq(returns.id, ret.id));
const [ord] = await db.select().from(orders).where(eq(orders.id, id4));
ok(fin.refundAmount === 249, `nota de crédito = precio cobrado $${fin.refundAmount} (entrega $${ord.deliveryFee} no se devuelve)`);
const s2 = await stock();
ok(s2.stockBodega === 1 && s2.stockVitrina === 0, `unidad vuelve a bodega (vitrina ${s2.stockVitrina}, bodega ${s2.stockBodega})`);
// 5) dos canales a la vez por la última unidad
await cleanup();
await reset();
const [x, y] = await Promise.all([web('acc-13'), counter('acc-14')]);
ok([x.ok, y.ok].filter(Boolean).length === 1, `carrera por la última unidad: web=${x.ok} mostrador=${y.ok}; el que pierde ve: ${(x.ok ? y : x).message}`);
await cleanup();
await reset();
// 6) último serial: un solo canal confirma y la devolución no duplica nada
const S = 'prd-sd-256';
const [before] = await db.select().from(products).where(eq(products.id, S));
const serial = async () => (await db.select().from(products).where(eq(products.id, S)))[0];
await db.update(products).set({ stockVitrina: 1, stockBodega: 0, reserved: 0 }).where(eq(products.id, S));
const sell = (cmd: string) => createOrder({ commandId: cmd, channel: 'mostrador', items: [{ productId: S, qty: 1 }], name: 'Cliente', email: 'cliente@taller-demo.mx', phone: '', address: '', userId: 'usr-cliente', actorId: 'usr-mostrador' });
const [m, n] = await Promise.all([sell('acc-20'), sell('acc-21')]);
ok([m.ok, n.ok].filter(Boolean).length === 1, `serie ${before.serial}: solo una venta confirma; la otra ve: ${(m.ok ? n : m).message}`);
const sid = m.ok ? 'ped-acc-20' : 'ped-acc-21';
const [si] = await db.select().from(orderItems).where(eq(orderItems.orderId, sid));
const ask = (cmd: string) => requestReturn({ commandId: cmd, orderId: sid, itemId: si.id, qty: 1, reason: 'Sin usar', unused: true, packaging: true, userId: 'usr-cliente', email: 'cliente@taller-demo.mx' });
const [q1, q2] = await Promise.all([ask('acc-22'), ask('acc-23')]);
const open = await db.select().from(returns).where(eq(returns.orderId, sid));
ok([q1.ok, q2.ok].filter(Boolean).length === 1 && open.length === 1 && open[0].status === 'Solicitada', 'dos devoluciones a la vez: queda una sola, en «Solicitada»');
ok((await serial()).stockVitrina + (await serial()).stockBodega === 0, 'el stock no sube hasta que se revisa');
await db.update(products).set({ stockVitrina: before.stockVitrina, stockBodega: before.stockBodega, reserved: before.reserved }).where(eq(products.id, S));
// 7) error a mitad de una operación: no queda ninguna escritura
await cleanup();
await reset();
const bad = await runCommand({ id: 'acc-30', type: 'prueba_rollback', entity: 'producto', entityId: P, actor: 'sistema', data: {} }, async () => ({
  stmts: [db.update(products).set({ stockBodega: 5 }).where(eq(products.id, P)), db.update(products).set({ reserved: 99 }).where(eq(products.id, P))],
  message: 'no debe aplicarse', events: [{ entity: 'producto', entityId: P, effect: 'no debe quedar' }],
}));
const s3 = await stock();
const ev30 = await db.select().from(events).where(eq(events.commandId, 'acc-30'));
ok(!bad.ok && s3.stockBodega === 0 && s3.reserved === 0 && ev30.length === 0, 'error intermedio: se deshizo todo');
// 8) el mismo comando enviado dos veces a la vez
const [t1, t2] = await Promise.all([counter('acc-31'), counter('acc-31')]);
ok(t1.ok && t2.ok && (await db.select().from(orders).where(eq(orders.id, 'ped-acc-31'))).length === 1, 'mismo comando a la vez: un efecto y el mismo resultado');
// 9) el informe cuadra con los cobros menos los reembolsos
const rows = await salesRows(30);
const [sum] = await db.select({ t: sql<number>`round(coalesce(sum(amount), 0), 2)` }).from(payments).where(sql`created_at >= ${Date.now() - 30 * 86_400_000}`);
ok(totals(rows).venta === sum.t, `informe ${totals(rows).venta} = cobros − reembolsos ${sum.t}`);
await cleanup();
await reset();
console.log('listo, datos de prueba limpiados');
