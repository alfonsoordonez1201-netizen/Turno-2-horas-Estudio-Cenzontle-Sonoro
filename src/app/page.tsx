import type { Metadata } from 'next';
import Link from 'next/link';

import { Barcode } from '@/components/barcode';
import { Shop } from '@/components/storefront';
import { getCatalog } from '@/lib/shop/catalog';
import { FAULTS, FREE_SHIPPING_FROM, PENDING_HOURS, WARRANTY_DAYS, WINDOWS, ZONES, money, windowLabel } from '@/lib/shop/core';

export const metadata: Metadata = {
  title: { absolute: 'CeluTaller · Accesorios y reparación de celulares con entrega a domicilio' },
  description:
    'Cargadores, cables, fundas y vidrios con la compatibilidad a la vista. Entrega a domicilio en ventanas de 10:00–14:00 y 15:00–19:00, y reparaciones con 30 días de garantía.',
};

export default async function Home() {
  const { items, slots } = await getCatalog();
  const hero = items.find((i) => i.status === 'disponible') ?? items[0];
  const zones = Object.entries(ZONES).map(([key, z]) => ({ key, name: z.name, fee: z.fee }));
  const shopSlots = slots.map((s) => ({ ...s, wA: windowLabel(s.day, 'A'), wB: windowLabel(s.day, 'B') }));

  return (
    <main>
      {/* Hero: la etiqueta de caja */}
      <section className="relative overflow-hidden bg-grid">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-sm bg-ink px-2.5 py-1 font-code text-xs font-bold uppercase tracking-wide text-accent">
              <span aria-hidden className="size-2 rounded-full bg-accent" />
              Mostrador · WhatsApp · Tienda web
            </p>
            <h1 className="mt-5 font-display text-6xl font-extrabold uppercase leading-[0.9] tracking-tight sm:text-7xl lg:text-8xl">
              Accesorios que <span className="text-brand">sí entran</span> en tu celular
            </h1>
            <p className="mt-5 max-w-prose text-lg leading-7 text-zinc-700">
              Cada producto trae su código y los modelos compatibles a la vista. Pedilo hoy y te lo llevamos a domicilio, o contanos qué falla tiene tu equipo y te damos un presupuesto estimado al instante.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                className="rounded-md bg-brand px-6 py-3.5 text-base font-bold text-white shadow-sm outline-none transition-colors hover:bg-brand-dark focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
                href="#catalogo"
              >
                Ver el catálogo
              </a>
              <Link
                className="rounded-md border-2 border-ink px-6 py-3 text-base font-bold text-ink outline-none transition-colors hover:bg-ink hover:text-white focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2"
                href="/cotizador"
              >
                Cotizar una reparación
              </Link>
            </div>
          </div>

          {hero && (
            <div aria-label="Ejemplo de etiqueta de producto" className="relative mx-auto w-full max-w-md py-4 lg:max-w-none lg:py-8">
              {/* etiqueta trasera: el taller */}
              <div className="absolute inset-x-3 top-0 hidden rotate-[5deg] rounded-md bg-ink p-5 pb-24 text-white shadow-lg sm:block lg:inset-x-6">
                <p className="font-code text-xs font-bold uppercase tracking-wide text-accent">Taller · Reparaciones</p>
                <p className="mt-1 font-display text-2xl font-bold uppercase">{WARRANTY_DAYS} días de garantía en la misma falla</p>
              </div>
              {/* etiqueta delantera */}
              <div className="relative rotate-0 overflow-hidden rounded-md border border-zinc-300 bg-white shadow-xl sm:-rotate-2 sm:mt-14">
                <div className="flex items-center justify-between gap-3 bg-brand px-5 py-2.5 font-code text-xs font-bold uppercase tracking-wide text-white">
                  <span>CeluTaller · {hero.category}</span>
                  <span className="text-accent">Etiqueta de caja</span>
                </div>
                <div className="p-5 sm:p-7">
                  <p className="break-all font-code text-4xl font-bold leading-none sm:text-6xl">{hero.sku}</p>
                  <p className="mt-3 font-display text-3xl font-bold uppercase leading-tight sm:text-4xl">{hero.name}</p>
                  <p className="mt-4 font-code text-[11px] font-bold uppercase tracking-wide text-zinc-600">Compatible con</p>
                  <p className="text-lg font-semibold leading-snug">{hero.compat}</p>
                </div>
                <div className="relative mx-0 border-t-2 border-dashed border-zinc-300">
                  <span aria-hidden className="absolute -left-3 -top-3 size-6 rounded-full bg-zinc-50 ring-1 ring-zinc-300" />
                  <span aria-hidden className="absolute -right-3 -top-3 size-6 rounded-full bg-zinc-50 ring-1 ring-zinc-300" />
                </div>
                <div className="p-5 sm:p-7">
                  <Barcode className="h-14 w-full text-ink sm:h-20" code={hero.sku} />
                  <p className="mt-1 text-center font-code text-xs tracking-[0.4em] text-zinc-600">{hero.sku.replace(/-/g, ' ')}</p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="font-code text-3xl font-bold">{money(hero.price)}</p>
                    <span className="inline-flex items-center gap-1.5 rounded-sm bg-accent px-2.5 py-1 font-code text-xs font-bold uppercase tracking-wide text-ink">
                      <span aria-hidden className="size-1.5 rounded-full bg-current" />
                      Disponible
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Banda de datos */}
      <section aria-label="Condiciones" className="bg-ink text-white">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-px bg-white/10 sm:px-6 lg:grid-cols-4">
          {[
            ['Envío gratis', `desde ${money(FREE_SHIPPING_FROM)} en productos`],
            ['Entrega en 2 ventanas', `${WINDOWS.A} y ${WINDOWS.B}`],
            ['Garantía', `${WARRANTY_DAYS} días en la misma falla`],
            ['Reserva', `${PENDING_HOURS} h para confirmar tu pedido`],
          ].map(([t, d]) => (
            <div className="bg-ink px-4 py-5 sm:px-5" key={t}>
              <dt className="font-display text-xl font-bold uppercase tracking-wide text-accent sm:text-2xl">{t}</dt>
              <dd className="mt-1 font-code text-xs leading-5 text-zinc-300">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Shop freeFrom={FREE_SHIPPING_FROM} items={items} slots={shopSlots} zones={zones} />

      {/* Entrega */}
      <section className="bg-white py-16 sm:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="font-display text-4xl font-bold uppercase tracking-tight sm:text-5xl">Te lo llevamos, vos elegís cuándo</h2>
            <p className="mt-4 max-w-prose leading-7 text-zinc-700">
              Elegís tu zona, el día y una de las dos ventanas. Si una ventana ya no tiene cupo, aparece marcada y elegís otra. El costo de entrega se suma en vivo en el carrito.
            </p>
            <ol className="mt-6 grid gap-3">
              {[
                'Agregá los productos y elegí zona, día y ventana.',
                `Reservamos tu pedido ${PENDING_HOURS} h; te lo confirmamos por WhatsApp o correo.`,
                'Si no lo confirmamos en ese plazo, se libera y no se te cobra nada.',
              ].map((t, n) => (
                <li className="flex items-start gap-3" key={t}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-sm bg-ink font-code text-sm font-bold text-accent">{n + 1}</span>
                  <span className="pt-1 leading-6">{t}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="self-start overflow-hidden rounded-lg border border-zinc-300 bg-zinc-50">
            <p className="border-b border-zinc-300 bg-zinc-100 px-5 py-3 font-code text-xs font-bold uppercase tracking-wide text-zinc-700">Tarifas de entrega</p>
            <ul className="divide-y divide-zinc-200">
              {zones.map((z) => (
                <li className="flex items-center justify-between gap-4 px-5 py-4" key={z.key}>
                  <span className="font-display text-2xl font-bold uppercase">{z.name}</span>
                  <span className="font-code text-3xl font-bold">{money(z.fee)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-4 bg-accent px-5 py-4 text-ink">
                <span className="font-display text-xl font-bold uppercase">Envío gratis</span>
                <span className="text-right font-code text-sm font-bold">desde {money(FREE_SHIPPING_FROM)} en productos</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Reparación */}
      <section className="bg-brand text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 className="font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-6xl">¿Se rompió? Contanos el modelo y la falla</h2>
            <p className="mt-4 max-w-prose text-lg leading-7 text-white/90">
              Completás el formulario con fotos y te devolvemos un presupuesto estimado en el momento. Después traés el equipo y lo revisamos. {WARRANTY_DAYS} días de garantía si vuelve la misma falla.
            </p>
            <Link
              className="mt-7 inline-block rounded-md bg-accent px-7 py-3.5 text-base font-bold text-ink outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand"
              href="/cotizador"
            >
              Pedir presupuesto estimado
            </Link>
          </div>
          <ul className="flex flex-wrap gap-2 lg:justify-end">
            {Object.values(FAULTS).map((f) => (
              <li className="rounded-sm border border-white/30 bg-white/10 px-3 py-1.5 text-sm font-medium" key={f}>
                {f}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
