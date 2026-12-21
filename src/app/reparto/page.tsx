import { and, asc, eq, inArray } from 'drizzle-orm';

import { orderAction } from '@/app/actions/shop';
import { Act, PAY_METHODS, StatusBadge } from '@/components/status';
import { AppPage, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import { orderItems, orders, products } from '@/db/schema';
import { ZONES, dayLabel, money, windowLabel, type ZoneKey } from '@/lib/shop/core';
import { guard } from '@/lib/shop/guard';

export const metadata = { title: 'Hoja de ruta' };

export default async function Page() {
  const g = await guard(['reparto', 'admin']);
  if (g.denied) return <AppPage title="Hoja de ruta"><Card><EmptyState title="No tenés acceso a esta pantalla" text="Entrá con una cuenta de reparto o administración." /></Card></AppPage>;
  const states = ['Confirmado', 'Preparado', 'En reparto'];
  // el repartidor solo ve su ruta: el filtro se hace en la consulta con su propia sesión, nunca con un dato enviado
  const rows = await db
    .select()
    .from(orders)
    .where(g.role === 'admin' ? and(inArray(orders.status, states), eq(orders.kind, 'entrega')) : and(inArray(orders.status, states), eq(orders.driverId, g.user.id)))
    .orderBy(asc(orders.deliveryDay), asc(orders.deliveryWindow), asc(orders.zone))
    .limit(80);
  const routable = rows.filter((o) => o.zone);
  const its = routable.length ? await db.select({ orderId: orderItems.orderId, qty: orderItems.qty, name: products.name }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(inArray(orderItems.orderId, routable.map((o) => o.id))) : [];
  const groups = new Map<string, typeof routable>();
  for (const o of routable) {
    const k = `${o.deliveryDay}|${o.deliveryWindow}`;
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  return (
    <AppPage title="Hoja de ruta" description={g.role === 'admin' ? 'Todas las rutas, por día y ventana.' : 'Tus entregas, por día y ventana.'}>
      {!groups.size && <Card><EmptyState title="No tenés entregas asignadas" text="Cuando mostrador prepare un pedido para reparto, aparece acá." /></Card>}
      {[...groups.entries()].map(([k, list]) => {
        const [d, w] = k.split('|');
        return (
          <Card key={k} title={`${dayLabel(d)} · ${windowLabel(d, w)}`} action={<span className="font-code text-sm font-bold">{list.length}/8 entregas</span>}>
            <ul className="divide-y divide-zinc-200">
              {list.map((o) => {
                const h = { orderId: o.id, rev: o.revision };
                return (
                  <li key={o.id} className="py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-code text-3xl font-bold text-brand">#{o.number}</span>
                      <span className="rounded-sm bg-ink px-2 py-1 font-code text-xs font-bold uppercase text-white">{ZONES[o.zone as ZoneKey].name}</span>
                      <StatusBadge status={o.status} />
                      {o.absentCount > 0 && <span className="rounded-sm bg-warn px-2 py-0.5 font-code text-xs font-bold">REPROGRAMADO ×{o.absentCount}</span>}
                      <span className="ml-auto font-code text-lg font-bold">{money(o.total)}</span>
                    </div>
                    <p className="mt-1 text-lg font-medium">{o.address}</p>
                    <p className="text-sm">{o.customerName} · <a className="font-code font-bold text-brand underline" href={`tel:${o.customerPhone.replace(/\s/g, '')}`}>{o.customerPhone}</a></p>
                    <p className="text-sm text-zinc-600">{its.filter((i) => i.orderId === o.id).map((i) => `${i.qty}× ${i.name}`).join(' · ')}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {o.status === 'Preparado' && <Act action={orderAction} hidden={{ ...h, action: 'despachar' }} label="Salir a reparto" />}
                      {o.status === 'En reparto' && (
                        <>
                          <Act action={orderAction} hidden={{ ...h, action: 'entregar' }} label="Entregado" tone="ok">{PAY_METHODS}</Act>
                          <Act action={orderAction} hidden={{ ...h, action: 'ausente' }} label="Ausente (reprogramar)" tone="danger" />
                        </>
                      )}
                      {o.status === 'Confirmado' && <span className="text-sm text-zinc-600">Mostrador lo está preparando.</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </AppPage>
  );
}
