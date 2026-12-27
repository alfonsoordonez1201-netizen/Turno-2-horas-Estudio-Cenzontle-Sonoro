import Link from 'next/link';
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';

import { assignRole, cashClose, closingAdjust, discountDecision, proposalDecision, purchaseReceive } from '@/app/actions/shop';
import { ActionForm } from '@/components/action-form';
import { CopyText } from '@/components/copy-text';
import { Act, StatusBadge, Table, sel } from '@/components/status';
import { AppPage, Card, EmptyState, Stat } from '@/components/ui';
import { db } from '@/db';
import { cashClosings, commands, events, orders, parts, products, proposals, staffRoles, suppliers } from '@/db/schema';
import { ROLE_LABEL, dateTime, money, userName, type Role } from '@/lib/shop/core';
import { guard } from '@/lib/shop/guard';
import { sweepExpired } from '@/lib/shop/orders';
import { cashSinceLastClosing } from '@/lib/shop/ops';
import { byChannel, returnRows, rotationRows, salesRows, totals } from '@/lib/shop/reports';

export const metadata = { title: 'Administración' };
const TABS = [['descuentos', 'Descuentos'], ['caja', 'Cierre de caja'], ['informes', 'Informes'], ['compras', 'Compras'], ['registro', 'Registro'], ['equipo', 'Equipo']] as const;
const SHARE = 'Hola: les comparto el sistema de ventas del taller (mostrador, WhatsApp y tienda web). Entren con las cuentas de prueba de la pantalla /demo de la vista previa (contraseña Taller2026!). Todos los datos son de ejemplo.';
const CHAN: Record<string, string> = { web: 'Tienda web', whatsapp: 'WhatsApp', mostrador: 'Mostrador', taller: 'Taller' };

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; days?: string; before?: string }> }) {
  const g = await guard(['admin']);
  if (g.denied) return <AppPage title="Administración"><Card><EmptyState title="No tenés acceso a esta pantalla" text="Entrá con la cuenta de administración." /></Card></AppPage>;
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.t) ? sp.t! : 'descuentos';
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  await sweepExpired();
  const nav = (
    <nav className="flex flex-wrap gap-1 border-b border-zinc-300 pb-2" aria-label="Secciones">
      {TABS.map(([k, l]) => <Link key={k} href={`/admin?t=${k}`} className={`rounded-md px-3 py-2 text-sm font-bold ${tab === k ? 'bg-brand text-white' : 'text-zinc-700 hover:bg-zinc-200'}`}>{l}</Link>)}
    </nav>
  );
  return (
    <AppPage title="Administración" description="Descuentos, caja, informes, compras y registro de comandos.">
      {nav}
      {tab === 'descuentos' && <Discounts />}
      {tab === 'caja' && <Cash />}
      {tab === 'informes' && <Reports days={days} />}
      {tab === 'compras' && <Purchases />}
      {tab === 'registro' && <Log before={Number(sp.before) || null} />}
      {tab === 'equipo' && <Team />}
    </AppPage>
  );
}

async function Discounts() {
  const rows = await db.select().from(orders).where(eq(orders.discountStatus, 'pendiente')).orderBy(desc(orders.createdAt)).limit(30);
  return (
    <Card title={`Descuentos pendientes de autorización (${rows.length})`}>
      {!rows.length ? <EmptyState title="No hay descuentos esperando" text="Los descuentos de más del 10 % aparecen acá." /> : (
        <ul className="divide-y divide-zinc-200">
          {rows.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="font-code text-xl font-bold text-brand">#{o.number}</span>
              <span className="min-w-0 flex-1 text-sm">{o.customerName} · subtotal {money(o.subtotal)} · descuento <b className="text-danger">{o.discountPct}%</b> ({money(o.discountAmount)}) · total {money(o.total)}</span>
              <Act action={discountDecision} hidden={{ orderId: o.id, rev: o.revision, approve: 1 }} label="Autorizar" tone="ok" />
              <Act action={discountDecision} hidden={{ orderId: o.id, rev: o.revision, approve: 0 }} label="Rechazar" tone="danger" />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

async function Cash() {
  const [cash, closings, adj] = await Promise.all([
    cashSinceLastClosing(),
    db.select().from(cashClosings).orderBy(desc(cashClosings.createdAt)).limit(10),
    db.select().from(proposals).where(and(eq(proposals.type, 'ajuste_cierre'), eq(proposals.status, 'pendiente'))).limit(20),
  ]);
  const done = closings.length ? await db.select().from(proposals).where(and(eq(proposals.status, 'aplicada'), eq(proposals.type, 'ajuste_cierre'), inArray(proposals.entityId, closings.map((c) => c.id)))).limit(100) : [];
  return (
    <>
      <Card title="Cerrar caja">
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Efectivo registrado" value={money(cash.registered)} hint={`${cash.count} cobros desde el último cierre`} />
          <div className="sm:col-span-2">
            <ActionForm action={cashClose} className="grid gap-3">
              <label className="text-sm font-semibold">Efectivo contado<input name="counted" type="number" step="0.01" min={0} required className={`${sel} mt-1 w-full font-code text-lg`} /></label>
              <label className="text-sm font-semibold">Motivo de la diferencia (obligatorio si no coincide)<input name="reason" className={`${sel} mt-1 w-full`} placeholder="Ej.: vuelto mal dado" /></label>
              <button className="min-h-11 rounded-md bg-brand px-4 font-bold text-white hover:bg-brand-dark sm:w-56">Cerrar caja</button>
            </ActionForm>
            <p className="mt-2 text-xs text-zinc-600">Los cobros no se editan: una diferencia se guarda con su motivo y se corrige con una propuesta de ajuste.</p>
          </div>
        </div>
      </Card>
      <Card title="Propuestas de ajuste de cierre">
        {!adj.length ? <p className="text-sm text-zinc-600">No hay ajustes pendientes.</p> : (
          <ul className="divide-y divide-zinc-200">{adj.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="min-w-0 flex-1 text-sm">{p.note} <b className="font-code">{money(p.amount)}</b></span>
              <Act action={proposalDecision} hidden={{ proposalId: p.id, apply: 1 }} label="Aplicar ajuste" tone="ok" />
              <Act action={proposalDecision} hidden={{ proposalId: p.id, apply: 0 }} label="Rechazar" tone="danger" />
            </li>
          ))}</ul>
        )}
      </Card>
      <Card title="Cierres anteriores">
        {!closings.length ? <p className="text-sm text-zinc-600">Todavía no hay cierres.</p> : (
          <Table head={['Día', 'Diferencia', 'Registrado', 'Contado', 'Motivo']}>
            {closings.map((c) => (
              <tr key={c.id}><td className="py-2 pr-3 font-code">{c.day}</td><td className={`py-2 pr-3 font-code font-bold ${c.difference ? 'text-danger' : 'text-ok-ink'}`}>{money(c.difference)}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{money(c.registered)}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{money(c.counted)}</td><td className="hidden py-2 text-sm sm:table-cell">{c.reason || '—'}</td></tr>
            ))}
          </Table>
        )}
        {closings.length > 0 && (
          <div className="mt-4 border-t border-zinc-200 pt-3">
            {done.map((a) => <p key={a.id} className="text-sm">Ajuste del cierre {closings.find((c) => c.id === a.entityId)?.day}: <b className="font-code">{money(a.amount)}</b> · {a.note}</p>)}
            <ActionForm action={closingAdjust} className="mt-2 flex flex-wrap items-center gap-2">
              <select name="closingId" className={sel} aria-label="Cierre a corregir">{closings.map((c) => <option key={c.id} value={c.id}>{c.day} · diferencia {money(c.difference)}</option>)}</select>
              <input name="amount" type="number" step="0.01" required placeholder="Monto (+/−)" className={`${sel} w-32`} aria-label="Monto del ajuste" />
              <input name="note" required placeholder="Motivo" className={sel} aria-label="Motivo del ajuste" />
              <button className="min-h-10 rounded-md bg-brand px-3 text-sm font-bold text-white">Guardar ajuste</button>
            </ActionForm>
          </div>
        )}
      </Card>
    </>
  );
}

async function Reports({ days }: { days: number }) {
  const [sales, rot, rets] = await Promise.all([salesRows(days), rotationRows(days), returnRows(days)]);
  const ch = byChannel(sales, rets);
  const all = totals(sales);
  const pct = (n: number | null) => (n == null ? '—' : `${n.toLocaleString('es-MX')}%`);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {[7, 30, 90].map((d) => <Link key={d} href={`/admin?t=informes&days=${d}`} className={`rounded-md border px-3 py-2 text-sm font-bold ${d === days ? 'border-brand bg-brand text-white' : 'border-zinc-300 bg-white'}`}>Últimos {d} días</Link>)}
      </div>
      {!sales.length && !rets.length ? <Card><EmptyState title="Sin datos en este período" text="Cuando haya ventas cerradas, acá ves ventas, margen, rotación y devoluciones por canal." /></Card> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Ventas netas" value={sales.length ? money(all.venta) : '—'} hint={sales.length ? `${all.operaciones} cobros menos ${money(all.devuelto)} de reembolsos` : 'Sin datos'} />
            <Stat label="Margen" value={sales.length ? money(all.margen) : '—'} hint={all.margenPct == null ? 'Sin datos' : `${pct(all.margenPct)} de las ventas sin envío`} />
            <Stat label="Devoluciones" value={String(rets.length)} hint={all.devuelto ? `${money(all.devuelto)} devueltos` : 'Sin reembolsos'} />
          </div>
          <Card title="Por canal" action={<span className="flex gap-2"><a className="text-sm font-bold text-brand underline" href={`/api/export?report=ventas&days=${days}`}>CSV cobros y margen</a></span>}>
            <Table head={['Canal', 'Ventas', 'Margen', 'Margen %', 'Operaciones', 'Ticket', 'Devoluciones']}>
              {ch.map((c) => (
                <tr key={c.canal}><td className="py-2 pr-3 font-semibold">{CHAN[c.canal] ?? c.canal}</td><td className="py-2 pr-3 font-code">{money(c.venta)}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{money(c.margen)}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{pct(c.margenPct)}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{c.operaciones}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{c.ticket == null ? '—' : money(c.ticket)}</td><td className="hidden py-2 font-code sm:table-cell">{c.devoluciones} · {money(c.devuelto)}</td></tr>
              ))}
            </Table>
          </Card>
          <Card title={`Cobros y reembolsos (${sales.length} filas, las mismas del CSV)`}>
            <Table head={['Número', 'Monto', 'Tipo', 'Fecha', 'Canal', 'Margen']}>
              {sales.slice(0, 60).map((r, i) => (
                <tr key={i}><td className="py-2 pr-3 font-code">{r.numero}<span className="block text-xs text-zinc-600 sm:hidden">{r.tipo}</span></td><td className="py-2 pr-3 font-code">{money(r.monto)}</td><td className="hidden py-2 pr-3 sm:table-cell">{r.tipo}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{r.fecha}</td><td className="hidden py-2 pr-3 sm:table-cell">{CHAN[r.canal] ?? r.canal}</td><td className="hidden py-2 font-code sm:table-cell">{money(r.margen)}</td></tr>
              ))}
            </Table>
            {sales.length > 60 && <p className="mt-2 text-xs text-zinc-600">Se muestran 60; el CSV trae las {sales.length}.</p>}
          </Card>
        </>
      )}
      <Card title="Rotación de productos" action={<a className="text-sm font-bold text-brand underline" href={`/api/export?report=rotacion&days=${days}`}>CSV rotación</a>}>
        {!rot.length ? <p className="text-sm text-zinc-600">Sin ventas de productos en el período.</p> : (
          <Table head={['Producto', 'Vendidas', 'Stock actual', 'Rotación']}>
            {rot.slice(0, 15).map((r) => <tr key={r.sku}><td className="py-2 pr-3"><span className="font-code text-xs font-bold text-brand">{r.sku}</span> {r.producto}</td><td className="py-2 pr-3 font-code">{r.vendidas}</td><td className="hidden py-2 pr-3 font-code sm:table-cell">{r.stock}</td><td className="hidden py-2 font-code sm:table-cell">{r.rotacion == null ? 'Sin stock' : `${r.rotacion}×`}</td></tr>)}
          </Table>
        )}
      </Card>
      <Card title="Devoluciones" action={<a className="text-sm font-bold text-brand underline" href={`/api/export?report=devoluciones&days=${days}`}>CSV devoluciones</a>}>
        {!rets.length ? <p className="text-sm text-zinc-600">Sin devoluciones en el período.</p> : (
          <Table head={['Código', 'Estado', 'Canal', 'Destino', 'Monto']}>
            {rets.slice(0, 30).map((r) => <tr key={r.numero}><td className="py-2 pr-3 font-code font-bold">#{r.numero}</td><td className="py-2 pr-3"><StatusBadge status={r.estado} /></td><td className="hidden py-2 pr-3 sm:table-cell">{CHAN[r.canal] ?? r.canal}</td><td className="hidden py-2 pr-3 sm:table-cell">{r.destino || '—'}</td><td className="hidden py-2 font-code sm:table-cell">{r.monto == null ? '—' : money(r.monto)}</td></tr>)}
          </Table>
        )}
      </Card>
    </>
  );
}

async function Purchases() {
  const low = await db
    .select({ id: products.id, sku: products.sku, name: products.name, v: products.stockVitrina, b: products.stockBodega, r: products.reserved, min: products.stockMin, cost: products.avgCost, supplier: suppliers.name, lead: suppliers.leadDays })
    .from(products)
    .leftJoin(suppliers, eq(suppliers.id, products.supplierId))
    .where(sql`${products.stockVitrina} + ${products.stockBodega} <= ${products.stockMin}`)
    .orderBy(asc(sql`${products.stockVitrina} + ${products.stockBodega} - ${products.stockMin}`))
    .limit(60);
  const lowParts = await db.select().from(parts).where(sql`${parts.stock} - ${parts.reserved} <= 1`).orderBy(asc(parts.stock)).limit(30);
  return (
    <>
      <Card title={`Bajo stock mínimo (${low.length})`}>
        {!low.length ? <EmptyState title="Todo por encima del mínimo" /> : (
          <Table head={['Producto', 'Stock / mínimo', 'Proveedor', 'Recibir compra']}>
            {low.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3"><span className="font-code text-xs font-bold text-brand">{p.sku}</span><span className="block">{p.name}</span><span className="block text-xs text-zinc-600 sm:hidden">Stock {p.v + p.b} / mín. {p.min}</span></td>
                <td className="hidden py-3 pr-3 font-code sm:table-cell"><b className={p.v + p.b === 0 ? 'text-danger' : ''}>{p.v + p.b}</b> / {p.min}{p.r ? <span className="block text-xs text-danger">Reservado {p.r}</span> : null}<span className="block text-xs text-zinc-600">Pedir: {Math.max(p.min * 2 - (p.v + p.b), 1)}</span></td>
                <td className="hidden py-3 pr-3 text-sm sm:table-cell">{p.supplier}<span className="block text-xs text-zinc-600">Llega en {p.lead} días</span></td>
                <td className="py-3">
                  <ActionForm action={purchaseReceive} hidden={{ ref: `producto:${p.id}` }} className="flex flex-wrap items-center gap-1">
                    <input name="qty" type="number" min={1} required placeholder="Cant." className={`${sel} w-20`} aria-label="Cantidad recibida" />
                    <input name="unitCost" type="number" min={0.01} step="0.01" required placeholder="Costo" defaultValue={p.cost} className={`${sel} w-24`} aria-label="Costo unitario" />
                    <button className="min-h-10 rounded-md bg-brand px-3 text-sm font-bold text-white">Recibir</button>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="Refacciones con poco stock libre">
        {!lowParts.length ? <p className="text-sm text-zinc-600">Sin alertas.</p> : (
          <Table head={['Refacción', 'Libres', 'Recibir compra']}>
            {lowParts.map((p) => (
              <tr key={p.id}><td className="py-3 pr-3"><span className="font-code text-xs font-bold text-brand">{p.code}</span><span className="block">{p.name}</span></td><td className="py-3 pr-3 font-code">{p.stock - p.reserved}</td>
                <td className="py-3"><ActionForm action={purchaseReceive} hidden={{ ref: `refaccion:${p.id}` }} className="flex flex-wrap items-center gap-1"><input name="qty" type="number" min={1} required placeholder="Cant." className={`${sel} w-20`} aria-label="Cantidad" /><input name="unitCost" type="number" min={0.01} step="0.01" required defaultValue={p.avgCost} className={`${sel} w-24`} aria-label="Costo unitario" /><button className="min-h-10 rounded-md bg-brand px-3 text-sm font-bold text-white">Recibir</button></ActionForm></td></tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}

async function Log({ before }: { before: number | null }) {
  const cmds = await db.select().from(commands).where(before ? lt(commands.at, before) : undefined).orderBy(desc(commands.at)).limit(25);
  const evs = cmds.length ? await db.select().from(events).where(inArray(events.commandId, cmds.map((c) => c.id))) : [];
  const names = await userName([...new Set(cmds.map((c) => c.actor))]);
  const last = cmds[cmds.length - 1];
  return (
    <Card title="Registro de comandos y eventos">
      {!cmds.length ? <EmptyState title="Sin comandos todavía" /> : (
        <ul className="divide-y divide-zinc-200">
          {cmds.map((c) => {
            const res = JSON.parse(c.result) as { message?: string };
            const ev = evs.filter((e) => e.commandId === c.id);
            return (
              <li key={c.id} className="py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-code font-bold">{c.type}</span><StatusBadge status={c.status} />
                  <span className="text-zinc-600">{c.entity}{c.entityId ? ` · ${c.entityId.slice(0, 18)}` : ''}</span>
                  <span className="ml-auto font-code text-xs">{dateTime(c.at)}</span>
                </div>
                <p className="text-xs text-zinc-600">Actor: {names[c.actor] ?? c.actor} · revisión esperada: {c.expectedRevision ?? '—'} · id {c.id.slice(0, 14)}</p>
                <p>{res.message}</p>
                {ev.map((e) => <p key={e.id} className="ml-3 border-l-2 border-brand pl-2 font-code text-xs">{e.fromState || '·'} → {e.toState || '·'} · {e.effect}{e.reason ? ` · ${e.reason}` : ''}</p>)}
                {c.status === 'rechazado' && !ev.length && <p className="ml-3 border-l-2 border-danger pl-2 text-xs text-danger">Rechazado: sin evento de dominio ni cambios.</p>}
              </li>
            );
          })}
        </ul>
      )}
      {cmds.length === 25 && last && <Link className="mt-3 inline-block text-sm font-bold text-brand underline" href={`/admin?t=registro&before=${last.at}`}>Ver anteriores</Link>}
    </Card>
  );
}

async function Team() {
  const rows = await db.select().from(staffRoles).orderBy(asc(staffRoles.role)).limit(50);
  return (
    <>
      <Card title="Asignar rol al equipo">
        <ActionForm action={assignRole} className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold">Correo de la persona<input name="email" type="email" required className={`${sel} mt-1 block w-72`} placeholder="persona@correo.com" /></label>
          <label className="text-sm font-semibold">Rol<select name="role" className={`${sel} mt-1 block`}><option value="mostrador">Mostrador</option><option value="tecnico">Técnico</option><option value="reparto">Reparto</option><option value="admin">Administración</option><option value="cliente">Quitar rol (cliente)</option></select></label>
          <button className="min-h-10 rounded-md bg-brand px-4 text-sm font-bold text-white">Guardar</button>
        </ActionForm>
        <p className="mt-2 text-xs text-zinc-600">Quien se registra por su cuenta es cliente. La persona tiene que haberse registrado con ese correo y confirmarlo.</p>
      </Card>
      <Card title="Equipo">
        <Table head={['Correo', 'Rol']}>{rows.map((r) => <tr key={r.email}><td className="py-2 pr-3 font-code text-sm">{r.email}</td><td className="py-2 font-semibold">{ROLE_LABEL[r.role as Role] ?? r.role}</td></tr>)}</Table>
      </Card>
      <Card title="Compartir con socios">
        <p className="mb-2 text-sm text-zinc-600">Copiá este texto y mandalo vos a partners@kodarvia.com. No se envía nada solo.</p>
        <CopyText text={SHARE} />
      </Card>
    </>
  );
}
