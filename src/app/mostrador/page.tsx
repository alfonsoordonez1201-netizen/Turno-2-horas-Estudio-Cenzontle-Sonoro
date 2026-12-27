import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';

import { orderAction, posSale, proposalDecision, repairStep, returnStep, transferProposal } from '@/app/actions/shop';
import { Pos } from '@/components/pos';
import { Act, PAY_METHODS, StatusBadge, Table, sel } from '@/components/status';
import { AppPage, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import { orderItems, orders, products, proposals, repairOrders, returns } from '@/db/schema';
import { FAULTS, dateTime, dayLabel, money, windowLabel } from '@/lib/shop/core';
import { guard } from '@/lib/shop/guard';
import { sweepExpired } from '@/lib/shop/orders';

export const metadata = { title: 'Mostrador' };

export default async function Page() {
  const g = await guard(['mostrador', 'admin']);
  if (g.denied) return <AppPage title="Mostrador" description="Esta pantalla es para el equipo de mostrador."><Card><EmptyState title="No tenés acceso a esta pantalla" text="Entrá con una cuenta de mostrador o administración." /></Card></AppPage>;
  await sweepExpired();
  const [prods, open, props, rets, ready] = await Promise.all([
    db.select({ id: products.id, sku: products.sku, name: products.name, category: products.category, compat: products.compat, price: products.price, serial: products.serial, v: products.stockVitrina, b: products.stockBodega, r: products.reserved }).from(products).orderBy(asc(products.name)).limit(200),
    db.select().from(orders).where(inArray(orders.status, ['Pendiente de confirmación', 'Confirmado', 'Preparado'])).orderBy(desc(orders.createdAt)).limit(40),
    db.select().from(proposals).where(and(eq(proposals.type, 'transferencia'), eq(proposals.status, 'pendiente'))).orderBy(desc(proposals.createdAt)).limit(20),
    db.select().from(returns).where(inArray(returns.status, ['Solicitada', 'En revisión', 'Aceptada'])).orderBy(desc(returns.createdAt)).limit(30),
    db.select().from(repairOrders).where(eq(repairOrders.status, 'Listo')).orderBy(desc(repairOrders.readyAt)).limit(20),
  ]);
  const ids = open.map((o) => o.id);
  const its = ids.length ? await db.select({ orderId: orderItems.orderId, qty: orderItems.qty, name: products.name, sku: products.sku }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(inArray(orderItems.orderId, ids)) : [];
  const retItems = rets.length ? await db.select({ id: orderItems.id, name: products.name, sku: products.sku, serial: products.serial }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(inArray(orderItems.id, rets.map((r) => r.itemId))) : [];
  const pname = new Map(prods.map((p) => [p.id, p.name]));
  void sql;

  return (
    <AppPage title="Mostrador" description="Cobrá rápido, confirmá pedidos web y atendé devoluciones. Atajos: F2 buscar · Enter agregar · F9 cobrar.">
      <Card><Pos products={prods} sale={posSale} transfer={transferProposal} /></Card>

      <Card title={`Pedidos por atender (${open.length})`}>
        {!open.length ? <EmptyState title="Sin pedidos pendientes" text="Cuando entre un pedido web o de WhatsApp aparece acá." /> : (
          <ul className="divide-y divide-zinc-200">
            {open.map((o) => {
              const lines = its.filter((i) => i.orderId === o.id);
              const h = { orderId: o.id, rev: o.revision };
              return (
                <li key={o.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-code text-xl font-bold text-brand">#{o.number}</span>
                    <StatusBadge status={o.status} />
                    <span className="font-code text-xs uppercase text-zinc-600">{o.channel}</span>
                    {o.discountStatus === 'pendiente' && <span className="rounded-sm bg-danger px-2 py-0.5 font-code text-xs font-bold uppercase text-white">Pendiente de autorización · {o.discountPct}%</span>}
                    <span className="ml-auto font-code font-bold">{money(o.total)}</span>
                  </div>
                  <p className="mt-1 text-sm">{o.customerName}{o.customerPhone ? ` · ${o.customerPhone}` : ''} · {lines.map((l) => `${l.qty}× ${l.name}`).join(', ')}</p>
                  <p className="text-xs text-zinc-600">
                    {o.zone ? `Entrega ${dayLabel(o.deliveryDay)} ${windowLabel(o.deliveryDay, o.deliveryWindow)} · ${o.address}` : 'Retiro en mostrador'}
                    {o.expiresAt ? ` · vence ${dateTime(o.expiresAt)}` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {o.status === 'Pendiente de confirmación' && o.channel !== 'mostrador' && <Act action={orderAction} hidden={{ ...h, action: 'confirmar' }} label="Confirmar pedido web" tone="ok" />}
                    {o.status === 'Pendiente de confirmación' && o.channel === 'mostrador' && o.discountStatus === 'aprobado' && <Act action={orderAction} hidden={{ ...h, action: 'cobrar' }} label="Cobrar" tone="ok">{PAY_METHODS}</Act>}
                    {o.status === 'Confirmado' && <Act action={orderAction} hidden={{ ...h, action: 'preparar' }} label="Marcar preparado" />}
                    {['Confirmado', 'Preparado'].includes(o.status) && !o.zone && <Act action={orderAction} hidden={{ ...h, action: 'retirar' }} label="Retira y paga" tone="ok">{PAY_METHODS}</Act>}
                    <Act action={orderAction} hidden={{ ...h, action: 'cancelar' }} label="Cancelar" tone="danger" />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Transferencias desde bodega propuestas">
        {!props.length ? <p className="text-sm text-zinc-600">No hay propuestas pendientes.</p> : (
          <ul className="divide-y divide-zinc-200">
            {props.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1 text-sm"><b className="font-code">{p.qty}×</b> {pname.get(p.entityId) ?? p.entityId} · <span className="text-zinc-600">{dateTime(p.createdAt)}</span></span>
                <Act action={proposalDecision} hidden={{ proposalId: p.id, apply: 1 }} label="Aplicar" tone="ok" />
                <Act action={proposalDecision} hidden={{ proposalId: p.id, apply: 0 }} label="Rechazar" tone="danger" />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-zinc-600">La propuesta la tiene que aplicar otra persona distinta de quien la creó.</p>
      </Card>

      <Card title={`Devoluciones abiertas (${rets.length})`}>
        {!rets.length ? <p className="text-sm text-zinc-600">No hay devoluciones abiertas.</p> : (
          <Table head={['Código', 'Producto', 'Estado', 'Acción']}>
            {rets.map((r) => {
              const it = retItems.find((i) => i.id === r.itemId);
              const h = { returnId: r.id, rev: r.revision };
              return (
                <tr key={r.id}>
                  <td className="py-3 pr-3 font-code font-bold">#{r.number}<span className="block text-xs font-normal text-zinc-600">{r.channel}</span></td>
                  <td className="py-3 pr-3">{r.qty}× {it?.name}{it?.serial && <span className="block font-code text-xs">Serie {it.serial}</span>}<span className="block text-xs text-zinc-600">{r.reason}</span></td>
                  <td className="hidden py-3 pr-3 sm:table-cell"><StatusBadge status={r.status} />{r.creditNote && <span className="mt-1 block font-code text-xs">{r.creditNote} · {money(r.refundAmount)}</span>}</td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-2">
                      {r.status === 'Solicitada' && <Act action={returnStep} hidden={{ ...h, action: 'revisar' }} label="Revisar" />}
                      {r.status === 'En revisión' && (
                        <>
                          <Act action={returnStep} hidden={{ ...h, action: 'aceptar' }} label="Aceptar" tone="ok">
                            <select name="disposition" className={sel} defaultValue="stock" aria-label="Destino de la pieza"><option value="stock">A stock</option><option value="proveedor">A proveedor</option><option value="merma">Merma</option></select>
                          </Act>
                          <Act action={returnStep} hidden={{ ...h, action: 'rechazar' }} label="Rechazar" tone="danger" />
                        </>
                      )}
                      {r.status === 'Aceptada' && (
                        <Act action={returnStep} hidden={{ ...h, action: 'cambio' }} label="Cambio realizado" tone="ok">
                          <select name="method" className={sel} aria-label="Cómo se devuelve"><option value="nota de crédito">Nota de crédito</option><option value="efectivo">Reembolso en efectivo</option><option value="transferencia">Transferencia</option></select>
                        </Act>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <Card title={`Reparaciones listas para entregar (${ready.length})`}>
        {!ready.length ? <p className="text-sm text-zinc-600">No hay equipos listos.</p> : (
          <ul className="divide-y divide-zinc-200">
            {ready.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="font-code text-xl font-bold text-brand">#{r.number}</span>
                <span className="min-w-0 flex-1 text-sm">{r.customerName} · {r.model} · {FAULTS[r.fault]}<span className="block font-code font-bold">{r.quoteTotal ? money(r.quoteTotal) : 'Garantía: sin cargo'}</span></span>
                <Act action={repairStep} hidden={{ repairId: r.id, rev: r.revision, action: 'entregar' }} label="Entregar y cobrar" tone="ok">{PAY_METHODS}</Act>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </AppPage>
  );
}
