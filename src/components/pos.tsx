'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { ActionForm } from '@/components/action-form';
import { sel } from '@/components/status';
import type { Outcome } from '@/lib/shop/core';

type Prod = { id: string; sku: string; name: string; category: string; compat: string; price: number; serial: string | null; v: number; b: number; r: number };
type Action = (prev: Outcome | null, fd: FormData) => Promise<Outcome>;
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const mx = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);

/** Punto de venta rápido: buscar, Enter agrega, F9 cobra, F2 vuelve al buscador. */
export function Pos({ products, sale, transfer }: { products: Prod[]; sale: Action; transfer: Action }) {
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [pct, setPct] = useState(0);
  const [channel, setChannel] = useState<'mostrador' | 'whatsapp'>('mostrador');
  const [proposal, setProposal] = useState<{ productId: string; qty: number; name: string } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const results = useMemo(() => {
    const t = fold(q.trim());
    if (!t) return products.slice(0, 8);
    return products.filter((p) => fold(`${p.sku} ${p.name} ${p.compat} ${p.category}`).includes(t)).slice(0, 8);
  }, [q, products]);
  const lines = Object.entries(cart).map(([id, qty]) => ({ p: byId.get(id)!, qty })).filter((l) => l.p);
  const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
  const discount = Math.round(subtotal * Math.min(Math.max(pct, 0), 100)) / 100;
  const total = subtotal - discount;
  const add = (id: string) => setCart((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }));
  const dec = (id: string) => setCart((c) => { const n = { ...c }; if ((n[id] ?? 0) <= 1) delete n[id]; else n[id]--; return n; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2' || (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA')) { e.preventDefault(); search.current?.focus(); search.current?.select(); }
      if (e.key === 'F9') { e.preventDefault(); formRef.current?.querySelector('form')?.requestSubmit(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <label className="font-code text-xs font-bold uppercase tracking-wide text-zinc-600" htmlFor="pos-q">Buscar producto (F2 o /)</label>
        <input
          id="pos-q" ref={search} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, nombre o modelo…" autoComplete="off"
          onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) { e.preventDefault(); add(results[0].id); setQ(''); } if (e.key === 'Escape') setQ(''); }}
          className="mt-1 w-full rounded-md border-2 border-brand bg-white px-3 py-3 font-code text-lg outline-none focus:ring-4 focus:ring-brand/20"
        />
        <p className="mt-1 text-xs text-zinc-600">Enter agrega el primer resultado. F9 cobra.</p>
        <ul className="mt-3 divide-y divide-zinc-200 rounded-md border border-zinc-300 bg-white">
          {results.map((p, i) => {
            const free = p.v + p.b - p.r;
            return (
              <li key={p.id}>
                <button type="button" onClick={() => add(p.id)} className={`flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand/5 ${i === 0 && q ? 'bg-brand/5' : ''}`}>
                  <span className="w-24 shrink-0 font-code text-sm font-bold text-brand">{p.sku}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    <span className="block font-code text-xs text-zinc-600">
                      Vitrina {p.v} · Bodega {p.b} · <span className={p.r ? 'font-bold text-danger' : ''}>Reservado {p.r}</span>{p.serial ? ` · Serie ${p.serial}` : ''}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-code font-bold">{mx(p.price)}</span>
                    <span className={`font-code text-xs font-bold ${free > 0 ? 'text-ok-ink' : 'text-danger'}`}>{free > 0 ? `Libres ${free}` : 'Sin libres'}</span>
                  </span>
                </button>
              </li>
            );
          })}
          {!results.length && <li className="px-3 py-6 text-center text-sm text-zinc-600">No encontramos ese producto. Probá con el código o el modelo.</li>}
        </ul>
      </div>
      <div ref={formRef} className="rounded-md border border-zinc-300 bg-white p-4">
        <h3 className="font-display text-xl font-bold uppercase">Venta</h3>
        <ActionForm action={sale} onDone={() => { setCart({}); setPct(0); setProposal(null); }} onFail={(o) => { const t = o.data?.transfer as { productId: string; qty: number; name: string } | undefined; setProposal(t ?? null); }}>
          <input type="hidden" name="items" value={JSON.stringify(lines.map((l) => ({ productId: l.p.id, qty: l.qty })))} />
          <div className="mt-2 flex gap-2 text-sm">
            {(['mostrador', 'whatsapp'] as const).map((c) => (
              <label key={c} className={`flex-1 cursor-pointer rounded-md border px-3 py-2 text-center font-semibold ${channel === c ? 'border-brand bg-brand text-white' : 'border-zinc-300'}`}>
                <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} className="sr-only" />
                {c === 'mostrador' ? 'Venta en mostrador' : 'Pedido de WhatsApp'}
              </label>
            ))}
          </div>
          <ul className="mt-3 divide-y divide-zinc-200">
            {lines.map((l) => (
              <li key={l.p.id} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{l.p.name}</span><span className="font-code text-xs text-zinc-600">{l.p.sku} · {mx(l.p.price)}</span></span>
                <button type="button" onClick={() => dec(l.p.id)} className="size-9 rounded-md border border-zinc-300 font-bold" aria-label="Quitar uno">−</button>
                <span className="w-6 text-center font-code font-bold">{l.qty}</span>
                <button type="button" onClick={() => add(l.p.id)} className="size-9 rounded-md border border-zinc-300 font-bold" aria-label="Agregar uno">+</button>
                <span className="w-20 text-right font-code font-bold">{mx(l.p.price * l.qty)}</span>
              </li>
            ))}
            {!lines.length && <li className="py-6 text-center text-sm text-zinc-600">Todavía no hay productos en la venta.</li>}
          </ul>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <label>Descuento %<input name="discountPct" type="number" min={0} max={100} step="0.5" value={pct || ''} onChange={(e) => setPct(Number(e.target.value))} className={`${sel} mt-1 w-full`} placeholder="0" /></label>
            <label>Medio de pago
              <select name="method" className={`${sel} mt-1 w-full`} defaultValue="efectivo"><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option><option value="transferencia">Transferencia</option></select>
            </label>
            {channel === 'whatsapp' && (
              <>
                <label>Nombre<input name="name" required className={`${sel} mt-1 w-full`} /></label>
                <label>Celular<input name="phone" className={`${sel} mt-1 w-full`} /></label>
              </>
            )}
          </div>
          {pct > 10 && <p className="mt-2 rounded-md bg-warn/30 px-3 py-2 text-sm font-semibold">Más de 10 %: queda «Pendiente de autorización» y administración lo aprueba.</p>}
          <dl className="mt-3 space-y-1 border-t border-zinc-300 pt-3 font-code text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{mx(subtotal)}</dd></div>
            {discount > 0 && <div className="flex justify-between"><dt>Descuento</dt><dd>−{mx(discount)}</dd></div>}
            <div className="flex justify-between text-2xl font-bold"><dt>Total</dt><dd>{mx(total)}</dd></div>
          </dl>
          <button disabled={!lines.length} className="mt-3 min-h-14 w-full rounded-md bg-brand text-lg font-bold uppercase tracking-wide text-white hover:bg-brand-dark disabled:opacity-40">
            {channel === 'mostrador' ? 'Cobrar (F9)' : 'Crear pedido (F9)'}
          </button>
        </ActionForm>
        {proposal && (
          <div className="mt-3 rounded-md border-2 border-warn bg-warn/20 p-3">
            <p className="text-sm font-semibold">Falta en vitrina: {proposal.name}. ¿Pasamos {proposal.qty} desde la bodega?</p>
            <ActionForm action={transfer} hidden={{ productId: proposal.productId, qty: proposal.qty }} onDone={() => setProposal(null)}>
              <button className="mt-2 min-h-10 rounded-md bg-ink px-3 text-sm font-bold text-white">Transferir desde bodega</button>
            </ActionForm>
          </div>
        )}
      </div>
    </div>
  );
}
