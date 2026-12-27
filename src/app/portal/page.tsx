import { desc, eq, inArray, or } from 'drizzle-orm';

import { repairStep, returnRequest, warrantyRequest } from '@/app/actions/shop';
import { ActionForm } from '@/components/action-form';
import { Act, StatusBadge, sel } from '@/components/status';
import { AppPage, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import { orderItems, orders, products, repairItems, repairOrders, returns } from '@/db/schema';
import { RETURN_DAYS, WARRANTY_DAYS, dateTime, money, windowLabel } from '@/lib/shop/core';
import { guard } from '@/lib/shop/guard';
import { sweepExpired } from '@/lib/shop/orders';

export const metadata = { title: 'Mis pedidos y reparaciones' };
const DAY = 86_400_000;

export default async function Page() {
  const { user } = await guard(['cliente', 'admin', 'mostrador', 'tecnico', 'reparto']);
  await sweepExpired();
  // El correo solo cuenta si está confirmado.
  const email = user.emailVerified ? user.email.toLowerCase() : null;
  // Solo lo propio: por cuenta o por el correo con el que compró.
  const [myOrders, myRepairs] = await Promise.all([
    db.select().from(orders).where(or(eq(orders.customerUserId, user.id), email ? eq(orders.customerEmail, email) : undefined)).orderBy(desc(orders.createdAt)).limit(30),
    db.select().from(repairOrders).where(or(eq(repairOrders.customerUserId, user.id), email ? eq(repairOrders.customerEmail, email) : undefined)).orderBy(desc(repairOrders.createdAt)).limit(30),
  ]);
  const oIds = myOrders.map((o) => o.id);
  const rIds = myRepairs.map((r) => r.id);
  const [items, rItems, rets] = await Promise.all([
    oIds.length ? db.select({ id: orderItems.id, orderId: orderItems.orderId, qty: orderItems.qty, unitPrice: orderItems.unitPrice, name: products.name }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(inArray(orderItems.orderId, oIds)) : [],
    rIds.length ? db.select().from(repairItems).where(inArray(repairItems.repairId, rIds)) : [],
    oIds.length ? db.select().from(returns).where(inArray(returns.orderId, oIds)).orderBy(desc(returns.createdAt)) : [],
  ]);
  const now = Date.now();
  return (
    <AppPage title="Mis pedidos y reparaciones" description="Aprobá presupuestos, seguí el estado y pedí devoluciones.">
      <Card title="Reparaciones">
        {!myRepairs.length ? <EmptyState title="Todavía no tenés reparaciones" text="Pedí un presupuesto desde el cotizador." /> : (
          <ul className="divide-y divide-zinc-200">
            {myRepairs.map((r) => {
              const its = rItems.filter((i) => i.repairId === r.id);
              const canWarranty = r.status === 'Entregado' && !r.warranty && r.deliveredAt != null && now - r.deliveredAt <= WARRANTY_DAYS * DAY;
              return (
                <li key={r.id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-code text-xl font-bold text-brand">R{r.number}</span><StatusBadge status={r.status} />
                    {r.warranty ? <span className="rounded bg-accent px-2 py-0.5 text-xs font-bold text-ink">Garantía</span> : null}
                    <span className="text-sm">{r.model}</span>
                  </div>
                  {r.diagnosis && <p className="text-sm text-zinc-700">Diagnóstico: {r.diagnosis}</p>}
                  {its.length > 0 && (
                    <ul className="text-sm">{its.map((i) => <li key={i.id} className="flex justify-between gap-2"><span>{i.qty}× {i.name}</span><span className="font-code">{money(i.unitPrice * i.qty)}</span></li>)}</ul>
                  )}
                  {r.quoteTotal > 0 && <p className="font-code font-bold">Presupuesto: {money(r.quoteTotal)}</p>}
                  {r.status === 'Presupuestado' && <Act action={repairStep} hidden={{ repairId: r.id, rev: r.revision, action: 'aprobar' }} label="Aprobar presupuesto" tone="ok" />}
                  {canWarranty && (
                    <Act action={warrantyRequest} hidden={{ repairId: r.id }} label="Pedir garantía" tone="plain" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card title="Pedidos">
        {!myOrders.length ? <EmptyState title="Todavía no tenés pedidos" text="Cuando compres en la tienda, los ves acá." /> : (
          <ul className="divide-y divide-zinc-200">
            {myOrders.map((o) => {
              const its = items.filter((i) => i.orderId === o.id);
              const orets = rets.filter((x) => x.orderId === o.id);
              const canReturn = ['Entregado', 'Retirado'].includes(o.status) && o.deliveredAt != null && now - o.deliveredAt <= RETURN_DAYS * DAY;
              return (
                <li key={o.id} className="space-y-2 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-code text-xl font-bold text-brand">#{o.number}</span><StatusBadge status={o.status} />
                    <span className="ml-auto font-code font-bold">{money(o.total)}</span>
                  </div>
                  <ul className="text-sm">{its.map((i) => <li key={i.id} className="flex justify-between gap-2"><span>{i.qty}× {i.name}</span><span className="font-code">{money(i.unitPrice * i.qty)}</span></li>)}</ul>
                  {o.deliveryDay && <p className="text-sm text-zinc-700">Entrega: {o.deliveryDay}{o.deliveryWindow ? `, ${windowLabel(o.deliveryDay, o.deliveryWindow)}` : ''}{o.deliveryFee ? ` · envío ${money(o.deliveryFee)}` : ' · envío gratis'}</p>}
                  {o.status === 'Pendiente de confirmación' && o.expiresAt && <p className="text-sm text-danger">Reservado hasta {dateTime(o.expiresAt)}. Si no se confirma, la reserva se libera.</p>}
                  {orets.map((x) => (
                    <p key={x.id} className="rounded bg-zinc-100 px-2 py-1 text-sm">Devolución #{x.number}: <StatusBadge status={x.status} />{x.creditNote ? ` · nota de crédito ${x.creditNote} por ${money(x.refundAmount ?? 0)}` : ''}</p>
                  ))}
                  {canReturn && (
                    <details className="rounded-md border border-zinc-300 p-2">
                      <summary className="cursor-pointer text-sm font-bold text-brand">Solicitar devolución</summary>
                      <ActionForm action={returnRequest} hidden={{ orderId: o.id }} className="mt-2 grid gap-2 sm:grid-cols-2">
                        <select name="itemId" className={sel} aria-label="Producto">{its.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
                        <input name="qty" type="number" min={1} defaultValue={1} className={sel} aria-label="Cantidad" />
                        <input name="reason" required placeholder="Motivo" className={`${sel} sm:col-span-2`} />
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="unused" /> Sin usar</label>
                        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="packaging" /> En su empaque</label>
                        <button className="min-h-10 rounded-md bg-brand px-3 text-sm font-bold text-white sm:col-span-2">Enviar solicitud</button>
                        <p className="text-xs text-zinc-600 sm:col-span-2">Hasta {RETURN_DAYS} días, sin uso y en su empaque. Se devuelve el precio pagado; el envío no.</p>
                      </ActionForm>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </AppPage>
  );
}
