'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

import { placeWebOrder } from '@/app/actions/shop';
import { ActionForm } from '@/components/action-form';
import { Barcode } from '@/components/barcode';
import { CategoryIcon } from '@/components/category-icon';
import { SubmitButton } from '@/components/submit-button';
import { input } from '@/components/ui';

type Item = {
  id: string;
  sku: string;
  name: string;
  category: string;
  compat: string;
  price: number;
  status: 'disponible' | 'pocas' | 'agotado';
  maxQty: number;
};
type Slot = { day: string; label: string; A: boolean; B: boolean; wA: string; wB: string };
type Zone = { key: string; name: string; fee: number };
type Done = { number?: number | string; total?: number; message: string };

const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const money = (n: number) => (Number.isInteger(n) ? fmt.format(n) : new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n));
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const KEY = 'celutaller-carrito-v1';

const STATUS = {
  disponible: { text: 'Disponible', badge: 'bg-accent text-ink', bar: 'border-l-accent' },
  pocas: { text: 'Últimas unidades', badge: 'bg-warn text-zinc-950', bar: 'border-l-warn' },
  agotado: { text: 'Agotado', badge: 'bg-danger text-white', bar: 'border-l-danger' },
} as const;

const chip =
  'block cursor-pointer rounded-md border border-zinc-300 bg-white px-2 py-2 text-center text-sm font-medium transition-colors peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 peer-disabled:cursor-not-allowed peer-disabled:bg-zinc-100 peer-disabled:text-zinc-500 hover:border-brand';
const label = 'block text-sm font-semibold';

export function Shop({ items, slots, zones, freeFrom }: { items: Item[]; slots: Slot[]; zones: Zone[]; freeFrom: number }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [zone, setZone] = useState('');
  const [day, setDay] = useState('');
  const [win, setWin] = useState('');
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      if (raw && typeof raw === 'object') setCart(raw);
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(cart));
    } catch {}
  }, [cart, loaded]);
  // "/" lleva al buscador; Esc cierra el carrito
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 1023px)').matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.category, (m.get(i.category) ?? 0) + 1);
    return [...m.entries()];
  }, [items]);
  const shown = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return items.filter((i) => {
      if (cat && i.category !== cat) return false;
      const hay = norm(`${i.name} ${i.sku} ${i.compat} ${i.category}`);
      return words.every((w) => hay.includes(w));
    });
  }, [items, q, cat]);

  const lines = items
    .filter((i) => (cart[i.id] ?? 0) > 0 && i.status !== 'agotado')
    .map((i) => ({ item: i, qty: Math.min(cart[i.id], i.maxQty) }));
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((n, l) => n + l.qty * l.item.price, 0);
  const zoneFee = zones.find((z) => z.key === zone)?.fee;
  const free = subtotal >= freeFrom;
  const shipping = zoneFee === undefined ? null : free ? 0 : zoneFee;
  const total = subtotal + (shipping ?? 0);

  const setQty = (i: Item, qty: number) =>
    setCart((c) => {
      const n = { ...c };
      const v = Math.max(0, Math.min(qty, i.maxQty));
      if (v) n[i.id] = v;
      else delete n[i.id];
      return n;
    });

  const openSlots = slots.filter((s) => s.A || s.B);
  const daySlot = openSlots.find((s) => s.day === day);

  return (
    <section className="bg-zinc-100 pb-24 pt-12 sm:pt-16 lg:pb-16" id="catalogo">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-4xl font-bold uppercase tracking-tight sm:text-5xl">Catálogo</h2>
            <p className="mt-2 max-w-prose text-zinc-600">
              Cada etiqueta trae el código, para qué modelos sirve y si hay en el mostrador. Agregá al carrito y elegí cuándo te lo llevamos.
            </p>
          </div>
        </div>

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="min-w-0">
            <div className="rounded-lg border border-zinc-300 bg-white p-3 sm:p-4">
              <label className={label} htmlFor="buscar">
                Buscar por producto, código o modelo
              </label>
              <div className="relative mt-1.5">
                <svg aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-zinc-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M16 16l4.5 4.5" strokeLinecap="round" />
                </svg>
                <input
                  autoComplete="off"
                  className="w-full rounded-md border border-zinc-300 bg-white py-2.5 pl-10 pr-10 font-code text-sm outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/20"
                  id="buscar"
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Ej.: iPhone 12, CAR-30W, vidrio"
                  ref={search}
                  type="search"
                  value={q}
                />
                <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-zinc-300 bg-zinc-100 px-1.5 font-code text-xs text-zinc-600 sm:block">
                  /
                </kbd>
              </div>
              <div aria-label="Categorías" className="-mx-3 mt-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group">
                {[['', items.length] as [string, number], ...categories].map(([c, n]) => (
                  <button
                    aria-pressed={cat === c}
                    className={`shrink-0 rounded-md border px-3 py-1.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/40 ${cat === c ? 'border-ink bg-ink text-white' : 'border-zinc-300 bg-white text-zinc-700 hover:border-brand hover:text-brand'}`}
                    key={c || 'todas'}
                    onClick={() => setCat(c)}
                    type="button"
                  >
                    {c || 'Todas'} <span className="font-code text-xs opacity-70">{n}</span>
                  </button>
                ))}
              </div>
            </div>

            <p aria-live="polite" className="mt-4 font-code text-xs text-zinc-600">
              {shown.length === items.length ? `${items.length} productos` : `${shown.length} de ${items.length} productos`}
            </p>

            {shown.length === 0 ? (
              <div className="mt-3 rounded-lg border-2 border-dashed border-zinc-300 bg-white p-8 text-center">
                <p className="font-display text-2xl font-bold uppercase">Sin resultados</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-zinc-600">
                  No encontramos eso. Probá con el modelo del equipo (por ejemplo, Galaxy A54) o quitá el filtro de categoría.
                </p>
                <button
                  className="mt-4 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-dark"
                  onClick={() => {
                    setQ('');
                    setCat('');
                  }}
                  type="button"
                >
                  Ver todo el catálogo
                </button>
              </div>
            ) : (
              <ul className="mt-3 grid gap-4 sm:grid-cols-2">
                {shown.map((i) => (
                  <ProductLabel item={i} key={i.id} onQty={(n) => setQty(i, n)} qty={Math.min(cart[i.id] ?? 0, i.maxQty)} />
                ))}
              </ul>
            )}
          </div>

          {open && <button aria-label="Cerrar carrito" className="fixed inset-0 z-[35] bg-ink/60 lg:hidden" onClick={() => setOpen(false)} type="button" />}
          <aside
            aria-label="Carrito"
            className={`fixed inset-x-0 bottom-0 z-40 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-2xl border-t-4 border-brand bg-white shadow-2xl transition-[transform,visibility] duration-200 lg:visible lg:sticky lg:inset-x-auto lg:bottom-auto lg:top-20 lg:z-auto lg:max-h-[calc(100dvh-6rem)] lg:translate-y-0 lg:rounded-lg lg:border lg:border-t-4 lg:border-zinc-300 lg:border-t-brand lg:shadow-sm ${open ? 'translate-y-0' : 'translate-y-full max-lg:invisible'}`}
            id="carrito"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3">
              <h3 className="font-display text-2xl font-bold uppercase tracking-tight">
                Tu carrito <span className="font-code text-base text-zinc-500">({count})</span>
              </h3>
              <button
                aria-label="Cerrar carrito"
                className="rounded-md p-1.5 text-zinc-600 outline-none transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-brand/40 lg:hidden"
                onClick={() => setOpen(false)}
                type="button"
              >
                <svg aria-hidden className="size-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            {done ? (
              <div className="p-4">
                <p className="font-code text-xs font-bold uppercase tracking-wide text-ok-ink">Pedido recibido</p>
                <p className="mt-1 font-code text-5xl font-bold">#{done.number ?? ''}</p>
                <p className="mt-3 text-sm leading-6">
                  Pedido #{done.number} recibido. Lo reservamos 24 h: te lo confirmamos por WhatsApp o correo.
                </p>
                {typeof done.total === 'number' && (
                  <p className="mt-3 flex items-baseline justify-between border-t border-dashed border-zinc-300 pt-3">
                    <span className="text-sm font-semibold">Total</span>
                    <span className="font-code text-2xl font-bold">{money(done.total)}</span>
                  </p>
                )}
                <Link className="mt-4 block rounded-md bg-brand px-4 py-3 text-center text-sm font-bold text-white transition-colors hover:bg-brand-dark" href="/portal">
                  Seguir mi pedido en Mis pedidos
                </Link>
                <button
                  className="mt-2 w-full rounded-md border border-zinc-300 px-4 py-2.5 text-sm font-semibold transition-colors hover:border-brand hover:text-brand"
                  onClick={() => {
                    setDone(null);
                    setOpen(false);
                  }}
                  type="button"
                >
                  Seguir comprando
                </button>
              </div>
            ) : lines.length === 0 ? (
              <div className="p-6 text-center">
                <div className="mx-auto grid size-12 place-items-center rounded-md bg-brand/10 text-brand">
                  <svg aria-hidden className="size-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} viewBox="0 0 24 24">
                    <path d="M3 4h2l2.4 11h10.2L20 7H6.2" />
                    <circle cx="9" cy="19.5" r="1.2" />
                    <circle cx="17" cy="19.5" r="1.2" />
                  </svg>
                </div>
                <p className="mt-3 font-semibold">Todavía no agregaste nada</p>
                <p className="mt-1 text-sm text-zinc-600">Buscá por el modelo de tu celular y tocá Agregar en la etiqueta.</p>
                <button className="mt-4 rounded-md border border-zinc-300 px-4 py-2 text-sm font-semibold transition-colors hover:border-brand hover:text-brand lg:hidden" onClick={() => setOpen(false)} type="button">
                  Ver productos
                </button>
              </div>
            ) : (
              <div className="p-4">
                <ul className="divide-y divide-zinc-200">
                  {lines.map(({ item, qty }) => (
                    <li className="flex items-start gap-3 py-3 first:pt-0" key={item.id}>
                      <div className="min-w-0 flex-1">
                        <p className="font-code text-xs font-bold text-zinc-600">{item.sku}</p>
                        <p className="text-sm font-semibold leading-snug">{item.name}</p>
                        <div className="mt-2 flex items-center gap-3">
                          <Stepper max={item.maxQty} name={item.name} onQty={(n) => setQty(item, n)} qty={qty} />
                          <button className="rounded-sm text-xs font-semibold text-danger underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-danger/40" onClick={() => setQty(item, 0)} type="button">
                            Quitar
                          </button>
                        </div>
                      </div>
                      <p className="font-code text-sm font-bold">{money(item.price * qty)}</p>
                    </li>
                  ))}
                </ul>

                <dl className="mt-4 space-y-1.5 border-t border-dashed border-zinc-300 pt-4 text-sm">
                  <div className="flex justify-between">
                    <dt>Subtotal</dt>
                    <dd className="font-code font-semibold">{money(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Entrega</dt>
                    <dd className="font-code font-semibold">{shipping === null ? 'Elegí la zona' : shipping === 0 ? 'Gratis' : money(shipping)}</dd>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-zinc-300 pt-2">
                    <dt className="font-display text-xl font-bold uppercase">Total</dt>
                    <dd className="font-code text-3xl font-bold" data-testid="total">{money(total)}</dd>
                  </div>
                </dl>
                <div className="mt-3">
                  <div className="h-2 overflow-hidden rounded-sm bg-zinc-200">
                    <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.min(100, (subtotal / freeFrom) * 100)}%` }} />
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-600">
                    {free ? 'Tu envío es gratis.' : `Sumá ${money(freeFrom - subtotal)} y el envío es gratis (desde ${money(freeFrom)} en productos).`}
                  </p>
                </div>

                <ActionForm
                  action={placeWebOrder}
                  className="mt-5 grid gap-4 border-t-2 border-ink pt-5"
                  onDone={(o) => {
                    const r = (o.result ?? {}) as { number?: number | string; total?: number };
                    setDone({ number: r.number, total: r.total, message: o.message });
                    setCart({});
                    setZone('');
                    setDay('');
                    setWin('');
                  }}
                >
                  <input name="items" type="hidden" value={JSON.stringify(lines.map((l) => ({ productId: l.item.id, qty: l.qty })))} />
                  <p className="font-display text-xl font-bold uppercase">Tus datos</p>
                  <div>
                    <label className={label} htmlFor="c-name">Nombre y apellido</label>
                    <input autoComplete="name" className={input} id="c-name" name="name" required />
                  </div>
                  <div>
                    <label className={label} htmlFor="c-email">Correo</label>
                    <input autoComplete="email" className={input} id="c-email" name="email" required type="email" />
                  </div>
                  <div>
                    <label className={label} htmlFor="c-phone">Teléfono / WhatsApp</label>
                    <input autoComplete="tel" className={input} id="c-phone" inputMode="tel" name="phone" required type="tel" />
                  </div>
                  <div>
                    <label className={label} htmlFor="c-address">Dirección de entrega</label>
                    <textarea autoComplete="street-address" className={input} id="c-address" name="address" placeholder="Calle, número, colonia y referencias" required rows={2} />
                  </div>

                  <fieldset>
                    <legend className={label}>Zona</legend>
                    <div className="mt-1.5 grid grid-cols-3 gap-2">
                      {zones.map((z) => (
                        <label className="relative" key={z.key}>
                          <input checked={zone === z.key} className="peer sr-only" name="zone" onChange={() => setZone(z.key)} required type="radio" value={z.key} />
                          <span className={chip}>
                            {z.name}
                            <span className="block font-code text-xs opacity-80">{free ? 'Gratis' : money(z.fee)}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <fieldset>
                    <legend className={label}>Día de entrega</legend>
                    {openSlots.length === 0 ? (
                      <p className="mt-1.5 rounded-md bg-warn/30 p-3 text-sm">Por ahora no quedan cupos de entrega. Volvé a mirar más tarde o pasá por el mostrador.</p>
                    ) : (
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {openSlots.map((s) => (
                          <label className="relative" key={s.day}>
                            <input
                              checked={day === s.day}
                              className="peer sr-only"
                              name="day"
                              onChange={() => {
                                setDay(s.day);
                                if ((win === 'A' && !s.A) || (win === 'B' && !s.B)) setWin('');
                              }}
                              required
                              type="radio"
                              value={s.day}
                            />
                            <span className={`${chip} text-xs capitalize sm:text-sm`}>{s.label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </fieldset>

                  {openSlots.length > 0 && (
                    <fieldset>
                      <legend className={label}>Ventana</legend>
                      {!daySlot ? (
                        <p className="mt-1.5 text-sm text-zinc-600">Elegí primero el día.</p>
                      ) : (
                        <div className="mt-1.5 grid grid-cols-2 gap-2">
                          {(['A', 'B'] as const).map((w) => {
                            const ok = daySlot[w];
                            return (
                              <label className="relative" key={w}>
                                <input checked={win === w} className="peer sr-only" disabled={!ok} name="window" onChange={() => setWin(w)} required type="radio" value={w} />
                                <span className={chip}>
                                  <span className="font-code">{w === 'A' ? daySlot.wA : daySlot.wB}</span>
                                  {!ok && <span className="block text-xs font-semibold text-danger">Sin cupo</span>}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </fieldset>
                  )}

                  <p className="rounded-md border-l-4 border-warn bg-warn/20 p-3 text-sm leading-5">
                    Reservamos tu pedido 24 h; si no lo confirmamos, se libera.
                  </p>
                  <SubmitButton
                    className="w-full rounded-md bg-brand px-4 py-3.5 text-base font-bold text-white shadow-sm outline-none transition-colors hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={openSlots.length === 0}
                    pendingText="Reservando tu pedido…"
                  >
                    Comprar para entrega a domicilio
                  </SubmitButton>
                </ActionForm>
              </div>
            )}
          </aside>
        </div>
      </div>

      {(count > 0 || done) && !open && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-brand bg-ink p-3 lg:hidden">
          <button
            className="flex w-full items-center justify-between gap-3 rounded-md bg-accent px-4 py-3 text-left font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-white"
            onClick={() => setOpen(true)}
            type="button"
          >
            <span>{done ? `Pedido #${done.number} recibido` : `Ver carrito · ${count} ${count === 1 ? 'producto' : 'productos'}`}</span>
            {!done && <span className="font-code">{money(subtotal)}</span>}
          </button>
        </div>
      )}
    </section>
  );
}

function Stepper({ qty, max, name, onQty }: { qty: number; max: number; name: string; onQty: (n: number) => void }) {
  const b = 'grid size-9 place-items-center text-lg font-bold outline-none transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:text-zinc-400 disabled:hover:bg-transparent';
  return (
    <div className="inline-flex items-center overflow-hidden rounded-md border border-zinc-300 bg-white">
      <button aria-label={`Una unidad menos de ${name}`} className={b} onClick={() => onQty(qty - 1)} type="button">
        −
      </button>
      <span aria-live="polite" className="w-8 text-center font-code text-sm font-bold">{qty}</span>
      <button aria-label={`Una unidad más de ${name}`} className={b} disabled={qty >= max} onClick={() => onQty(qty + 1)} type="button">
        +
      </button>
    </div>
  );
}

function ProductLabel({ item, qty, onQty }: { item: Item; qty: number; onQty: (n: number) => void }) {
  const st = STATUS[item.status];
  const out = item.status === 'agotado';
  return (
    <li className={`relative flex min-w-0 flex-col overflow-hidden rounded-md border border-l-[6px] border-zinc-300 bg-white shadow-sm ${st.bar} ${out ? 'bg-zinc-50' : ''}`}>
      <div className="flex items-start justify-between gap-3 p-4 pb-2">
        <div className="min-w-0">
          <p className="font-code text-[11px] font-medium uppercase tracking-wide text-zinc-600">{item.category}</p>
          <p className={`mt-0.5 break-all font-code text-xl font-bold leading-tight sm:text-2xl ${out ? 'text-zinc-500' : ''}`}>{item.sku}</p>
        </div>
        <span className={`grid size-11 shrink-0 place-items-center rounded-md ${out ? 'bg-zinc-200 text-zinc-500' : 'bg-brand/10 text-brand'}`}>
          <CategoryIcon category={item.category} className="size-6" />
        </span>
      </div>
      <h3 className="px-4 text-base font-semibold leading-snug">{item.name}</h3>
      <p className="mt-2 px-4 text-sm leading-5 text-zinc-600">
        <span className="font-code text-[11px] font-bold uppercase text-zinc-700">Compatible: </span>
        {item.compat}
      </p>
      <div className="mx-4 mt-3 flex items-center justify-between gap-3 border-t border-dashed border-zinc-300 pt-3">
        <span className={`inline-flex items-center gap-1.5 rounded-sm px-2 py-1 font-code text-xs font-bold uppercase tracking-wide ${st.badge}`}>
          <span aria-hidden className="size-1.5 rounded-full bg-current" />
          {st.text}
        </span>
        <Barcode className={`h-6 w-24 ${out ? 'text-zinc-300' : 'text-zinc-700'}`} code={item.sku} />
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 p-4 pt-3">
        <p className={`font-code text-2xl font-bold ${out ? 'text-zinc-500 line-through' : ''}`}>{money(item.price)}</p>
        {out ? (
          <button className="cursor-not-allowed rounded-md bg-zinc-200 px-4 py-2.5 text-sm font-bold text-zinc-600" disabled type="button">
            Agotado
          </button>
        ) : qty > 0 ? (
          <div className="flex flex-col items-end gap-1">
            <Stepper max={item.maxQty} name={item.name} onQty={onQty} qty={qty} />
            {qty >= item.maxQty && <span className="font-code text-[11px] text-zinc-600">Máximo por pedido</span>}
          </div>
        ) : (
          <button
            aria-label={`Agregar ${item.name} al carrito`}
            className="rounded-md bg-brand px-4 py-2.5 text-sm font-bold text-white outline-none transition-colors hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
            onClick={() => onQty(1)}
            type="button"
          >
            Agregar
          </button>
        )}
      </div>
    </li>
  );
}
