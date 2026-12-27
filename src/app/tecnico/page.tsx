import { asc, desc, eq, inArray, notInArray } from 'drizzle-orm';

import { repairStep } from '@/app/actions/shop';
import { Act, StatusBadge, Table } from '@/components/status';
import { AppPage, Card, EmptyState } from '@/components/ui';
import { ActionForm } from '@/components/action-form';
import { db } from '@/db';
import { labor, repairItems, repairOrders } from '@/db/schema';
import { FAULTS, dateTime, money } from '@/lib/shop/core';
import { guard } from '@/lib/shop/guard';
import { compatibleParts } from '@/lib/shop/repairs';

export const metadata = { title: 'Banco del técnico' };
const CLOSED = ['Entregado', 'Sin reparación', 'Sin respuesta'];

export default async function Page() {
  const g = await guard(['tecnico', 'admin']);
  if (g.denied) return <AppPage title="Banco del técnico"><Card><EmptyState title="No tenés acceso a esta pantalla" text="Entrá con una cuenta de técnico o administración." /></Card></AppPage>;
  const [active, lab] = await Promise.all([
    db.select().from(repairOrders).where(notInArray(repairOrders.status, CLOSED)).orderBy(asc(repairOrders.createdAt)).limit(60),
    db.select().from(labor).orderBy(asc(labor.price)).limit(50),
  ]);
  const recent = await db.select().from(repairOrders).where(inArray(repairOrders.status, CLOSED)).orderBy(desc(repairOrders.updatedAt)).limit(8);
  const items = active.length ? await db.select().from(repairItems).where(inArray(repairItems.repairId, active.map((r) => r.id))) : [];
  const diag = active.filter((r) => r.status === 'En diagnóstico');
  const partsFor = new Map(await Promise.all(diag.map(async (r) => [r.id, await compatibleParts(r.model)] as const)));

  return (
    <AppPage title="Banco del técnico" description="Órdenes de reparación, de la más antigua a la más nueva.">
      {!active.length && <Card><EmptyState title="No hay órdenes abiertas" text="Cuando llegue un equipo aparece acá." /></Card>}
      {active.map((r) => {
        const mine = items.filter((i) => i.repairId === r.id);
        const h = { repairId: r.id, rev: r.revision };
        return (
          <section key={r.id} className="rounded-lg border-2 border-zinc-300 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 bg-zinc-100 px-4 py-3">
              <span className="font-code text-3xl font-bold text-brand">#{r.number}</span>
              <StatusBadge status={r.status} />
              {r.warranty ? <span className="rounded-sm bg-ink px-2 py-0.5 font-code text-xs font-bold uppercase text-white">Garantía sin cargo</span> : null}
              <span className="ml-auto text-right font-code text-sm"><b>{r.model}</b><br />{FAULTS[r.fault]}</span>
            </div>
            <div className="space-y-3 p-4">
              <p className="text-sm">{r.customerName} · {r.customerPhone || r.customerEmail} · ingresó {dateTime(r.createdAt)}</p>
              {r.description && <p className="rounded-md bg-zinc-100 p-3 text-sm">“{r.description}”</p>}
              {JSON.parse(r.photos).length > 0 && <div className="flex gap-2">{(JSON.parse(r.photos) as string[]).map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Foto del equipo" className="size-16 rounded-md border object-cover" /></a>)}</div>}
              {r.estimateMin != null && <p className="font-code text-xs text-zinc-600">Estimado al cliente: {money(r.estimateMin)} a {money(r.estimateMax)}</p>}
              {r.diagnosis && <p className="text-sm"><b>Diagnóstico:</b> {r.diagnosis}</p>}
              {mine.length > 0 && (
                <ul className="divide-y divide-zinc-200 rounded-md border border-zinc-200 text-sm">
                  {mine.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <span className="flex-1">{i.kind === 'refaccion' ? 'Refacción' : 'Mano de obra'}: {i.name}</span>
                      <span className="font-code">{money(i.unitPrice)}</span>
                      {i.kind === 'refaccion' && (i.consumed ? <span className="font-code text-xs font-bold text-ok-ink">CONSUMIDA</span> : r.status === 'En reparación' ? <Act action={repairStep} hidden={{ ...h, action: 'consumir', itemId: i.id }} label="Consumir refacción" /> : null)}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {r.status === 'Recibido' && <Act action={repairStep} hidden={{ ...h, action: 'diagnosticar' }} label="Iniciar diagnóstico" />}
                {r.status === 'Aprobado' && <Act action={repairStep} hidden={{ ...h, action: 'iniciar' }} label="Empezar reparación" />}
                {r.status === 'En reparación' && <Act action={repairStep} hidden={{ ...h, action: 'listo' }} label="Marcar listo" tone="ok" />}
                {r.status === 'Presupuestado' && <><span className="self-center text-sm text-zinc-600">Esperando que el cliente apruebe.</span><Act action={repairStep} hidden={{ ...h, action: 'sin_respuesta' }} label="Sin respuesta" tone="danger" /></>}
                {['Recibido', 'En diagnóstico', 'Aprobado', 'En reparación'].includes(r.status) && <Act action={repairStep} hidden={{ ...h, action: 'sin_reparacion' }} label="Sin reparación" tone="danger" />}
              </div>
              {r.status === 'En diagnóstico' && (
                <ActionForm action={repairStep} hidden={{ ...h, action: 'presupuestar' }} className="space-y-3 rounded-md border border-brand/40 bg-brand/5 p-3">
                  <label className="block text-sm font-semibold">Diagnóstico para el cliente
                    <textarea name="diagnosis" required rows={2} className="mt-1 w-full rounded-md border border-zinc-300 p-2 text-base" placeholder="Qué encontraste y qué se cambia" />
                  </label>
                  <fieldset><legend className="text-sm font-semibold">Refacciones compatibles con {r.model}</legend>
                    {(partsFor.get(r.id) ?? []).length === 0 && <p className="text-sm text-zinc-600">No hay refacciones cargadas para este modelo.</p>}
                    {(partsFor.get(r.id) ?? []).map((p) => (
                      <label key={p.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" name="partIds" value={p.id} className="size-4" disabled={p.stock - p.reserved < 1} /><span className="font-code text-xs text-brand">{p.code}</span> {p.name} · {money(p.price)} · <span className={p.stock - p.reserved < 1 ? 'font-bold text-danger' : 'text-ok-ink'}>{p.stock - p.reserved < 1 ? 'sin stock libre' : `${p.stock - p.reserved} libres en taller`}</span></label>
                    ))}
                  </fieldset>
                  <fieldset><legend className="text-sm font-semibold">Mano de obra</legend>
                    {lab.map((l) => <label key={l.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" name="laborIds" value={l.id} defaultChecked={l.fault === r.fault} className="size-4" />{l.name} · {money(l.price)} · {l.minutes} min</label>)}
                  </fieldset>
                  <button className="min-h-11 rounded-md bg-brand px-4 font-bold text-white hover:bg-brand-dark">Enviar presupuesto al cliente</button>
                </ActionForm>
              )}
            </div>
          </section>
        );
      })}

      <Card title="Tabla de mano de obra">
        <Table head={['Trabajo', 'Precio', 'Tiempo']}>
          {lab.map((l) => <tr key={l.id}><td className="py-2 pr-3">{l.name}</td><td className="py-2 pr-3 font-code font-bold">{money(l.price)}</td><td className="py-2 font-code">{l.minutes} min</td></tr>)}
        </Table>
      </Card>
      {recent.length > 0 && (
        <Card title="Cerradas hace poco">
          <ul className="divide-y divide-zinc-200 text-sm">{recent.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2 py-2"><span className="font-code font-bold">#{r.number}</span> {r.model} · {FAULTS[r.fault]} <StatusBadge status={r.status} /></li>)}</ul>
        </Card>
      )}
    </AppPage>
  );
}
